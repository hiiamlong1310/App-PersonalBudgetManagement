import { AuthError, ConflictError, NetworkError, type Backend, type Snapshot } from './backend';
import { applyOps, applyOpsToFiles, type Op } from './ops';
import type { Persist } from './persist';

export interface QueuedOp { id: number; op: Op; at: string }
export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'auth-error';
export interface SyncState {
  /** Dữ liệu hiển thị = bản trên GitHub + các thao tác chưa gửi (cập nhật lạc quan). */
  files: Record<string, string>;
  pending: number;
  status: SyncStatus;
  error?: string;
  lastSync?: string;
  loaded: boolean;
}

const MAX_RETRY = 5;

export class SyncEngine {
  private server: Snapshot = { files: {}, shas: {} };
  private pending: QueuedOp[] = [];
  private seq = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();
  private state: SyncState = { files: {}, pending: 0, status: 'idle', loaded: false };
  private timer: ReturnType<typeof setInterval> | null = null;
  private onOnline = () => { void this.flush(); void this.refresh(); };

  constructor(private backend: Backend, private persist: Persist) {}

  // ---- React store --------------------------------------------------------
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getState = (): SyncState => this.state;
  private viewKey = '';
  private serverVer = 0;
  private emit(patch: Partial<SyncState> = {}) {
    // chỉ dựng lại `files` khi bản server hoặc hàng đợi đổi (tránh parse lại khi chỉ đổi trạng thái)
    const key = `${this.serverVer}|${this.pending.map((q) => q.id).join(',')}`;
    const files = key === this.viewKey ? this.state.files : applyOpsToFiles(this.server.files, this.pending.map((q) => q.op));
    this.viewKey = key;
    this.state = { ...this.state, ...patch, files, pending: this.pending.length };
    for (const l of this.listeners) l();
  }
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }
  private async save() {
    await this.persist.save({
      files: this.server.files, shas: this.server.shas, etag: this.server.etag,
      pending: this.pending, savedAt: new Date().toISOString(),
    });
  }

  // ---- Vòng đời -------------------------------------------------------------
  async init(): Promise<void> {
    const p = await this.persist.load();
    if (p) {
      this.server = { files: p.files, shas: p.shas, etag: p.etag };
      this.serverVer++;
      this.pending = p.pending;
      this.seq = p.pending.reduce((m, q) => Math.max(m, q.id), 0);
      this.emit({ loaded: true });
    }
    await this.refresh();
    await this.flush();
    this.emit({ loaded: true });
  }

  start() {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', this.onOnline);
    this.timer = setInterval(() => { if (this.pending.length) void this.flush(); }, 30_000);
  }
  stop() {
    if (typeof window !== 'undefined') window.removeEventListener('online', this.onOnline);
    if (this.timer) clearInterval(this.timer);
    this.listeners.clear();
  }

  private fail(e: unknown) {
    if (e instanceof NetworkError) this.emit({ status: 'offline', error: undefined });
    else if (e instanceof AuthError) this.emit({ status: 'auth-error', error: 'Token không hợp lệ, hết hạn hoặc thiếu quyền.' });
    else this.emit({ status: 'error', error: e instanceof Error ? e.message : String(e) });
  }

  /** Làm mới từ GitHub (có ETag, 304 thì không tải lại). */
  refresh(full = false): Promise<void> {
    return this.serial(async () => {
      this.emit({ status: 'syncing' });
      try {
        const snap = await this.backend.fetchAll(full ? undefined : this.server);
        if (snap) { this.server = snap; this.serverVer++; }
        await this.save();
        this.emit({ status: this.pending.length ? this.state.status : 'idle', error: undefined, lastSync: new Date().toISOString(), loaded: true });
        if (!this.pending.length) this.emit({ status: 'idle' });
      } catch (e) {
        this.fail(e);
        this.emit({ loaded: true });
      }
    });
  }

  enqueue(ops: Op | Op[]): void {
    const list = Array.isArray(ops) ? ops : [ops];
    const at = new Date().toISOString();
    for (const op of list) this.pending.push({ id: ++this.seq, op, at });
    this.emit();
    void this.save();
    void this.flush();
  }

  /** Đẩy các thao tác chưa gửi lên GitHub, gom theo file → mỗi file một commit. */
  flush(): Promise<void> {
    return this.serial(async () => {
      if (!this.pending.length) return;
      this.emit({ status: 'syncing' });
      try {
        for (;;) {
          const batch = [...this.pending];
          if (!batch.length) break;
          const byPath = new Map<string, QueuedOp[]>();
          for (const q of batch) byPath.set(q.op.path, [...(byPath.get(q.op.path) ?? []), q]);
          for (const [path, list] of byPath) await this.writePath(path, list);
        }
        this.emit({ status: 'idle', error: undefined, lastSync: new Date().toISOString() });
      } catch (e) {
        this.fail(e);
      }
    });
  }

  private async writePath(path: string, list: QueuedOp[]) {
    let text: string | undefined = this.server.files[path];
    let sha: string | undefined = this.server.shas[path];
    for (let attempt = 0; attempt < MAX_RETRY; attempt++) {
      const next = applyOps(text, list.map((q) => q.op))!;
      try {
        const msg = `Cập nhật ${path} (${list.length} thao tác)`;
        const res = await this.backend.putFile(path, next, sha, msg);
        this.server.files[path] = next;
        this.server.shas[path] = res.sha;
        this.serverVer++;
        const done = new Set(list.map((q) => q.id));
        this.pending = this.pending.filter((q) => !done.has(q.id));
        await this.save();
        this.emit();
        return;
      } catch (e) {
        if (!(e instanceof ConflictError)) throw e;
        const cur = await this.backend.getFile(path); // tải lại bản mới nhất rồi áp lại thao tác
        text = cur.text;
        sha = cur.sha;
      }
    }
    throw new Error(`Không ghi được ${path} sau ${MAX_RETRY} lần (xung đột liên tục).`);
  }

  /** Thay đổi nhiều file cùng lúc trong 1 commit (đổi tên danh mục…). Cần có mạng. */
  /** `build` trả về các file đổi; giá trị null = xoá file. */
  commitMany(build: (files: Record<string, string>) => Record<string, string | null>, message: string): Promise<boolean> {
    return this.serial(async () => {
      this.emit({ status: 'syncing' });
      try {
        // 1) đẩy hàng đợi cũ để không ghi đè
        if (this.pending.length) {
          const batch = [...this.pending];
          const byPath = new Map<string, QueuedOp[]>();
          for (const q of batch) byPath.set(q.op.path, [...(byPath.get(q.op.path) ?? []), q]);
          for (const [path, list] of byPath) await this.writePath(path, list);
        }
        for (let attempt = 0; attempt < 3; attempt++) {
          const snap = await this.backend.fetchAll();
          if (!snap) continue;
          const changed = build(snap.files);
          const changes = Object.entries(changed).map(([path, text]) => (text === null ? { path, text: '', delete: true } : { path, text }));
          if (!changes.length) { this.server = snap; this.serverVer++; await this.save(); this.emit({ status: 'idle' }); return false; }
          try {
            await this.backend.commitMany(changes, message);
            const fresh = await this.backend.fetchAll();
            if (fresh) { this.server = fresh; this.serverVer++; }
            await this.save();
            this.emit({ status: 'idle', error: undefined, lastSync: new Date().toISOString() });
            return true;
          } catch (e) {
            if (!(e instanceof ConflictError)) throw e;
          }
        }
        throw new Error('Không commit được do xung đột liên tục.');
      } catch (e) {
        this.fail(e);
        throw e;
      }
    });
  }

  /** Đọc/ghi thẳng 1 file ngoài bộ dữ liệu (vd. push.json). Cần có mạng; ném ConflictError nếu sha đã cũ. */
  getRaw(path: string) { return this.serial(() => this.backend.getFile(path)); }
  putRaw(path: string, text: string, sha: string | undefined, message: string) {
    return this.serial(() => this.backend.putFile(path, text, sha, message));
  }

  async reset() { this.pending = []; this.server = { files: {}, shas: {} }; this.serverVer++; await this.persist.clear(); this.emit({ loaded: false }); }
  /** Chỉ dùng để xuất dữ liệu: bản hiển thị (đã gồm thao tác chưa gửi). */
  get snapshotFiles() { return this.state.files; }
}

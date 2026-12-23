export class ConflictError extends Error { constructor(msg = 'conflict') { super(msg); this.name = 'ConflictError'; } }
export class NetworkError extends Error { constructor(msg = 'network') { super(msg); this.name = 'NetworkError'; } }
export class AuthError extends Error { constructor(msg = 'auth') { super(msg); this.name = 'AuthError'; } }

export interface Snapshot {
  files: Record<string, string>;
  shas: Record<string, string>;
  etag?: string;
}
/** `delete`: xoá file này (text bị bỏ qua). */
export interface FileChange { path: string; text: string; delete?: boolean }

export interface Backend {
  /** Đọc toàn bộ file dữ liệu. Trả null nếu không đổi so với `prev` (304). */
  fetchAll(prev?: Snapshot): Promise<Snapshot | null>;
  getFile(path: string): Promise<{ text: string | undefined; sha?: string }>;
  /** Ghi 1 file (1 commit). Ném ConflictError nếu `sha` không còn đúng. */
  putFile(path: string, text: string, sha: string | undefined, message: string): Promise<{ sha: string }>;
  /** Ghi nhiều file trong đúng 1 commit (Git Data API). Ném ConflictError nếu nhánh đã đổi. */
  commitMany(changes: FileChange[], message: string): Promise<{ shas: Record<string, string> }>;
}

/** File nào thuộc dữ liệu (bỏ README, .gitattributes…). */
export const isDataPath = (p: string) =>
  /^transactions\/[^/]+\.csv$/.test(p) || /^(categories|budgets|budget_notes|calendar|closings|cash|balances)\.csv$/.test(p) || p === 'settings.json';

/** Backend giả lập trong bộ nhớ (chế độ dùng thử + test): cùng ngữ nghĩa sha/xung đột như GitHub. */
export class MemoryBackend implements Backend {
  files = new Map<string, { text: string; sha: string }>();
  commits: string[] = [];
  online = true;
  private n = 0;
  failNext: Error | null = null;

  constructor(initial: Record<string, string> = {}) {
    for (const [p, t] of Object.entries(initial)) this.files.set(p, { text: t, sha: this.nextSha() });
  }
  private nextSha() { return `sha${++this.n}`; }
  private guard() {
    if (!this.online) throw new NetworkError();
    if (this.failNext) { const e = this.failNext; this.failNext = null; throw e; }
  }
  async fetchAll(prev?: Snapshot): Promise<Snapshot | null> {
    this.guard();
    const etag = String(this.commits.length);
    if (prev?.etag === etag) return null;
    const files: Record<string, string> = {}, shas: Record<string, string> = {};
    for (const [p, f] of this.files) if (isDataPath(p)) { files[p] = f.text; shas[p] = f.sha; }
    return { files, shas, etag };
  }
  async getFile(path: string) {
    this.guard();
    const f = this.files.get(path);
    return { text: f?.text, sha: f?.sha };
  }
  async putFile(path: string, text: string, sha: string | undefined, message: string) {
    this.guard();
    const cur = this.files.get(path);
    if ((cur && cur.sha !== sha) || (!cur && sha)) throw new ConflictError();
    const next = { text, sha: this.nextSha() };
    this.files.set(path, next);
    this.commits.push(message);
    return { sha: next.sha };
  }
  async commitMany(changes: FileChange[], message: string) {
    this.guard();
    const shas: Record<string, string> = {};
    for (const c of changes) {
      if (c.delete) { this.files.delete(c.path); continue; }
      const f = { text: c.text, sha: this.nextSha() }; this.files.set(c.path, f); shas[c.path] = f.sha;
    }
    this.commits.push(message);
    return { shas };
  }
}

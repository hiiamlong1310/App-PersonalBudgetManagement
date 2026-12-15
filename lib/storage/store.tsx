'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Model } from '@/lib/domain/model';
import { todayISO, type ISODate } from '@/lib/domain/dates';
import type { CalendarDay, Category, Dataset, Settings, Tx } from '@/lib/domain/types';
import { newId } from '@/lib/format';
import { setCategoryIndex } from '@/lib/i18n';
import { AuthError, MemoryBackend, NetworkError, type Backend } from './backend';
import { decryptText, deriveKey, encryptText, newSalt } from './crypto';
import { GitHubBackend } from './github';
import { clearAll, clearSession, idbPersist, loadConfig, loadSession, MemoryPersist, saveConfig, saveSession, touchSession, type StoredConfig } from './persist';
import { ops, parseDataset, renameCategoryInFiles } from './schema';
import { SyncEngine, type SyncState } from './sync';
import { demoFiles } from './demoData';
import { zipFiles } from './exportZip';

export type Phase = 'loading' | 'setup' | 'locked' | 'ready';

export interface SetupForm { owner: string; repo: string; branch: string; token: string; pin: string; apiBase?: string }

interface AppCtx {
  phase: Phase;
  demo: boolean;
  config: StoredConfig | null;
  sync: SyncState;
  data: Dataset;
  model: Model;
  today: ISODate;
  setup(f: SetupForm): Promise<void>;
  unlock(pin: string): Promise<void>;
  startDemo(): void;
  logout(): Promise<void>;
  /** Khoá ngay, lần mở sau phải nhập PIN. */
  lock(): Promise<void>;
  refresh(): Promise<void>;
  flushNow(): Promise<void>;
  addTx(t: { date: string; category: string; amount: number; note: string }): void;
  updateTx(old: Tx, t: { date: string; category: string; amount: number; note: string }): void;
  deleteTx(t: Tx): void;
  setBudget(period: string, item: string, amount: number): void;
  setBudgetNote(item: string, note: string): void;
  copyBudget(from: string, to: string): void;
  /** Đặt nhiều khoản ngân sách của một kỳ trong một lần lưu. */
  applyBudget(period: string, items: { item: string; amount: number }[]): void;
  setCalendar(d: CalendarDay): void;
  setClosing(period: string, actual: number | null): void;
  setCash(account: string, amount: number): void;
  updateCategory(c: Category): void;
  renameCategory(order: number, to: string): Promise<void>;
  patchSettings(p: Partial<Settings>): void;
  exportFiles(): Record<string, string>;
  exportZip(): Uint8Array;
  /** Đọc/ghi file phụ ngoài bộ dữ liệu (push.json). Cần mạng. */
  readRaw(path: string): Promise<{ text?: string; sha?: string }>;
  writeRaw(path: string, text: string, sha: string | undefined, message: string): Promise<void>;
}

const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppProvider thiếu');
  return c;
};

const EMPTY: SyncState = { files: {}, pending: 0, status: 'idle', loaded: false };
const noopSub = () => () => {};

function useEngineState(engine: SyncEngine | null): SyncState {
  return useSyncExternalStore(
    engine ? engine.subscribe : noopSub,
    engine ? engine.getState : () => EMPTY,
    () => EMPTY,
  );
}

function initialToday(): ISODate {
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search).get('today');
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q; // chỉ để xem thử/chụp màn hình
  }
  return todayISO();
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [config, setConfig] = useState<StoredConfig | null>(null);
  const [engine, setEngine] = useState<SyncEngine | null>(null);
  const [demo, setDemo] = useState(false);
  const [today, setToday] = useState<ISODate>('2000-01-01');
  const keyRef = useRef<CryptoKey | null>(null);
  const sync = useEngineState(engine);

  useEffect(() => {
    setToday(initialToday());
    const onVis = () => { if (document.visibilityState === 'visible') setToday(initialToday()); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const boot = useCallback((backend: Backend, persist: ConstructorParameters<typeof SyncEngine>[1]) => {
    const e = new SyncEngine(backend, persist);
    e.start();
    setEngine(e);
    setPhase('ready');
    void e.init();
  }, []);

  // Mở app: chưa cấu hình → màn hình kết nối; dùng gần nhất ≤ 10 phút → vào thẳng; còn lại → hỏi PIN
  useEffect(() => {
    let alive = true;
    (async () => {
      const c = await loadConfig().catch(() => undefined);
      if (!alive) return;
      setConfig(c ?? null);
      if (!c) { setPhase('setup'); return; }
      const key = await loadSession(c.salt);
      if (key) {
        try {
          const token = await decryptText(key, c.tokenEnc);
          if (!alive) return;
          keyRef.current = key;
          void touchSession();
          boot(new GitHubBackend({ owner: c.owner, repo: c.repo, branch: c.branch, token, apiBase: c.apiBase }), idbPersist(key));
          return;
        } catch { await clearSession(); }
      }
      if (alive) setPhase('locked');
    })();
    return () => { alive = false; };
  }, [boot]);

  // Đang dùng app: ghi nhận thời điểm dùng gần nhất (mỗi 30 giây khi đang mở, và lúc rời/quay lại app)
  useEffect(() => {
    if (phase !== 'ready' || demo) return;
    const touch = () => { void touchSession(); };
    const iv = setInterval(() => { if (document.visibilityState === 'visible') touch(); }, 30_000);
    document.addEventListener('visibilitychange', touch);
    window.addEventListener('pagehide', touch);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', touch); window.removeEventListener('pagehide', touch); };
  }, [phase, demo]);

  const unlock = useCallback(async (pin: string) => {
    const c = config ?? (await loadConfig());
    if (!c) throw new Error('Chưa cấu hình');
    const key = await deriveKey(pin, c.salt);
    let token: string;
    try { token = await decryptText(key, c.tokenEnc); } catch { throw new Error('Sai PIN'); }
    keyRef.current = key;
    await saveSession(key, c.salt);
    boot(new GitHubBackend({ owner: c.owner, repo: c.repo, branch: c.branch, token, apiBase: c.apiBase }), idbPersist(key));
  }, [config, boot]);

  const setup = useCallback(async (f: SetupForm) => {
    if (f.pin.length < 4) throw new Error('PIN tối thiểu 4 ký tự');
    const backend = new GitHubBackend({ owner: f.owner.trim(), repo: f.repo.trim(), branch: f.branch.trim() || 'main', token: f.token.trim(), apiBase: f.apiBase?.trim() || undefined });
    try {
      await backend.fetchAll(); // kiểm tra token/repo trước khi lưu
    } catch (e) {
      if (e instanceof AuthError) throw new Error('Token không hợp lệ, đã hết hạn hoặc không có quyền với repo này.');
      if (e instanceof NetworkError) throw new Error('Không kết nối được tới GitHub. Kiểm tra mạng rồi thử lại.');
      throw e;
    }
    const salt = newSalt();
    const key = await deriveKey(f.pin, salt);
    const c: StoredConfig = {
      owner: f.owner.trim(), repo: f.repo.trim(), branch: f.branch.trim() || 'main', apiBase: f.apiBase?.trim() || undefined,
      salt, tokenEnc: await encryptText(key, f.token.trim()),
    };
    await saveConfig(c);
    setConfig(c);
    keyRef.current = key;
    await saveSession(key, salt);
    boot(backend, idbPersist(key));
  }, [boot]);

  const startDemo = useCallback(() => {
    setDemo(true);
    boot(new MemoryBackend(demoFiles()), new MemoryPersist());
  }, [boot]);

  /** Khoá ngay: lần mở sau phải nhập PIN. Thao tác chưa gửi vẫn nằm trong bản lưu tạm đã mã hoá. */
  const lock = useCallback(async () => {
    engine?.stop();
    await clearSession();
    keyRef.current = null;
    setEngine(null);
    setPhase('locked');
  }, [engine]);

  const logout = useCallback(async () => {
    engine?.stop();
    await clearAll();
    keyRef.current = null;
    setEngine(null); setConfig(null); setDemo(false);
    setPhase('setup');
  }, [engine]);

  const data = useMemo(() => parseDataset(sync.files), [sync.files]);
  useMemo(() => setCategoryIndex(data.categories), [data.categories]); // tên hiển thị tuỳ chỉnh tìm theo mã danh mục
  const model = useMemo(() => new Model(data, today), [data, today]);

  const act = useMemo(() => {
    const e = () => engine!;
    const now = () => new Date().toISOString();
    const txOf = (t: { date: string; category: string; amount: number; note: string }, old?: Tx): Tx => ({
      id: old?.id ?? newId(), date: t.date, category: t.category, amount: t.amount, note: t.note,
      created_at: old?.created_at ?? now(), updated_at: now(),
    });
    return {
      refresh: async () => { await e().refresh(); await e().flush(); },
      flushNow: () => e().flush(),
      addTx: (t: Parameters<AppCtx['addTx']>[0]) => e().enqueue(ops.txUpsert(txOf(t))),
      updateTx: (old: Tx, t: Parameters<AppCtx['addTx']>[0]) => {
        const next = txOf(t, old);
        // đổi ngày sang kỳ khác = xoá ở file cũ + thêm ở file mới
        e().enqueue([ops.txDelete(old), ops.txUpsert(next)]);
      },
      deleteTx: (t: Tx) => e().enqueue(ops.txDelete(t)),
      setBudget: (p: string, item: string, amount: number) => e().enqueue(ops.budgetSet(p, item, amount)),
      setBudgetNote: (item: string, note: string) => e().enqueue(ops.budgetNoteSet(item, note)),
      setCalendar: (d: CalendarDay) => e().enqueue(ops.calendarSet(d)),
      setClosing: (p: string, v: number | null) => e().enqueue(ops.closingSet(p, v)),
      setCash: (a: string, v: number) => e().enqueue(ops.cashSet(a, v, now())),
      updateCategory: (c: Category) => e().enqueue(ops.categoryUpsert(c)),
      patchSettings: (p: Partial<Settings>) => e().enqueue(ops.settingsPatch(p)),
    };
  }, [engine]);

  const ctx: AppCtx = useMemo(() => ({
    phase, demo, config, sync, data, model, today, setup, unlock, startDemo, logout, lock,
    refresh: engine ? act.refresh : async () => {},
    flushNow: engine ? act.flushNow : async () => {},
    addTx: act.addTx, updateTx: act.updateTx, deleteTx: act.deleteTx,
    setBudget: act.setBudget, setBudgetNote: act.setBudgetNote,
    copyBudget: (from, to) => {
      const items = data.budgets.filter((b) => b.period === from);
      engine?.enqueue(items.map((b) => ops.budgetSet(to, b.item, b.amount)));
    },
    applyBudget: (period, items) => { if (items.length) engine?.enqueue(items.map((x) => ops.budgetSet(period, x.item, x.amount))); },
    setCalendar: act.setCalendar, setClosing: act.setClosing, setCash: act.setCash,
    updateCategory: act.updateCategory,
    renameCategory: async (order, to) => {
      const cur = data.categories.find((c) => c.order === order);
      if (!cur || !engine || cur.name === to) return;
      if (data.categories.some((c) => c.name === to)) throw new Error('Tên danh mục đã tồn tại');
      await engine.commitMany((files) => renameCategoryInFiles(files, cur.name, to), `Đổi tên danh mục "${cur.name}" → "${to}"`);
    },
    patchSettings: act.patchSettings,
    exportFiles: () => sync.files,
    exportZip: () => zipFiles(sync.files),
    readRaw: async (path) => {
      if (!engine) throw new Error('Chưa kết nối');
      return engine.getRaw(path);
    },
    writeRaw: async (path, text, sha, message) => {
      if (!engine) throw new Error('Chưa kết nối');
      await engine.putRaw(path, text, sha, message);
    },
  }), [phase, demo, config, sync, data, model, today, setup, unlock, startDemo, logout, lock, engine, act]);

  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}

'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Model } from '@/lib/domain/model';
import { todayISO, type ISODate } from '@/lib/domain/dates';
import { prevPeriod } from '@/lib/domain/period';
import type { Balance, CalendarDay, Category, Dataset, Settings, Tx } from '@/lib/domain/types';
import { newId } from '@/lib/format';
import { setCategoryIndex } from '@/lib/i18n';
import { AuthError, isDataPath, MemoryBackend, NetworkError, type Backend } from './backend';
import { CloudAuth, CloudBackend, cloudCfg, type OtpType, type Session } from './cloud';
import { decryptText, deriveKey, encryptText, newSalt } from './crypto';
import { bioGetPin } from './biometric';
import { GitHubBackend } from './github';
import { clearAll, clearSession, idbPersist, isCloud, loadConfig, loadSession, MemoryPersist, saveConfig, saveSession, touchSession, type CloudConfig, type StoredConfig } from './persist';
import { starterFiles } from './starter';
import { ops, parseDataset, renameCategoryInFiles } from './schema';
import { SyncEngine, type SyncState } from './sync';
import { demoFiles, practiceFiles } from './demoData';
import { markTourPending, resetTour } from '@/lib/tour/store';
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
  /** Có cấu hình Supabase (bản build có biến môi trường) → màn đăng nhập hiện form tài khoản. */
  cloudAvailable: boolean;
  /** Tài khoản mới, chưa có dữ liệu → hiện bước “Bắt đầu”. */
  needsOnboard: boolean;
  cloudSignUp(email: string, password: string, invite: string): Promise<void>;
  cloudResend(email: string): Promise<void>;
  cloudVerify(type: OtpType, email: string, code: string): Promise<void>;
  cloudSignIn(email: string, password: string): Promise<void>;
  cloudSendReset(email: string): Promise<void>;
  /** Đặt mật khẩu mới cho phiên hiện tại (sau khi nhập mã quên mật khẩu, hoặc đổi trong Cài đặt). */
  cloudSetPassword(password: string): Promise<void>;
  /** Đặt PIN cho thiết bị sau khi đăng nhập, rồi vào app. */
  cloudSetPin(pin: string): Promise<void>;
  startFresh(openingBalance: number): Promise<void>;
  /** Thay toàn bộ dữ liệu bằng các file đọc từ bản sao lưu. */
  importFiles(files: Record<string, string>): Promise<void>;
  unlock(pin: string): Promise<void>;
  /** Mở khoá bằng vân tay / khuôn mặt (đã bật trước đó). */
  unlockBio(): Promise<void>;
  /** Kiểm tra PIN có đúng không (không mở khoá). */
  verifyPin(pin: string): Promise<boolean>;
  startDemo(): void;
  /** Sổ tập cho phần Hướng dẫn: mọi thao tác chạy trên dữ liệu giả trong bộ nhớ, sổ thật không bị đụng tới. */
  practice: boolean;
  startPractice(): void;
  stopPractice(): void;
  logout(): Promise<void>;
  /** Khoá ngay, lần mở sau phải nhập PIN. */
  lock(): Promise<void>;
  refresh(): Promise<void>;
  flushNow(): Promise<void>;
  addTx(t: { date: string; category: string; amount: number; note: string }): void;
  updateTx(old: Tx, t: { date: string; category: string; amount: number; note: string }): void;
  deleteTx(t: Tx): void;
  /** `null` = bỏ số đã nhập. */
  setBudget(period: string, item: string, amount: number | null): void;
  setBudgetNote(item: string, note: string): void;
  copyBudget(from: string, to: string): void;
  /** Đặt nhiều khoản ngân sách của một kỳ trong một lần lưu. */
  applyBudget(period: string, items: { item: string; amount: number | null }[]): void;
  setCalendar(d: CalendarDay): void;
  /** Số dư chuyển sang của một kỳ do người dùng tự nhập; null = trả về số app tự tính. */
  setCarry(period: string, amount: number | null): void;
  setCash(account: string, amount: number): void;
  /** Thêm / sửa một khoản nợ hoặc tích luỹ; mốc thời gian đặt lại về lúc lưu. */
  saveBalance(b: Omit<Balance, 'id' | 'updated_at'> & { id?: string }): void;
  deleteBalance(id: string): void;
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
  const [cloudAvailable, setCloudAvailable] = useState(false);
  const keyRef = useRef<CryptoKey | null>(null);
  const cfgRef = useRef<StoredConfig | null>(null);
  const authRef = useRef<CloudAuth | null>(null);
  // Sổ tập (Hướng dẫn): một bộ máy riêng trong bộ nhớ; khi bật, mọi dữ liệu và thao tác chuyển sang nó, bộ máy thật vẫn đồng bộ như cũ
  const [practiceEngine, setPracticeEngine] = useState<SyncEngine | null>(null);
  const practiceRef = useRef<SyncEngine | null>(null);
  const realSync = useEngineState(engine);
  const pracSync = useEngineState(practiceEngine);
  const sync = practiceEngine ? pracSync : realSync;
  const active = practiceEngine ?? engine;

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

  /** Lưu lại phiên đăng nhập (mã hoá bằng PIN) mỗi khi token được làm mới. */
  const persistSession = useCallback((s: Session | null) => {
    const k = keyRef.current, c = cfgRef.current;
    if (!s || !k || !isCloud(c)) return;
    void encryptText(k, JSON.stringify(s)).then((authEnc) => { const next: CloudConfig = { ...c, authEnc }; cfgRef.current = next; return saveConfig(next); }).catch(() => {});
  }, []);
  const getAuth = useCallback((): CloudAuth => {
    if (!authRef.current) {
      const cc = cloudCfg();
      if (!cc) throw new Error('Chưa cấu hình');
      authRef.current = new CloudAuth(cc, null, persistSession);
    }
    return authRef.current;
  }, [persistSession]);
  const bootCloud = useCallback((c: CloudConfig, session: Session, key: CryptoKey) => {
    const cc = cloudCfg();
    if (!cc) throw new Error('Chưa cấu hình');
    cfgRef.current = c;
    const auth = new CloudAuth(cc, session, persistSession);
    authRef.current = auth;
    boot(new CloudBackend(cc, auth), idbPersist(key));
  }, [boot, persistSession]);

  // Mở app: chưa cấu hình → màn hình kết nối; dùng gần nhất ≤ 10 phút → vào thẳng; còn lại → hỏi PIN
  useEffect(() => {
    let alive = true;
    (async () => {
      const c = await loadConfig().catch(() => undefined);
      if (!alive) return;
      setConfig(c ?? null);
      cfgRef.current = c ?? null;
      setCloudAvailable(cloudCfg() !== null);
      if (!c) { setPhase('setup'); return; }
      const key = await loadSession(c.salt);
      if (key) {
        try {
          if (isCloud(c)) {
            const s = JSON.parse(await decryptText(key, c.authEnc)) as Session;
            if (!alive) return;
            keyRef.current = key;
            void touchSession();
            bootCloud(c, s, key);
            return;
          }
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
  }, [boot, bootCloud]);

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
    if (isCloud(c)) {
      let s: Session;
      try { s = JSON.parse(await decryptText(key, c.authEnc)) as Session; } catch { throw new Error('Sai PIN'); }
      keyRef.current = key;
      await saveSession(key, c.salt);
      bootCloud(c, s, key);
      return;
    }
    let token: string;
    try { token = await decryptText(key, c.tokenEnc); } catch { throw new Error('Sai PIN'); }
    keyRef.current = key;
    await saveSession(key, c.salt);
    boot(new GitHubBackend({ owner: c.owner, repo: c.repo, branch: c.branch, token, apiBase: c.apiBase }), idbPersist(key));
  }, [config, boot, bootCloud]);

  const unlockBio = useCallback(async () => {
    const c = config ?? (await loadConfig());
    if (!c) throw new Error('Chưa cấu hình');
    await unlock(await bioGetPin(c.salt));
  }, [config, unlock]);

  const verifyPin = useCallback(async (pin: string) => {
    const c = config ?? (await loadConfig());
    if (!c) return false;
    try { await decryptText(await deriveKey(pin, c.salt), isCloud(c) ? c.authEnc : c.tokenEnc); return true; } catch { return false; }
  }, [config]);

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
      kind: 'github', owner: f.owner.trim(), repo: f.repo.trim(), branch: f.branch.trim() || 'main', apiBase: f.apiBase?.trim() || undefined,
      salt, tokenEnc: await encryptText(key, f.token.trim()),
    };
    await saveConfig(c);
    setConfig(c);
    keyRef.current = key;
    await saveSession(key, salt);
    cfgRef.current = c;
    markTourPending(); // đăng nhập lần đầu trên thiết bị này → phải học hướng dẫn
    boot(backend, idbPersist(key));
  }, [boot]);

  const cloudSetPin = useCallback(async (pin: string) => {
    if (pin.length < 4) throw new Error('PIN tối thiểu 4 ký tự');
    const auth = authRef.current, s = auth?.session, cc = cloudCfg();
    if (!auth || !s || !cc) throw new Error('Phiên đăng nhập đã mất. Hãy đăng nhập lại.');
    const salt = newSalt();
    const key = await deriveKey(pin, salt);
    const c: CloudConfig = { kind: 'cloud', email: s.email, salt, authEnc: await encryptText(key, JSON.stringify(s)) };
    await saveConfig(c);
    cfgRef.current = c;
    setConfig(c);
    keyRef.current = key;
    await saveSession(key, salt);
    markTourPending(); // đăng nhập lần đầu trên thiết bị này → phải học hướng dẫn
    boot(new CloudBackend(cc, auth), idbPersist(key));
  }, [boot]);

  const startDemo = useCallback(() => {
    setDemo(true);
    boot(new MemoryBackend(demoFiles()), new MemoryPersist());
  }, [boot]);

  const startPractice = useCallback(() => {
    practiceRef.current?.stop();
    const e = new SyncEngine(new MemoryBackend(practiceFiles(initialToday())), new MemoryPersist());
    e.start();
    practiceRef.current = e;
    setPracticeEngine(e);
    void e.init();
  }, []);
  const stopPractice = useCallback(() => {
    practiceRef.current?.stop();
    practiceRef.current = null;
    setPracticeEngine(null);
  }, []);

  /** Khoá ngay: lần mở sau phải nhập PIN. Thao tác chưa gửi vẫn nằm trong bản lưu tạm đã mã hoá. */
  const lock = useCallback(async () => {
    stopPractice(); resetTour();
    engine?.stop();
    await clearSession();
    keyRef.current = null;
    authRef.current = null;
    setEngine(null);
    setPhase('locked');
  }, [engine, stopPractice]);

  const logout = useCallback(async () => {
    stopPractice(); resetTour();
    engine?.stop();
    try { await authRef.current?.signOut(); } catch { /* đã xoá phiên cục bộ */ }
    authRef.current = null; cfgRef.current = null;
    await clearAll();
    keyRef.current = null;
    setEngine(null); setConfig(null); setDemo(false);
    setPhase('setup');
  }, [engine, stopPractice]);

  // Tài khoản mới: đã nối được máy chủ mà chưa có file nào → mời tạo sổ hoặc khôi phục
  const needsOnboard = isCloud(config) && !demo && !!engine && !!realSync.lastSync && Object.keys(realSync.files).length === 0;

  const data = useMemo(() => parseDataset(sync.files), [sync.files]);
  useMemo(() => setCategoryIndex(data.categories), [data.categories]); // tên hiển thị tuỳ chỉnh tìm theo mã danh mục
  const model = useMemo(() => new Model(data, today), [data, today]);

  const act = useMemo(() => {
    const e = () => active!;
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
      setBudget: (p: string, item: string, amount: number | null) => e().enqueue(ops.budgetSet(p, item, amount)),
      setBudgetNote: (item: string, note: string) => e().enqueue(ops.budgetNoteSet(item, note)),
      setCalendar: (d: CalendarDay) => e().enqueue(ops.calendarSet(d)),
      setCash: (a: string, v: number) => e().enqueue(ops.cashSet(a, v, now())),
      saveBalance: (b: Parameters<AppCtx['saveBalance']>[0]) => e().enqueue(ops.balanceUpsert({ ...b, id: b.id ?? newId(), updated_at: now() })),
      deleteBalance: (id: string) => e().enqueue(ops.balanceDelete(id)),
      updateCategory: (c: Category) => e().enqueue(ops.categoryUpsert(c)),
      patchSettings: (p: Partial<Settings>) => e().enqueue(ops.settingsPatch(p)),
    };
  }, [active]);

  const ctx: AppCtx = useMemo(() => ({
    phase, demo, config, sync, data, model, today, setup, unlock, unlockBio, verifyPin, startDemo, logout, lock,
    practice: !!practiceEngine, startPractice, stopPractice,
    cloudAvailable, needsOnboard, cloudSetPin,
    cloudSignUp: (email, password, invite) => getAuth().signUp(email, password, invite),
    cloudResend: (email) => getAuth().resendSignup(email),
    cloudVerify: async (type, email, code) => { await getAuth().verify(type, email, code); },
    cloudSignIn: async (email, password) => { await getAuth().signIn(email, password); },
    cloudSendReset: (email) => getAuth().sendReset(email),
    cloudSetPassword: (password) => getAuth().updatePassword(password),
    startFresh: async (opening) => { if (engine) await engine.commitMany((files) => (Object.keys(files).length ? {} : starterFiles(today, opening)), 'Tạo sổ mới'); },
    importFiles: async (files) => {
      if (!engine) return;
      await engine.commitMany((cur) => {
        const out: Record<string, string | null> = { ...files };
        for (const p of Object.keys(cur)) if (isDataPath(p) && !(p in files)) out[p] = null;
        return out;
      }, 'Khôi phục từ bản sao lưu');
    },
    refresh: active ? act.refresh : async () => {},
    flushNow: active ? act.flushNow : async () => {},
    addTx: act.addTx, updateTx: act.updateTx, deleteTx: act.deleteTx,
    setBudget: act.setBudget, setBudgetNote: act.setBudgetNote,
    copyBudget: (from, to) => {
      const items = data.budgets.filter((b) => b.period === from);
      active?.enqueue(items.map((b) => ops.budgetSet(to, b.item, b.amount)));
    },
    applyBudget: (period, items) => { if (items.length) active?.enqueue(items.map((x) => ops.budgetSet(period, x.item, x.amount))); },
    setCalendar: act.setCalendar, setCash: act.setCash,
    setCarry: (p, v) => {
      if (p > data.settings.first_period) active?.enqueue(ops.closingSet(prevPeriod(p), v));
      else if (v !== null) active?.enqueue(ops.settingsPatch({ opening_balance: v }));
    },
    saveBalance: act.saveBalance, deleteBalance: act.deleteBalance,
    updateCategory: act.updateCategory,
    renameCategory: async (order, to) => {
      const cur = data.categories.find((c) => c.order === order);
      if (!cur || !active || cur.name === to) return;
      if (data.categories.some((c) => c.name === to)) throw new Error('Tên danh mục đã tồn tại');
      await active.commitMany((files) => renameCategoryInFiles(files, cur.name, to), `Đổi tên danh mục "${cur.name}" → "${to}"`);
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
  }), [phase, demo, config, sync, data, model, today, setup, unlock, unlockBio, verifyPin, startDemo, logout, lock, engine, active, practiceEngine, startPractice, stopPractice, act, cloudAvailable, needsOnboard, cloudSetPin, getAuth]);

  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}

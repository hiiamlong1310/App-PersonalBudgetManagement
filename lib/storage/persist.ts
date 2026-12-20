import { del, get, set } from 'idb-keyval';
import type { QueuedOp } from './sync';
import { decryptText, encryptText } from './crypto';

export interface Persisted {
  files: Record<string, string>;
  shas: Record<string, string>;
  etag?: string;
  pending: QueuedOp[];
  savedAt: string;
}
export interface Persist {
  load(): Promise<Persisted | null>;
  save(p: Persisted): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryPersist implements Persist {
  data: Persisted | null = null;
  async load() { return this.data ? structuredClone(this.data) : null; }
  async save(p: Persisted) { this.data = structuredClone(p); }
  async clear() { this.data = null; }
}

const CACHE_KEY = 'fin.cache.v1';
const CONFIG_KEY = 'fin.config.v1';

/** Cache nằm trong IndexedDB, mã hoá bằng khoá dẫn xuất từ PIN. */
export function idbPersist(key: CryptoKey): Persist {
  return {
    async load() {
      const blob = await get<string>(CACHE_KEY);
      if (!blob) return null;
      try { return JSON.parse(await decryptText(key, blob)) as Persisted; } catch { return null; }
    },
    async save(p) { await set(CACHE_KEY, await encryptText(key, JSON.stringify(p))); },
    async clear() { await del(CACHE_KEY); },
  };
}

/** Kết nối repo GitHub bằng token (bản cũ không có `kind`). */
export interface GithubConfig {
  kind?: 'github';
  owner: string; repo: string; branch: string; apiBase?: string;
  salt: string; tokenEnc: string;
}
/** Tài khoản email + mật khẩu; `authEnc` = phiên đăng nhập (JSON) mã hoá bằng PIN. */
export interface CloudConfig { kind: 'cloud'; email: string; salt: string; authEnc: string }
export type StoredConfig = GithubConfig | CloudConfig;
export const isCloud = (c: StoredConfig | null | undefined): c is CloudConfig => c?.kind === 'cloud';
export const loadConfig = () => get<StoredConfig>(CONFIG_KEY);
export const saveConfig = (c: StoredConfig) => set(CONFIG_KEY, c);
export async function clearAll() { await Promise.all([del(CONFIG_KEY), del(CACHE_KEY), del(SESSION_KEY), del('fin.bio.v1')]); }

// ── Phiên mở khoá: quay lại trong vòng 10 phút kể từ lần dùng gần nhất thì không hỏi PIN ──
// Lưu chính khoá AES đã dẫn xuất từ PIN (CryptoKey không xuất ra được: không đọc được byte khoá,
// chỉ dùng để giải mã trên trình duyệt này) kèm thời điểm dùng gần nhất. Token vẫn chỉ nằm ở dạng mã hoá.
const SESSION_KEY = 'fin.session.v1';
export const SESSION_MS = 10 * 60 * 1000;
interface StoredSession { key: CryptoKey; salt: string; at: number }

export async function saveSession(key: CryptoKey, salt: string): Promise<void> {
  try { await set(SESSION_KEY, { key, salt, at: Date.now() } satisfies StoredSession); } catch { /* trình duyệt không lưu được CryptoKey → luôn hỏi PIN */ }
}
/** Ghi nhận "vừa dùng app". */
export async function touchSession(): Promise<void> {
  try {
    const s = await get<StoredSession>(SESSION_KEY);
    if (s) await set(SESSION_KEY, { ...s, at: Date.now() });
  } catch { /* bỏ qua */ }
}
/** Khoá còn hiệu lực (cùng salt, dùng gần nhất ≤ 10 phút trước) hoặc null. Hết hạn thì xoá luôn. */
export async function loadSession(salt: string, now = Date.now()): Promise<CryptoKey | null> {
  try {
    const s = await get<StoredSession>(SESSION_KEY);
    if (!s) return null;
    const age = now - s.at;
    if (s.salt === salt && s.key instanceof CryptoKey && age <= SESSION_MS && age > -60_000) return s.key;
    await del(SESSION_KEY);
  } catch { /* bỏ qua */ }
  return null;
}
export const clearSession = () => del(SESSION_KEY).catch(() => {});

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

export interface StoredConfig {
  owner: string; repo: string; branch: string; apiBase?: string;
  salt: string; tokenEnc: string;
}
export const loadConfig = () => get<StoredConfig>(CONFIG_KEY);
export const saveConfig = (c: StoredConfig) => set(CONFIG_KEY, c);
export async function clearAll() { await Promise.all([del(CONFIG_KEY), del(CACHE_KEY)]); }

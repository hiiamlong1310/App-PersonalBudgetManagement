'use client';
// Cài đặt riêng từng thiết bị (theme, ngôn ngữ), lưu ở localStorage.
// `public/prefs-init.js` đọc cùng các khoá này trước khi trang hiện ra, để không nháy màu.
import { useSyncExternalStore } from 'react';
import { withCatName, type CatNameOverrides, type NameLang } from './i18n-cat';

export type Theme = 'light' | 'purple';
export type Lang = 'vi' | 'en' | 'ko' | 'zh';
/** Ngôn ngữ tên danh mục: “auto” = theo ngôn ngữ app. */
export type CatLang = 'auto' | Lang;
export const THEMES: readonly Theme[] = ['light', 'purple'];
export const LANGS: readonly Lang[] = ['vi', 'en', 'ko', 'zh'];
export const CAT_LANGS: readonly CatLang[] = ['auto', 'vi', 'en', 'ko', 'zh'];
/** Giá trị cho thuộc tính lang của <html> (chọn đúng phông chữ Hán/Hàn). */
export const LANG_TAG: Record<Lang, string> = { vi: 'vi', en: 'en', ko: 'ko', zh: 'zh-CN' };
export const DEFAULT_THEME: Theme = 'light';
export const DEFAULT_LANG: Lang = 'vi';
export const DEFAULT_CAT_LANG: CatLang = 'auto';
/** Màu thanh trạng thái trình duyệt (khớp --bg). */
export const THEME_COLOR: Record<Theme, string> = { light: '#f1f5f6', purple: '#f4f0fb' };

const KEY = { theme: 'pref.theme', lang: 'pref.lang' } as const;
const EVENT = 'prefs-change';

function read<T extends string>(key: string, allowed: readonly T[], def: T): T {
  try {
    const v = window.localStorage.getItem(key);
    return v !== null && (allowed as readonly string[]).includes(v) ? (v as T) : def;
  } catch {
    return def;
  }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* chế độ riêng tư: chỉ áp dụng cho phiên này */ }
}

let theme: Theme | null = null;
let lang: Lang | null = null;
const getTheme = () => (theme ??= read(KEY.theme, THEMES, DEFAULT_THEME));
const getLang = () => (lang ??= read(KEY.lang, LANGS, DEFAULT_LANG));
/** Tên danh mục luôn theo ngôn ngữ app (đã bỏ lựa chọn riêng; giá trị cũ lưu trong máy bị bỏ qua). */
const getCatLang = (): CatLang => DEFAULT_CAT_LANG;

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === QUICK_KEY) quick = null;
    else if (e.key === READ_KEY) readList = null;
    else if (e.key === VEIL_KEY) veil = null;
    else if (e.key === VEIL_ON_KEY) veilOn = null;
    else if (e.key === KEY.theme) theme = null;
    else if (e.key === KEY.lang) lang = null;
    else if (e.key === NAMES_KEY) catNames = null;
    else return;
    cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', onStorage); // đổi ở tab khác
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', onStorage); };
}

export function applyTheme(t: Theme, animate = false) {
  const root = document.documentElement;
  if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('theme-anim');
    window.setTimeout(() => root.classList.remove('theme-anim'), 600);
  }
  root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[t]);
}

export function setTheme(t: Theme) {
  theme = t;
  write(KEY.theme, t);
  applyTheme(t, true);
  window.dispatchEvent(new Event(EVENT));
}
export function setLang(l: Lang) {
  lang = l;
  write(KEY.lang, l);
  document.documentElement.lang = LANG_TAG[l];
  window.dispatchEvent(new Event(EVENT));
}

/** Lúc dựng HTML tĩnh luôn là mặc định; trên trình duyệt đọc giá trị đã lưu. */
export const useTheme = () => useSyncExternalStore(subscribe, getTheme, () => DEFAULT_THEME);
export const useLang = () => useSyncExternalStore(subscribe, getLang, () => DEFAULT_LANG);
export const useCatLang = () => useSyncExternalStore(subscribe, getCatLang, () => DEFAULT_CAT_LANG);

// Tên danh mục người dùng tự sửa theo từng ngôn ngữ (en/ko/zh; tiếng Việt là tên gốc trong dữ liệu). Riêng từng thiết bị.
const NAMES_KEY = 'pref.catNames';
const NAMES_SSR: CatNameOverrides = {};
let catNames: CatNameOverrides | null = null;
export function getCatNames(): CatNameOverrides {
  if (catNames) return catNames;
  const out: CatNameOverrides = {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(NAMES_KEY) ?? '{}');
    for (const l of ['en', 'ko', 'zh'] as const) {
      const rec = raw?.[l];
      if (!rec || typeof rec !== 'object') continue;
      const clean: Record<number, string> = {};
      for (const [k, v] of Object.entries(rec)) if (Number.isInteger(Number(k)) && typeof v === 'string' && v.trim()) clean[Number(k)] = v.trim().slice(0, 60);
      if (Object.keys(clean).length) out[l] = clean;
    }
  } catch { /* dùng tên mặc định */ }
  return (catNames = out);
}
function saveCatNames(next: CatNameOverrides) {
  catNames = next;
  write(NAMES_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
}
/** Đặt tên danh mục `order` ở ngôn ngữ `lang`; rỗng/null = về tên mặc định. */
export const setCatName = (lang: NameLang, order: number, name: string | null) => saveCatNames(withCatName(getCatNames(), lang, order, name));
/** Về tên mặc định cho cả ngôn ngữ `lang`. */
export function resetCatNames(lang: NameLang) {
  const next = { ...getCatNames() };
  delete next[lang];
  saveCatNames(next);
}
export const useCatNames = () => useSyncExternalStore(subscribe, getCatNames, () => NAMES_SSR);

// Thời gian màn hình chờ khi chuyển tab (giây): mặc định 2, chọn từ 1 đến 5.
export const VEIL_MIN = 1;
export const VEIL_MAX = 5;
export const VEIL_DEFAULT = 2;
const VEIL_KEY = 'pref.veil';
let veil: number | null = null;
export function getVeilSec(): number {
  if (veil !== null) return veil;
  let n = VEIL_DEFAULT;
  try {
    const v = Number(window.localStorage.getItem(VEIL_KEY));
    if (Number.isInteger(v) && v >= VEIL_MIN && v <= VEIL_MAX) n = v;
  } catch { /* dùng mặc định */ }
  return (veil = n);
}
export function setVeilSec(n: number) {
  veil = Math.min(VEIL_MAX, Math.max(VEIL_MIN, Math.round(n)));
  write(VEIL_KEY, String(veil));
  window.dispatchEvent(new Event(EVENT));
}
// Bật / tắt màn hình chờ (mặc định bật).
const VEIL_ON_KEY = 'pref.veilOn';
let veilOn: boolean | null = null;
export function getVeilOn(): boolean {
  if (veilOn !== null) return veilOn;
  let on = true;
  try { on = window.localStorage.getItem(VEIL_ON_KEY) !== '0'; } catch { /* dùng mặc định */ }
  return (veilOn = on);
}
export function setVeilOn(on: boolean) {
  veilOn = on;
  write(VEIL_ON_KEY, on ? '1' : '0');
  window.dispatchEvent(new Event(EVENT));
}
export const useVeilOn = () => useSyncExternalStore(subscribe, getVeilOn, () => true);
export const useVeilSec = () => useSyncExternalStore(subscribe, getVeilSec, () => VEIL_DEFAULT);

// Thứ tự danh mục trong Nhập nhanh (riêng từng thiết bị). Lưu mã `order` của danh mục (không đổi khi đổi tên).
/** Đề xuất mặc định: Ăn uống → Hẹn hò → Bạn bè → Sinh hoạt → Xe → Nhà → Cước → Dịp đặc biệt → Khác → Trả nợ → Gửi tiết kiệm → Vay → Thu khác; phần còn lại theo thứ tự gốc. */
export const QUICK_ORDER_DEFAULT: readonly number[] = [6, 7, 10, 9, 8, 4, 5, 11, 12, 14, 15, 92, 13, 3, 1, 2, 16, 91];
const QUICK_KEY = 'pref.quickOrder';
let quick: number[] | null = null;
export function getQuickOrder(): number[] {
  if (quick) return quick;
  let v: number[] = [...QUICK_ORDER_DEFAULT];
  try {
    const raw = window.localStorage.getItem(QUICK_KEY);
    const a = raw ? JSON.parse(raw) : null;
    if (Array.isArray(a) && a.every((x) => Number.isInteger(x))) v = a as number[];
  } catch { /* dùng mặc định */ }
  return (quick = v);
}
export function setQuickOrder(v: number[] | null) {
  quick = v ?? [...QUICK_ORDER_DEFAULT];
  if (v) write(QUICK_KEY, JSON.stringify(v));
  else { try { window.localStorage.removeItem(QUICK_KEY); } catch { /* bỏ qua */ } }
  window.dispatchEvent(new Event(EVENT));
}
const QUICK_SSR: number[] = [...QUICK_ORDER_DEFAULT];
export const useQuickOrder = () => useSyncExternalStore(subscribe, getQuickOrder, () => QUICK_SSR);
/** Xếp danh mục theo thứ tự đã chọn; danh mục chưa có trong danh sách (mới thêm) nằm cuối theo thứ tự gốc. */
export function byQuickOrder<T extends { order: number }>(cats: T[], rank: readonly number[]): T[] {
  const at = (c: T) => { const i = rank.indexOf(c.order); return i < 0 ? rank.length + c.order : i; };
  return [...cats].sort((a, b) => at(a) - at(b));
}

// Thông báo đã đọc (riêng từng thiết bị). Lưu danh sách khoá, giữ tối đa READ_MAX khoản gần nhất.
const READ_KEY = 'pref.noticeRead';
const READ_MAX = 400;
let readList: ReadonlySet<string> | null = null;
const READ_SSR: ReadonlySet<string> = new Set();
export function getRead(): ReadonlySet<string> {
  if (readList) return readList;
  let v: string[] = [];
  try {
    const a = JSON.parse(window.localStorage.getItem(READ_KEY) ?? '[]');
    if (Array.isArray(a)) v = a.filter((x) => typeof x === 'string');
  } catch { /* coi như chưa đọc gì */ }
  return (readList = new Set(v));
}
/** Đánh dấu đã đọc (`read` = true) hoặc chưa đọc (false) cho các khoá. */
export function markRead(keys: readonly string[], read = true) {
  const cur = [...getRead()];
  const next = read ? [...cur.filter((k) => !keys.includes(k)), ...keys] : cur.filter((k) => !keys.includes(k));
  const trimmed = next.slice(-READ_MAX);
  readList = new Set(trimmed);
  write(READ_KEY, JSON.stringify(trimmed));
  window.dispatchEvent(new Event(EVENT));
}
export const useRead = () => useSyncExternalStore(subscribe, getRead, () => READ_SSR);

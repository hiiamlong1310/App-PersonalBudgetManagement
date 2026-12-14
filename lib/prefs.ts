'use client';
// Cài đặt riêng từng thiết bị (theme, ngôn ngữ), lưu ở localStorage.
// `public/prefs-init.js` đọc cùng các khoá này trước khi trang hiện ra, để không nháy màu.
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'purple';
export type Lang = 'vi' | 'en';
export const THEMES: readonly Theme[] = ['light', 'purple'];
export const LANGS: readonly Lang[] = ['vi', 'en'];
export const DEFAULT_THEME: Theme = 'light';
export const DEFAULT_LANG: Lang = 'vi';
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

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY.theme) theme = null;
    else if (e.key === KEY.lang) lang = null;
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
  document.documentElement.lang = l;
  window.dispatchEvent(new Event(EVENT));
}

/** Lúc dựng HTML tĩnh luôn là mặc định; trên trình duyệt đọc giá trị đã lưu. */
export const useTheme = () => useSyncExternalStore(subscribe, getTheme, () => DEFAULT_THEME);
export const useLang = () => useSyncExternalStore(subscribe, getLang, () => DEFAULT_LANG);

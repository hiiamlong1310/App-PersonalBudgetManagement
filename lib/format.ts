import { currentLang } from './i18n';

/** Số kiểu Excel của người dùng: 1,234,567 — số 0 hiển thị "-"; âm có dấu trừ. */
export function fmt(n: number | null | undefined, zero = '-'): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '';
  const r = Math.round(n);
  if (r === 0) return zero;
  return r.toLocaleString('en-US');
}
export const fmtPct = (x: number | null | undefined, digits = 0): string =>
  x === null || x === undefined ? '-' : `${(x * 100).toFixed(digits)}%`;

/** Trục biểu đồ: nghìn → "k", từ 1 triệu → "tr" (ngôn ngữ khác: "M"). */
export function fmtK(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}${currentLang() === 'vi' ? 'tr' : 'M'}`;
  if (a >= 1000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

/** Hiểu "35k", "1.5tr", "1tr2", "35,000", "35.000", "-20k". Trả NaN nếu không hiểu. */
export function parseAmount(input: string): number {
  let s = input.trim().toLowerCase().replace(/\s+/g, '').replace(/đ$/, '');
  if (!s) return NaN;
  let sign = 1;
  if (s.startsWith('-')) { sign = -1; s = s.slice(1); }
  const tr = /^(\d+(?:[.,]\d+)?)(tr|m|triệu)(\d+)?$/.exec(s);
  if (tr) {
    const base = parseFloat(tr[1].replace(',', '.')) * 1_000_000;
    // "1tr2" = 1,200,000
    const tail = tr[3] ? parseInt(tr[3], 10) * 10 ** (6 - tr[3].length) : 0;
    return sign * Math.round(base + tail);
  }
  const k = /^(\d+(?:[.,]\d+)?)(k|nghìn|ngàn)$/.exec(s);
  if (k) return sign * Math.round(parseFloat(k[1].replace(',', '.')) * 1000);
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return sign * parseInt(s.replace(/[.,]/g, ''), 10);
  if (/^\d+$/.test(s)) return sign * parseInt(s, 10);
  return NaN;
}

export function newId(): string {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

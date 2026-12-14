// Ngày dùng chuỗi ISO "YYYY-MM-DD", tính bằng số ngày UTC để tránh lệch múi giờ.
export type ISODate = string;

export function toDays(d: ISODate): number {
  const [y, m, dd] = d.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, dd) / 86400000);
}

export function fromDays(n: number): ISODate {
  const dt = new Date(n * 86400000);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export const addDays = (d: ISODate, n: number): ISODate => fromDays(toDays(d) + n);
export const diffDays = (a: ISODate, b: ISODate): number => toDays(a) - toDays(b);

export function dayRange(a: ISODate, b: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let i = toDays(a); i <= toDays(b); i++) out.push(fromDays(i));
  return out;
}

export function todayISO(now: Date = new Date()): ISODate {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** 0 = Chủ nhật … 6 = Thứ 7 */
export const weekday = (d: ISODate): number => new Date(toDays(d) * 86400000).getUTCDay();

export const WEEKDAY_LABEL = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

export function fmtDate(d: ISODate): string {
  const [y, m, dd] = d.split('-');
  return `${dd}/${m}/${y}`;
}
export function fmtDM(d: ISODate): string {
  const [, m, dd] = d.split('-');
  return `${dd}/${m}`;
}

/** Nhận "dd/mm/yyyy" hoặc "yyyy-mm-dd"; trả về null nếu sai. */
export function parseDate(s: string): ISODate | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
    if (!m) return null;
    d = +m[1]; mo = +m[2]; y = +m[3];
  }
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return fromDays(toDays(iso)) === iso ? iso : null;
}

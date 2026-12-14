import { addDays, dayRange, diffDays, type ISODate } from './dates';

/** Khoá kỳ dạng "2026-11" = Kỳ 11/2026 (25/11/2026 → 24/12/2026). */
export type PeriodKey = string;

export const PAY_DAY = 25;

/** Ngày d thuộc kỳ của tháng/năm của (d − 24 ngày). */
export function periodOf(d: ISODate): PeriodKey {
  return addDays(d, -(PAY_DAY - 1)).slice(0, 7);
}

const split = (p: PeriodKey): [number, number] => {
  const [y, m] = p.split('-').map(Number);
  return [y, m];
};
const key = (y: number, m: number): PeriodKey => `${y}-${String(m).padStart(2, '0')}`;

export function addPeriods(p: PeriodKey, n: number): PeriodKey {
  const [y, m] = split(p);
  const idx = y * 12 + (m - 1) + n;
  return key(Math.floor(idx / 12), (idx % 12) + 1);
}
export const nextPeriod = (p: PeriodKey) => addPeriods(p, 1);
export const prevPeriod = (p: PeriodKey) => addPeriods(p, -1);

export function periodStart(p: PeriodKey): ISODate {
  return `${p}-${String(PAY_DAY).padStart(2, '0')}`;
}
export function periodEnd(p: PeriodKey): ISODate {
  return addDays(periodStart(nextPeriod(p)), -1);
}
export function periodLabel(p: PeriodKey): string {
  const [y, m] = split(p);
  return `Kỳ ${String(m).padStart(2, '0')}/${y}`;
}
export function periodShort(p: PeriodKey): string {
  const [y, m] = split(p);
  return `${String(m).padStart(2, '0')}/${String(y).slice(2)}`;
}
export const periodDays = (p: PeriodKey): ISODate[] => dayRange(periodStart(p), periodEnd(p));
export const periodLength = (p: PeriodKey): number => diffDays(periodEnd(p), periodStart(p)) + 1;

export function listPeriods(first: PeriodKey, n = 12): PeriodKey[] {
  return Array.from({ length: n }, (_, i) => addPeriods(first, i));
}
export const comparePeriod = (a: PeriodKey, b: PeriodKey) => (a < b ? -1 : a > b ? 1 : 0);

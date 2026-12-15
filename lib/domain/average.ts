import { FIXED_ORDERS, FLEX_ORDERS, ROLE } from './categories';
import type { ISODate } from './dates';
import type { Model } from './model';
import { addPeriods, periodEnd, periodStart, type PeriodKey } from './period';

/** Số kỳ lấy trung bình. */
export const AVG_N = 4;
/** Làm tròn trung bình đến 10,000 đồng. */
export const AVG_STEP = 10_000;

/** Các danh mục chi áp dụng "Take Average": cố định, linh động, trả nợ. */
export const AVG_ORDERS: readonly number[] = [...FIXED_ORDERS, ...FLEX_ORDERS, ROLE.repay];

/** `AVG_N` kỳ liền trước kỳ `p`, cũ → mới. */
export const priorPeriods = (p: PeriodKey, n = AVG_N): PeriodKey[] => Array.from({ length: n }, (_, i) => addPeriods(p, i - n));

/**
 * Kỳ `q` đã có kết quả chi đầy đủ để tính trung bình: nằm trong dữ liệu (từ kỳ đầu tiên)
 * và đã kết thúc trước hôm nay.
 */
export const isCountedPeriod = (q: PeriodKey, first: PeriodKey, today: ISODate): boolean => q >= first && periodEnd(q) < today;
/** Kỳ `q` đã bắt đầu (kể cả đang chạy) và nằm trong dữ liệu. */
export const hasActual = (q: PeriodKey, first: PeriodKey, today: ISODate): boolean => q >= first && periodStart(q) <= today;

export const roundStep = (n: number, step = AVG_STEP): number => Math.round(n / step) * step;

/** Trung bình chi của danh mục `order` qua các kỳ đã kết thúc trong `prior`; undefined nếu chưa kỳ nào. */
export function averageSpend(m: Model, order: number, prior: PeriodKey[], first: PeriodKey, today: ISODate): number | undefined {
  const ps = prior.filter((q) => isCountedPeriod(q, first, today));
  if (!ps.length) return undefined;
  return ps.reduce((s, q) => s + m.sum(order, periodStart(q), periodEnd(q)), 0) / ps.length;
}

import { CAL_KIND } from './categories';
import { weekday, type ISODate } from './dates';
import type { Model } from './model';
import { periodDays, periodEnd, periodStart, type PeriodKey } from './period';

/** Một ngày trên biểu đồ chi theo ngày. */
export interface DailyPoint {
  date: ISODate; weekday: number; isToday: boolean; isFuture: boolean;
  /** Số chi theo từng danh mục (order → số tiền). */
  by: Record<number, number>;
  total: number;
  /** % luỹ kế so với ngân sách; null = ngày chưa tới hoặc không có ngân sách. */
  cum: number | null;
  /** Nhịp đều: phần ngân sách lẽ ra đã dùng đến hết ngày này. */
  pace?: number;
}

/**
 * Chi theo ngày của một hoặc vài danh mục trong kỳ `p`, tính đến ngày `asOf`.
 * `pace`: 'even' = chia đều theo ngày; 'calendar' = theo số lần đánh dấu ở Lịch (một danh mục theo lịch).
 */
export function dailySeries(
  m: Model, p: PeriodKey, orders: readonly number[], budget: number, asOf: ISODate, pace?: 'even' | 'calendar',
): DailyPoint[] {
  const S = periodStart(p), E = periodEnd(p);
  const days = periodDays(p);
  const n = days.length;
  const by = orders.map((o) => ({ o, byDay: m.sumByDay([o], S, E) }));
  const k = orders.length === 1 ? CAL_KIND[orders[0]] : undefined;
  const marks = pace === 'calendar' && k ? m.marks(k, S, E) : [];
  let cum = 0;
  return days.map((d, i) => {
    const rec: Record<number, number> = {};
    let total = 0;
    for (const c of by) { const v = c.byDay.get(d) ?? 0; rec[c.o] = v; total += v; }
    cum += total;
    const future = d > asOf;
    const pc = pace === 'even' ? Math.min(1, (i + 1) / n)
      : pace === 'calendar' && marks.length > 0 ? marks.filter((x) => x <= d).length / marks.length
        : undefined;
    return {
      date: d, weekday: weekday(d), isToday: d === asOf, isFuture: future, by: rec, total,
      cum: future ? null : budget > 0 ? cum / budget : null, pace: pc,
    };
  });
}

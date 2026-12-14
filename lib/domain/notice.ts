import { buildAdvice } from './advice';
import { addDays, type ISODate } from './dates';
import type { Model } from './model';
import { isCal, type Reminder, type TodayReport } from './today';

/** Một ngày đã đánh dấu ở Lịch cho các khoản chi theo lịch (Hẹn hò, Xe, Bạn bè). */
export interface PlanDay {
  date: ISODate;
  items: { order: number; name: string; color: string; per: number }[];
}

/**
 * Lịch chi sắp tới: từ hôm nay đến hết kỳ, các ngày đã đánh dấu của khoản chia "Theo lịch".
 * `per` = mức được chi mỗi lần tính từ hôm nay (phần còn lại ÷ số lần còn lại), giống cột "Mức mỗi ngày / lần".
 */
export function upcomingPlan(m: Model, d: TodayReport): PlanDay[] {
  const byDate = new Map<ISODate, PlanDay['items']>();
  for (const r of d.rows) {
    if (!isCal(r.kind)) continue;
    for (const date of m.marks(r.kind, d.date, d.end)) {
      const items = byDate.get(date) ?? [];
      items.push({ order: r.order, name: r.name, color: r.color, per: r.G });
      byDate.set(date, items);
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, items]) => ({ date, items: items.sort((a, b) => a.order - b.order) }));
}

/** Sự kiện ghi ở Lịch trong `days` ngày tới (tính cả hôm nay). */
export function upcomingEvents(m: Model, from: ISODate, days = 14): Reminder[] {
  const to = addDays(from, days);
  return m.data.calendar
    .filter((c) => c.event && c.date >= from && c.date <= to)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((c) => ({ date: c.date, event: c.event }));
}

/** Số trên biểu tượng tab Thông báo: số cảnh báo hôm nay + số sự kiện diễn ra hôm nay. */
export function noticeCount(m: Model, d: TodayReport): number {
  return buildAdvice(d).length + m.data.calendar.filter((c) => c.event && c.date === d.date).length;
}

import { adviceKey, buildAdvice, type Advice } from './advice';
import { addDays, type ISODate } from './dates';
import { periodDays } from './period';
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

/**
 * Khoá để ghi nhớ "đã đọc" (riêng từng thiết bị): cảnh báo tính theo ngày (mai là cảnh báo mới),
 * sự kiện và lịch chi tính theo ngày diễn ra.
 */
export const adviceReadKey = (date: ISODate, a: Advice) => `adv|${date}|${adviceKey(a)}`;
export const eventReadKey = (date: ISODate, event: string) => `ev|${date}|${event}`;
export const planReadKey = (date: ISODate) => `plan|${date}`;

/** Các thông báo được đếm trên biểu tượng chuông: cảnh báo hôm nay + sự kiện diễn ra hôm nay. */
export function noticeKeys(m: Model, d: TodayReport): string[] {
  return [
    ...buildAdvice(d).map((a) => adviceReadKey(d.date, a)),
    ...m.data.calendar.filter((c) => c.event && c.date === d.date).map((c) => eventReadKey(c.date, c.event)),
  ];
}

/** Tổng số thông báo hôm nay (cả đã đọc lẫn chưa đọc). */
export function noticeCount(m: Model, d: TodayReport): number {
  return noticeKeys(m, d).length;
}

/** Một ngày trên Time-Line: các khoản chi đã đánh dấu ở Lịch + nhắc việc. `per` chỉ có từ hôm nay trở đi. */
export interface TimelineDay {
  date: ISODate; isToday: boolean; isPast: boolean;
  spend: { order: number; name: string; color: string; per?: number }[];
  event: string;
}

/** Cả kỳ của `d`: mỗi ngày kèm khoản chi theo lịch và nhắc việc (để vẽ Time-Line ở tab Hôm nay). */
export function periodTimeline(m: Model, d: TodayReport): TimelineDay[] {
  const cal = d.rows.filter((r) => isCal(r.kind));
  return periodDays(d.period).map((date): TimelineDay => {
    const c = m.cal(date);
    const past = date < d.date;
    const spend = cal
      .filter((r) => isCal(r.kind) && c?.[r.kind])
      .map((r) => ({ order: r.order, name: r.name, color: r.color, per: past ? undefined : r.G }))
      .sort((a, b) => a.order - b.order);
    return { date, isToday: date === d.date, isPast: past, spend, event: c?.event ?? '' };
  });
}

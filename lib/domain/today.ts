import { addDays, diffDays, type ISODate } from './dates';
import { CAL_KIND, FIXED_ORDERS, FLEX_ORDERS, ROLE, TODAY_ORDERS, type CalKind, type ScheduleKind } from './categories';
import type { Model } from './model';
import { nextPeriod as periodNext, periodEnd, periodOf, periodStart, type PeriodKey } from './period';
import { planOf } from './plan';

export type TodayStatus =
  | 'Không có ngân sách' | 'Hết quỹ, tạm dừng' | 'Ngoài kế hoạch' | 'Vượt mức hôm nay'
  | 'Chưa lên lịch' | 'Hôm nay không có lịch' | 'Chưa chi' | 'Trong mức' | 'Vượt quỹ';

export interface TodayRow {
  order: number; name: string; color: string; kind: ScheduleKind; how: string;
  C: number; Dt: number; Er: number; F: number; G: number; H: number; I: number; J: number;
  next: ISODate | 'Hằng ngày' | 'Chưa lên lịch' | 'Bất cứ lúc nào';
  status: TodayStatus;
}
export interface ScheduleStat { order: number; name: string; total: number; passed: number; left: number; perTime: number; current: number }
export interface Reminder { date: ISODate; event: string }

export interface TodayReport {
  date: ISODate; period: PeriodKey; start: ISODate; end: ISODate; R: number;
  rows: TodayRow[];
  total: { C: number; Dt: number; Er: number; H: number; I: number; J: number };
  /** Số ở thẻ chính: chỉ các khoản chia hằng ngày / theo lịch (khoản "bất cứ lúc nào" xem riêng). */
  allowed: number; spent: number; left: number;
  planSaving: number; overPlan: number; projectedSaving: number; specialFund: number;
  schedule: ScheduleStat[];
  reminders: Reminder[];
}

const HOW: Record<ScheduleKind, string> = { daily: 'Mỗi ngày', anytime: 'Khi còn quỹ', hen_ho: 'Theo lịch', xe: 'Theo lịch', ban_be: 'Theo lịch' };
export const isCal = (k: ScheduleKind): k is CalKind => k === 'hen_ho' || k === 'xe' || k === 'ban_be';

/** `anytime`: khoản chi bất cứ lúc nào miễn còn quỹ → chỉ báo khi hết/vượt quỹ, không có "mức hôm nay". */
export function statusOf(r: Pick<TodayRow, 'C' | 'Er' | 'J' | 'H' | 'F' | 'I'>, anytime = false): TodayStatus {
  if (r.C === 0) return 'Không có ngân sách';
  if (r.Er <= 0) return 'Hết quỹ, tạm dừng';
  if (anytime) return r.J < 0 ? 'Vượt quỹ' : r.I === 0 ? 'Chưa chi' : 'Trong mức';
  if (r.J < 0) return r.H === 0 ? 'Ngoài kế hoạch' : 'Vượt mức hôm nay';
  if (r.F === 0) return 'Chưa lên lịch';
  if (r.H === 0) return 'Hôm nay không có lịch';
  if (r.I === 0) return 'Chưa chi';
  return 'Trong mức';
}

export function buildToday(m: Model, D: ISODate = m.today): TodayReport {
  const p = periodOf(D), S = periodStart(p), E = periodEnd(p);
  const R = Math.max(0, diffDays(E, D) + 1);
  const dayBefore = addDays(D, -1);

  const base = TODAY_ORDERS.map((o) => {
    const mode = m.spend(o);
    const kind: ScheduleKind = mode === 'calendar' ? CAL_KIND[o] ?? 'daily' : mode;
    const C = m.budget(p, o);
    const Dt = D > S ? m.sum(o, S, dayBefore) : 0;
    const Er = C - Dt;
    const marks = isCal(kind) ? m.marks(kind, D, E) : [];
    // Hằng ngày: chia cho số ngày còn lại; theo lịch: số lần còn lại; bất cứ lúc nào: cả phần còn lại dùng được ngay
    const F = kind === 'daily' ? R : kind === 'anytime' ? 1 : marks.length;
    return { o, kind, C, Dt, Er, F, marks };
  });
  const rows: TodayRow[] = base.map((r) => {
    // Mỗi hạng mục chỉ chia phần còn lại của chính nó (người dùng bỏ bước trừ phần vượt của mục khác, 15/12/2026)
    const G = r.F === 0 ? 0 : Math.max(0, r.Er) / r.F;
    const H = isCal(r.kind) ? (m.cal(D)?.[r.kind] ? G : 0) : G;
    const I = m.sum(r.o, D, D);
    const J = H - I;
    const part = { C: r.C, Er: r.Er, J, H, F: r.F, I };
    const next: TodayRow['next'] = r.kind === 'daily' ? 'Hằng ngày' : r.kind === 'anytime' ? 'Bất cứ lúc nào' : r.marks[0] ?? 'Chưa lên lịch';
    return {
      order: r.o, name: m.name(r.o), color: m.color(r.o), kind: r.kind, how: HOW[r.kind],
      C: r.C, Dt: r.Dt, Er: r.Er, F: r.F, G, H, I, J, next, status: statusOf(part, r.kind === 'anytime'),
    };
  });

  const total = rows.reduce(
    (t, r) => ({ C: t.C + r.C, Dt: t.Dt + r.Dt, Er: t.Er + r.Er, H: t.H + r.H, I: t.I + r.I, J: t.J + r.J }),
    { C: 0, Dt: 0, Er: 0, H: 0, I: 0, J: 0 },
  );

  const day = rows.filter((r) => r.kind !== 'anytime').reduce((t, r) => ({ H: t.H + r.H, I: t.I + r.I }), { H: 0, I: 0 });

  // QuỹDĐB còn = Σ ngân sách DĐB từ kỳ đầu đến kỳ này − Σ chi DĐB đến hết ngày D
  let fundBudget = 0;
  for (let q = m.firstPeriod; q <= p; q = periodNext(q)) fundBudget += m.budget(q, ROLE.special);
  const specialFund = fundBudget - m.sum(ROLE.special, '0000-01-01', D);

  const planSaving = planOf(m, p).saving;
  const overPlan =
    Math.max(0, m.sum(FIXED_ORDERS, S, D) - m.budgetSum(p, FIXED_ORDERS)) +
    Math.max(0, total.Dt + total.I - total.C) +
    // Vay rồi trả ngay trong kỳ không phải là trả vượt kế hoạch
    Math.max(0, m.sum(ROLE.repay, S, D) - m.loanReturned(S, D) - m.budget(p, ROLE.repay)) +
    Math.max(0, -specialFund);

  const schedule: ScheduleStat[] = rows
    .filter((r) => isCal(r.kind))
    .map((r) => {
      const all = m.marks(r.kind as CalKind, S, E).length;
      return { order: r.order, name: r.name, total: all, passed: all - r.F, left: r.F, perTime: all === 0 ? 0 : r.C / all, current: r.G };
    });

  const reminders: Reminder[] = m.data.calendar
    .filter((c) => c.event && c.date >= D && c.date <= addDays(D, 14))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(0, 5)
    .map((c) => ({ date: c.date, event: c.event }));

  return {
    date: D, period: p, start: S, end: E, R, rows, total,
    allowed: day.H, spent: day.I, left: day.H - day.I,
    planSaving, overPlan, projectedSaving: planSaving - overPlan, specialFund, schedule, reminders,
  };
}

export type DetailGroup = 'fixed' | 'flex' | 'repay';
export interface DetailRow { order: number; name: string; color: string; group: DetailGroup; how: string; C: number; Dt: number }

/**
 * Bảng "Chi tiết từng danh mục" (máy tính): mọi danh mục chi theo nhóm Cố định / Linh động / Trả nợ.
 * C = ngân sách kỳ (Dịp đặc biệt: quỹ cộng dồn còn đầu kỳ), Dt = đã chi trong kỳ trước ngày xem.
 */
export function todayDetail(m: Model, d: TodayReport): DetailRow[] {
  const dayBefore = addDays(d.date, -1);
  const spent = (o: number) => (d.date > d.start ? m.sum(o, d.start, dayBefore) : 0);
  const row = (o: number, group: DetailGroup, how: string): DetailRow => ({ order: o, name: m.name(o), color: m.color(o), group, how, C: m.effBudget(d.period, o), Dt: spent(o) });
  const todayRow = (o: number) => d.rows.find((r) => r.order === o);
  return [
    ...FIXED_ORDERS.map((o) => row(o, 'fixed', 'Cố định')),
    ...FLEX_ORDERS.map((o) => row(o, 'flex', o === ROLE.special ? 'Quỹ cộng dồn' : HOW_OF(todayRow(o)?.kind))),
    row(ROLE.repay, 'repay', 'Trả nợ'),
  ];
}
const HOW_OF = (k: ScheduleKind | undefined): string => (k ? HOW[k] : 'Khi còn quỹ');

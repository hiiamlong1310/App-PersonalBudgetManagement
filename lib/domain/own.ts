import { FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from './categories';
import { addDays, diffDays, type ISODate } from './dates';
import type { Model } from './model';
import { periodDays, periodEnd, periodLength, periodStart, type PeriodKey } from './period';

/** Một ngày trên đường số dư. `own` = số thật đã qua, `ahead` = dự báo (ngày hôm nay có cả hai để hai nét nối liền). */
export interface OwnDay { date: ISODate; own: number | null; ahead: number | null }

export interface OwnReport {
  state: 'past' | 'current' | 'future';
  days: OwnDay[];
  /** Số dư sổ đến hôm nay (kỳ đã qua: đến cuối kỳ) = tiền của mình + tiền đang giữ hộ. */
  book: number; held: number; own: number;
  /** Ngày lương kế tiếp và số ngày còn phải sống bằng số tiền này (tính cả hôm nay). */
  payday: ISODate; daysLeft: number;
  /** Lương kế hoạch của kỳ này khi chưa ghi khoản lương nào. */
  salaryDue: number;
  /** Các khoản đã ghi sẵn cho những ngày sau hôm nay (vào trừ ra). */
  booked: number;
  /** Phần cố định / trả nợ theo kế hoạch còn chưa trả (khoản đã ghi sẵn coi như đã trả). */
  fixedLeft: number; repayLeft: number;
  /** Phần tiết kiệm người dùng đã nhập trong kế hoạch mà chưa gửi (chưa nhập kế hoạch = 0). */
  saveLeft: number;
  /** Tiền tiêu được tới ngày lương và chia đều mỗi ngày (không âm). */
  free: number; perDay: number;
  /** Mức chi linh động mỗi ngày dùng để dự báo. `byPlan`: đầu kỳ chưa đủ dữ liệu nên lấy theo ngân sách. */
  pace: number; byPlan: boolean;
  low: { date: ISODate; amount: number; ahead: boolean };
  /** Số dư dự báo cuối kỳ. */
  end: number;
  /** Ngày đầu tiên dự báo tiền xuống dưới 0 (null = đủ tới ngày lương, hoặc đã âm sẵn). */
  runOut: ISODate | null;
}

/** Từ ngày thứ mấy của kỳ thì tin vào mức chi thực tế; trước đó một khoản lớn làm mức trung bình lệch hẳn. */
export const PACE_DAYS = 7;

/**
 * Tiền của chính mình (số dư sổ trừ tiền đang giữ hộ) theo từng ngày của kỳ `p`, kèm dự báo tới cuối kỳ.
 * Dự báo: ngày mai trả hết phần cố định, nợ và gửi nốt tiết kiệm theo kế hoạch, rồi mỗi ngày chi linh động đều như từ đầu kỳ tới nay.
 * Khoản đã ghi sẵn cho ngày sau thì tính đúng ngày của nó; ngày ghi sẵn khoản linh động lớn hơn mức đều thì lấy khoản đó.
 */
export function buildOwn(m: Model, p: PeriodKey): OwnReport {
  const S = periodStart(p), E = periodEnd(p);
  const state = m.today > E ? 'past' : m.today < S ? 'future' : 'current';
  const upTo = state === 'past' ? E : m.today;
  const into = m.sumByDay([...INCOME_ORDERS, ROLE.loanIn, ROLE.withdraw], S, E);
  const flexOut = m.sumByDay(FLEX_ORDERS, S, E);
  const restOut = m.sumByDay([...FIXED_ORDERS, ROLE.repay, ROLE.deposit], S, E);
  const net = (d: ISODate) => (into.get(d) ?? 0) - (flexOut.get(d) ?? 0) - (restOut.get(d) ?? 0);

  const days: OwnDay[] = [];
  let own = m.carry(p) - m.held(addDays(S, -1));
  let low: OwnReport['low'] = { date: S, amount: Infinity, ahead: false };
  const see = (date: ISODate, amount: number, ahead: boolean) => { if (amount < low.amount) low = { date, amount, ahead }; };
  const all = periodDays(p);
  for (const d of all) {
    if (d > upTo) break;
    own += net(d);
    days.push({ date: d, own, ahead: null });
    see(d, own, false);
  }

  const used = m.flows(p, upTo);
  let booked = 0;
  for (const d of all) if (state === 'current' && d > upTo) booked += net(d);
  const left = (budget: number, spent: number) => Math.max(0, budget - spent);
  const live = state === 'current';
  const salaryDue = live && m.sum(ROLE.salary, S, E) === 0 ? m.budget(p, ROLE.salary) : 0;
  const fixedLeft = live ? FIXED_ORDERS.reduce((s, o) => s + left(m.budget(p, o), m.sum(o, S, E)), 0) : 0;
  const repayLeft = live ? left(m.budget(p, ROLE.repay), m.sum(ROLE.repay, S, E) - m.loanReturned(S, E)) : 0;
  const saveLeft = live ? left(m.budget(p, ROLE.deposit), m.sum(ROLE.deposit, S, E)) : 0;
  const daysLeft = live ? diffDays(E, m.today) + 1 : 0;
  const free = own + booked + salaryDue - fixedLeft - repayLeft - saveLeft;
  const elapsed = live ? diffDays(m.today, S) + 1 : 0;
  const byPlan = elapsed < PACE_DAYS;
  const pace = !live ? 0 : byPlan ? m.budgetSum(p, FLEX_ORDERS) / periodLength(p) : used.flex / elapsed;

  let end = own, runOut: ISODate | null = null;
  if (live) {
    days[days.length - 1].ahead = own;
    let v = own;
    for (const d of all) {
      if (d <= m.today) continue;
      if (d === addDays(m.today, 1)) v += salaryDue - fixedLeft - repayLeft - saveLeft;
      v += (into.get(d) ?? 0) - (restOut.get(d) ?? 0) - Math.max(pace, flexOut.get(d) ?? 0);
      days.push({ date: d, own: null, ahead: v });
      see(d, v, true);
      if (v < 0 && own >= 0 && !runOut) runOut = d;
    }
    end = v;
  }
  if (!days.length) low = { date: S, amount: own, ahead: false };
  const held = m.held(upTo);
  return {
    state, days, book: own + held, held, own, payday: addDays(E, 1), daysLeft, salaryDue, booked, fixedLeft, repayLeft, saveLeft,
    free, perDay: daysLeft ? Math.max(0, Math.floor(free / daysLeft)) : 0, pace, byPlan, low, end, runOut,
  };
}

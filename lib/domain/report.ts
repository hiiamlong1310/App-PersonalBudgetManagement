import { diffDays, weekday, type ISODate } from './dates';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, ROLE, SPEND_ORDERS } from './categories';
import type { Model } from './model';
import { periodDays, periodEnd, periodLabel, periodLength, periodStart, type PeriodKey } from './period';
import { planOf } from './plan';

export interface CashCol {
  open: number; income: number; loan: number; withdraw: number;
  fixed: number; flex: number; repay: number; deposit: number; holdIn: number; holdOut: number; close: number;
  /** Thu − chi − trả nợ. Không tính tiền giữ hộ và khoản vay rồi trả ngay trong kỳ (`loanBack`). */
  result: number;
  loanBack: number;
}
export interface Kpi { key: string; title: string; main: number; sub: string; subAmount?: number }
export type FlowKey = 'open' | 'income' | 'loan' | 'withdraw' | 'fixed' | 'flex' | 'repay' | 'deposit' | 'holdIn' | 'holdOut' | 'close';
export interface WaterfallStep { key: FlowKey; name: string; label: string; value: number; base: number; bar: number; color: string }
export type RankStatus = 'Không phát sinh' | 'Vượt ngân sách' | 'Vừa đủ' | 'Sắp hết' | 'Ổn';
export interface RankRow {
  order: number; name: string; color: string;
  spent: number; budget: number; remaining: number; pct: number | null; share: number; status: RankStatus;
}
export interface TotalRow { name: string; spent: number; budget: number; remaining: number; pct: number | null; share: number | null }
export interface Fund {
  key: string; name: string; color: string; spent: number; budget: number;
  used: number; remaining: number; over: number; title: string;
}
export interface DayRow {
  date: ISODate; index: number; weekday: number; isToday: boolean; isFuture: boolean;
  flex: Record<number, number>; fixed: Record<number, number>;
  flexTotal: number; fixedTotal: number;
  flexCumPct: number | null; fixedCumPct: number | null; pace: number;
}
export interface EventRow { date: ISODate; event: string; status: string; daysLeft: number; soon: boolean }

export interface PeriodReport {
  period: PeriodKey; label: string; start: ISODate; end: ISODate; days: number;
  state: 'past' | 'current' | 'future';
  actual: CashCol; plan: CashCol;
  netSaving: number;
  kpis: Kpi[];
  waterfall: WaterfallStep[];
  ranking: RankRow[];
  totalSpend: TotalRow; repayRow: TotalRow; totalAll: TotalRow;
  funds: Fund[];
  daily: DayRow[];
  flexBudget: number; fixedBudget: number;
  events: EventRow[];
  closing: number | undefined;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const pct = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export function rankStatus(spent: number, budget: number): RankStatus {
  if (spent === 0 && budget === 0) return 'Không phát sinh';
  if (spent > budget) return 'Vượt ngân sách';
  if (spent === budget) return 'Vừa đủ';
  if (budget > 0 && spent / budget >= 0.8) return 'Sắp hết';
  return 'Ổn';
}

export function buildReport(m: Model, p: PeriodKey): PeriodReport {
  const S = periodStart(p), E = periodEnd(p);
  const state = m.today > E ? 'past' : m.today < S ? 'future' : 'current';
  const f = m.flows(p);
  const open = m.carry(p);
  const closeBook = open + f.income + f.loan + f.withdraw + f.holdIn - f.fixed - f.flex - f.repay - f.deposit - f.holdOut;
  const loanBack = m.loanReturned(S, E);
  const actual: CashCol = {
    open, income: f.income, loan: f.loan, withdraw: f.withdraw, fixed: f.fixed, flex: f.flex, repay: f.repay,
    deposit: f.deposit, holdIn: f.holdIn, holdOut: f.holdOut, close: closeBook,
    result: f.income - f.fixed - f.flex - (f.repay - loanBack), loanBack,
  };
  const pl = planOf(m, p);
  // Đang giữ hộ mà kế hoạch bị hụt: không hiện số gửi tiết kiệm âm
  const planDeposit = m.budgetTyped(p, ROLE.deposit) ?? (pl.held ? pl.deposit : pl.saving);
  const plan: CashCol = {
    open: pl.carry, income: pl.income, loan: 0, withdraw: 0, fixed: pl.fixed, flex: pl.flex, repay: pl.repay,
    deposit: planDeposit, holdIn: 0, holdOut: 0, loanBack: 0, close: pl.carry + pl.income - pl.fixed - pl.flex - pl.repay - planDeposit,
    result: pl.income - pl.fixed - pl.flex - pl.repay,
  };
  const closing = m.closing(p);

  const kpis: Kpi[] = [
    { key: 'income', title: 'Thu nhập', main: actual.income, sub: 'KH', subAmount: plan.income },
    { key: 'spend', title: 'Chi tiêu (CĐ + LĐ)', main: actual.fixed + actual.flex, sub: 'KH', subAmount: plan.fixed + plan.flex },
    { key: 'repay', title: 'Trả nợ', main: actual.repay, sub: 'KH', subAmount: plan.repay },
    { key: 'saving', title: 'Tiết kiệm ròng', main: actual.deposit - actual.withdraw, sub: 'KH', subAmount: planDeposit },
    { key: 'close', title: 'Số dư cuối kỳ', main: closeBook, sub: closing !== undefined ? 'Thực tế' : 'Chưa chốt', subAmount: closing },
  ];

  // Thác nước 9 bước (thêm 1–2 bước khi kỳ này có tiền giữ hộ)
  const steps: { key: FlowKey; name: string; value: number; color: string; total?: boolean }[] = [
    { key: 'open', name: 'Đầu kỳ', value: open, color: COLORS.balance, total: true },
    { key: 'income', name: '+ Thu nhập', value: f.income, color: COLORS.income },
    { key: 'loan', name: '+ Vay', value: f.loan, color: COLORS.loan },
    { key: 'withdraw', name: '+ Rút tiết kiệm', value: f.withdraw, color: COLORS.saving },
    ...(f.holdIn ? [{ key: 'holdIn' as const, name: '+ Nhận giữ hộ', value: f.holdIn, color: COLORS.hold }] : []),
    { key: 'fixed', name: '− Chi cố định', value: -f.fixed, color: COLORS.fixed },
    { key: 'flex', name: '− Chi linh động', value: -f.flex, color: COLORS.flex },
    { key: 'repay', name: '− Trả nợ', value: -f.repay, color: COLORS.debt },
    { key: 'deposit', name: '− Gửi tiết kiệm', value: -f.deposit, color: COLORS.saving },
    ...(f.holdOut ? [{ key: 'holdOut' as const, name: '− Trả giữ hộ', value: -f.holdOut, color: COLORS.hold }] : []),
    { key: 'close', name: 'Cuối kỳ', value: closeBook, color: COLORS.balance, total: true },
  ];
  let run = 0;
  const waterfall: WaterfallStep[] = steps.map((s) => {
    const before = s.total ? 0 : run;
    const after = s.total ? s.value : run + s.value;
    if (!s.total) run = after; else if (s.name === 'Đầu kỳ') run = s.value;
    const bar = Math.abs(after - before);
    return {
      key: s.key, name: s.name, value: s.value, base: Math.max(0, Math.min(before, after)), bar, color: s.color,
      label: `${s.name} · ${(Math.abs(s.value) / 1e6).toFixed(1)}tr`,
    };
  });

  // Xếp hạng danh mục chi
  const spentOf = (o: number) => m.sum(o, S, E);
  const rows = SPEND_ORDERS.map((o, i) => ({ o, i, spent: spentOf(o), budget: m.effBudget(p, o) }));
  const totalSpent = sum(rows.map((r) => r.spent));
  const totalBudget = sum(rows.map((r) => r.budget));
  const ranking: RankRow[] = [...rows]
    .sort((a, b) => b.spent - a.spent || a.i - b.i)
    .map((r) => ({
      order: r.o, name: m.name(r.o), color: m.color(r.o), spent: r.spent, budget: r.budget,
      remaining: r.budget - r.spent, pct: pct(r.spent, r.budget),
      share: totalSpent ? r.spent / totalSpent : 0, status: rankStatus(r.spent, r.budget),
    }));
  const repayBudget = m.budget(p, ROLE.repay);
  const totalSpend: TotalRow = {
    name: 'Tổng chi tiêu', spent: totalSpent, budget: totalBudget, remaining: totalBudget - totalSpent,
    pct: pct(totalSpent, totalBudget), share: totalSpent ? 1 : 0,
  };
  const repayRow: TotalRow = {
    name: 'Trả nợ', spent: f.repay, budget: repayBudget, remaining: repayBudget - f.repay,
    pct: pct(f.repay, repayBudget), share: null,
  };
  const allSpent = totalSpent + f.repay, allBudget = totalBudget + repayBudget;
  const totalAll: TotalRow = {
    name: 'Tổng chi & trả nợ', spent: allSpent, budget: allBudget, remaining: allBudget - allSpent,
    pct: pct(allSpent, allBudget), share: null,
  };

  // 11 vòng quỹ
  const fixedSpent = sum(FIXED_ORDERS.map(spentOf)), flexSpent = sum(FLEX_ORDERS.map(spentOf));
  const fixedBudget = sum(FIXED_ORDERS.map((o) => m.effBudget(p, o)));
  const flexBudget = sum(FLEX_ORDERS.map((o) => m.effBudget(p, o)));
  const mkFund = (key: string, name: string, color: string, spent: number, budget: number): Fund => {
    const used = Math.min(spent, Math.max(0, budget));
    const remaining = Math.max(0, budget - spent);
    const over = budget > 0 ? Math.max(0, spent - budget) : spent;
    const title = budget > 0
      ? `${name}: ${Math.round((spent / budget) * 100)}% đã dùng`
      : spent > 0 ? `${name}: chi ngoài ngân sách` : `${name}: chưa có ngân sách`;
    return { key, name, color, spent, budget, used, remaining, over, title };
  };
  const funds: Fund[] = [
    mkFund('all', 'Tổng chi & trả nợ', COLORS.balance, allSpent, allBudget),
    mkFund('fixed', 'Cố định', COLORS.fixed, fixedSpent, fixedBudget),
    mkFund('flex', 'Linh động', COLORS.flex, flexSpent, flexBudget),
    mkFund('repay', 'Trả nợ', COLORS.debt, f.repay, repayBudget),
    ...FLEX_ORDERS.map((o) => mkFund(`c${o}`, m.name(o), m.color(o), spentOf(o), m.effBudget(p, o))),
  ];

  // Theo ngày
  const n = periodLength(p);
  const days = periodDays(p);
  let cumFlex = 0, cumFixed = 0;
  const catDay = (orders: readonly number[]) => orders.map((o) => ({ o, byDay: m.sumByDay([o], S, E) }));
  const flexDay = catDay(FLEX_ORDERS), fixedDay = catDay(FIXED_ORDERS);
  const daily: DayRow[] = days.map((d, i) => {
    const flex: Record<number, number> = {}, fixed: Record<number, number> = {};
    let ft = 0, xt = 0;
    for (const c of flexDay) { const v = c.byDay.get(d) ?? 0; flex[c.o] = v; ft += v; }
    for (const c of fixedDay) { const v = c.byDay.get(d) ?? 0; fixed[c.o] = v; xt += v; }
    cumFlex += ft; cumFixed += xt;
    const future = d > m.today;
    return {
      date: d, index: i + 1, weekday: weekday(d), isToday: d === m.today, isFuture: future,
      flex, fixed, flexTotal: ft, fixedTotal: xt,
      flexCumPct: future ? null : flexBudget > 0 ? cumFlex / flexBudget : null,
      fixedCumPct: future ? null : fixedBudget > 0 ? cumFixed / fixedBudget : null,
      pace: Math.min(1, (i + 1) / n),
    };
  });

  // Sự kiện
  const events: EventRow[] = m.data.calendar
    .filter((c) => c.event && c.date >= S && c.date <= E)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((c) => {
      const left = diffDays(c.date, m.today);
      return {
        date: c.date, event: c.event, daysLeft: left,
        status: left < 0 ? 'Đã qua' : left === 0 ? 'Hôm nay' : `Còn ${left} ngày`,
        soon: left >= 0 && left <= 3,
      };
    });

  return {
    period: p, label: periodLabel(p), start: S, end: E, days: n, state, actual, plan,
    netSaving: actual.deposit - actual.withdraw, kpis, waterfall, ranking, totalSpend, repayRow, totalAll,
    funds, daily, flexBudget, fixedBudget, events, closing,
  };
}


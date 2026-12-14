import { FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from './categories';
import type { Model } from './model';
import { listPeriods, periodEnd, periodStart, type PeriodKey } from './period';
import { planOf } from './plan';

export interface YearCol {
  period: PeriodKey;
  started: boolean;
  byOrder: Record<number, number>;
  income: number; fixed: number; flex: number; repay: number; outTotal: number;
  planOut: number; diff: number;
  result: number; netSaving: number; planSaving: number; cumActual: number; cumPlan: number;
  open: number; bookEnd: number; actualClose: number | undefined; carryOut: number; unbooked: number | undefined;
}
export interface YearSummary {
  columns: YearCol[];
  total: Omit<YearCol, 'period' | 'started' | 'open' | 'bookEnd' | 'actualClose' | 'carryOut' | 'unbooked' | 'cumActual' | 'cumPlan'>;
}

export function buildYearSummary(m: Model, start: PeriodKey = m.firstPeriod, n = 12): YearSummary {
  const periods = listPeriods(start, n);
  let cumA = 0, cumP = 0, carryFrom2 = 0;
  const all = m.data.categories.map((c) => c.order);
  const columns: YearCol[] = periods.map((p, i) => {
    const S = periodStart(p), E = periodEnd(p);
    const started = S <= m.today;
    const pl = planOf(m, p);
    if (i > 0) carryFrom2 += pl.carry;
    cumP += pl.saving; 
    const empty: YearCol = {
      period: p, started: false, byOrder: {}, income: 0, fixed: 0, flex: 0, repay: 0, outTotal: 0,
      planOut: pl.outTotal, diff: 0, result: 0, netSaving: 0, planSaving: pl.saving, cumActual: 0, cumPlan: cumP - carryFrom2,
      open: 0, bookEnd: 0, actualClose: undefined, carryOut: 0, unbooked: undefined,
    };
    if (!started) return empty;
    const byOrder: Record<number, number> = {};
    for (const o of all) byOrder[o] = m.sum(o, S, E);
    const f = m.flows(p);
    const outTotal = f.fixed + f.flex + f.repay;
    const net = f.deposit - f.withdraw;
    cumA += net;
    const bookEnd = m.bookEnd(p);
    const actualClose = m.closing(p);
    return {
      ...empty, started: true, byOrder, income: f.income, fixed: f.fixed, flex: f.flex, repay: f.repay, outTotal,
      diff: pl.outTotal - outTotal, result: f.income - f.fixed - f.flex - f.repay, netSaving: net, cumActual: cumA,
      open: m.carry(p), bookEnd, actualClose, carryOut: m.carryOut(p),
      unbooked: actualClose === undefined ? undefined : actualClose - bookEnd,
    };
  });
  const sum = (f: (c: YearCol) => number) => columns.reduce((s, c) => s + f(c), 0);
  const byOrder: Record<number, number> = {};
  for (const o of all) byOrder[o] = sum((c) => c.byOrder[o] ?? 0);
  return {
    columns,
    total: {
      byOrder, income: sum((c) => c.income), fixed: sum((c) => c.fixed), flex: sum((c) => c.flex), repay: sum((c) => c.repay),
      outTotal: sum((c) => c.outTotal), planOut: sum((c) => c.planOut), diff: sum((c) => c.diff),
      result: sum((c) => c.result), netSaving: sum((c) => c.netSaving), planSaving: sum((c) => c.planSaving),
    },
  };
}

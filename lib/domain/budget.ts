import { FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from './categories';
import type { Model } from './model';
import { listPeriods, type PeriodKey } from './period';
import { planOf, type Plan } from './plan';

export interface BudgetColumn extends Plan {
  period: PeriodKey;
  cumSaving: number;      // Tiết kiệm KH cộng dồn
  pathGoal: number;       // Lộ trình mục tiêu năm (cộng dồn)
  closing: number | undefined;
}
export interface BudgetSheet {
  periods: PeriodKey[];
  columns: BudgetColumn[];
  total: {
    income: number; carry: number; source: number; fixed: number; flex: number; repay: number; outTotal: number;
    saving: number; goal: number; gap: number; savingRate: number; repayRate: number; byOrder: Record<number, number>;
  };
  yearly: {
    goal: number; plan12: number; missing: number; avgNeeded: number; last12: number; extraNeeded: number;
  };
}

/** Lưới ngân sách 12 kỳ + cột Tổng + khối mục tiêu năm. */
export function buildBudget(m: Model, start: PeriodKey = m.firstPeriod, n = 12): BudgetSheet {
  const periods = listPeriods(start, n);
  const goalYear = m.data.settings.yearly_goal;
  const plans = periods.map((p) => planOf(m, p));
  let cumSave = 0, cumCarry = 0;
  const columns: BudgetColumn[] = periods.map((p, i) => {
    cumSave += plans[i].saving;
    if (i > 0) cumCarry += plans[i].carry - plans[i].held;
    return {
      ...plans[i], period: p,
      cumSaving: cumSave - cumCarry,
      pathGoal: (goalYear / 12) * (i + 1),
      closing: m.closing(p),
    };
  });
  const sum = (f: (c: BudgetColumn) => number) => columns.reduce((s, c) => s + f(c), 0);
  const carryFrom2 = columns.slice(1).reduce((s, c) => s + c.carry, 0);
  const heldFrom2 = columns.slice(1).reduce((s, c) => s + c.held, 0);
  const income = sum((c) => c.income);
  const source = sum((c) => c.source) - carryFrom2;
  const outTotal = sum((c) => c.outTotal);
  const saving = sum((c) => c.saving) - carryFrom2 + heldFrom2;
  const goal = sum((c) => c.goal);
  const byOrder: Record<number, number> = {};
  for (const o of [...INCOME_ORDERS, ...FIXED_ORDERS, ...FLEX_ORDERS, ROLE.repay]) {
    byOrder[o] = periods.reduce((s, p) => s + m.budget(p, o), 0);
  }
  const last12 = (columns[columns.length - 1]?.saving ?? 0) * 12;
  const missing = Math.max(0, goalYear - saving);
  return {
    periods, columns,
    total: {
      income, carry: columns[0]?.carry ?? 0, source, fixed: sum((c) => c.fixed), flex: sum((c) => c.flex),
      repay: sum((c) => c.repay), outTotal, saving, goal, gap: saving - goal,
      savingRate: source ? saving / source : 0, repayRate: income ? sum((c) => c.repay) / income : 0, byOrder,
    },
    yearly: {
      goal: goalYear, plan12: saving, missing, avgNeeded: missing / 12, last12, extraNeeded: Math.max(0, goalYear - last12),
    },
  };
}

import { FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from './categories';
import type { Model } from './model';
import type { PeriodKey } from './period';

export interface Plan {
  carry: number; income: number; source: number;
  fixed: number; flex: number; repay: number; spend: number; outTotal: number;
  saving: number; goal: number; gap: number;
  savingRate: number; repayRate: number;
}

/** Các dòng tính của một kỳ trong bảng ngân sách. */
export function planOf(m: Model, p: PeriodKey): Plan {
  const carry = m.carry(p);
  const income = m.budgetSum(p, INCOME_ORDERS);
  const source = carry + income;
  const fixed = m.budgetSum(p, FIXED_ORDERS);
  const flex = m.budgetSum(p, FLEX_ORDERS);
  const repay = m.budget(p, ROLE.repay);
  const outTotal = fixed + flex + repay;
  const saving = source - outTotal;
  const goal = m.goal(p);
  return {
    carry, income, source, fixed, flex, repay, spend: fixed + flex, outTotal, saving, goal,
    gap: saving - goal,
    savingRate: source ? saving / source : 0,
    repayRate: income ? repay / income : 0,
  };
}

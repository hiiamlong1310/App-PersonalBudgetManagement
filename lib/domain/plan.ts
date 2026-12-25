import { FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from './categories';
import type { Model } from './model';
import type { PeriodKey } from './period';

export interface Plan {
  carry: number; income: number; source: number;
  fixed: number; flex: number; repay: number; spend: number; outTotal: number;
  /** Có thể tiết kiệm = nguồn tiền − chi − trả nợ (quy tắc Ver5). */
  saving: number; goal: number; gap: number;
  /** Gửi tiết kiệm: số người dùng nhập; chưa nhập thì cả phần có thể tiết kiệm (như Ver5). `rest` = còn lại cuối kỳ. */
  deposit: number; rest: number;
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
  const typed = m.budgetTyped(p, ROLE.deposit);
  const deposit = typed ?? Math.max(0, saving);
  return {
    carry, income, source, fixed, flex, repay, spend: fixed + flex, outTotal, saving, goal,
    gap: saving - goal, deposit, rest: saving - deposit,
    savingRate: source ? (typed ?? saving) / source : 0,
    repayRate: income ? repay / income : 0,
  };
}

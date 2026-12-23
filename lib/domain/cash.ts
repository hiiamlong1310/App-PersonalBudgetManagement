import { INCOME_ORDERS, ROLE } from './categories';
import type { Model } from './model';
import { periodEnd, periodOf, periodStart } from './period';

export interface CashReconcile {
  accounts: { account: string; amount: number }[];
  actualTotal: number;
  open: number; inflow: number; outflow: number; net: number; book: number; diff: number;
}

export function reconcileCash(m: Model, today = m.today): CashReconcile {
  const p = periodOf(today);
  const S = periodStart(p);
  const to = today < periodEnd(p) ? today : periodEnd(p);
  const inflow = m.sum([...INCOME_ORDERS, ROLE.loanIn, ROLE.withdraw, ROLE.holdIn], S, to);
  let all = 0;
  for (const t of m.txs) if (t.date >= S && t.date <= to) all += t.amount;
  const outflow = all - inflow;
  const open = m.carry(p);
  const net = inflow - outflow;
  const book = open + net;
  const actualTotal = m.data.cash.reduce((s, c) => s + c.amount, 0);
  return {
    accounts: m.data.cash.map((c) => ({ account: c.account, amount: c.amount })),
    actualTotal, open, inflow, outflow, net, book, diff: actualTotal - book,
  };
}

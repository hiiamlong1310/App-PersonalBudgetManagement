import { FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from './categories';
import type { ISODate } from './dates';
import type { Model } from './model';
import { buildOwn } from './own';
import { nextPeriod, periodOf, periodStart, type PeriodKey } from './period';
import type { Balance } from './types';

export interface DebtRow { b: Balance; /** Đã trả thêm từ lúc ghi số nợ. */ paid: number; left: number }
export interface DebtView {
  rows: DebtRow[]; assets: Balance[];
  total: number; assetTotal: number;
  /** Hạn xa nhất trong các khoản có hạn và tổng phải trả tới hạn đó; khoản không ghi hạn tính riêng ở `undated`. */
  due: ISODate | null; need: number; undated: number;
  /** Tiền ngân sách dư ra được tới hạn (đã trừ tiết kiệm trong kế hoạch, chưa trừ trả nợ) và phần còn thiếu (âm = dư). */
  avail: number; gap: number;
  /** Các kỳ tới hạn chưa lập ngân sách. */
  noPlan: PeriodKey[];
}

/** Chữ thường, bỏ dấu, bỏ ký tự lạ, có khoảng trắng hai đầu để so khớp nguyên từ. */
const key = (s: string) => ` ${s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** Phí, lãi không làm nợ gốc giảm. Xét khi còn dấu để "trả lại" không bị hiểu là "lãi". */
const isFee = (note: string) => /(^|[^\p{L}])(phí|lãi)([^\p{L}]|$)/iu.test(note.normalize('NFC'));

/** Số nợ còn lại = số đã ghi − các khoản Trả nợ (+ Vay thêm) nhập sau đó mà nội dung có tên chủ nợ. */
function rowOf(m: Model, b: Balance): DebtRow {
  const name = key(b.name), since = Date.parse(b.updated_at) || 0;
  const repay = m.name(ROLE.repay), loan = m.name(ROLE.loanIn);
  let paid = 0;
  if (name.trim()) {
    for (const x of m.txs) {
      if (x.category !== repay && x.category !== loan) continue;
      if ((Date.parse(x.created_at) || Date.parse(x.date)) <= since || isFee(x.note) || !key(x.note).includes(name)) continue;
      paid += x.category === repay ? x.amount : -x.amount;
    }
  }
  return { b, paid, left: Math.max(0, b.amount - paid) };
}

export function buildDebt(m: Model): DebtView {
  const rows = m.data.balances.filter((b) => b.kind === 'debt').map((b) => rowOf(m, b))
    .sort((a, b) => Number(a.left === 0) - Number(b.left === 0) || (a.b.due || '9999').localeCompare(b.b.due || '9999') || b.left - a.left);
  const assets = m.data.balances.filter((b) => b.kind === 'asset');
  const sum = (xs: DebtRow[]) => xs.reduce((s, r) => s + r.left, 0);
  const dated = rows.filter((r) => r.left > 0 && r.b.due);
  const due = dated.reduce<ISODate | null>((x, r) => (!x || r.b.due > x ? r.b.due : x), null);
  const need = sum(dated);
  const cur = periodOf(m.today);
  const own = buildOwn(m, cur);
  let avail = own.end + own.repayLeft;
  const noPlan: PeriodKey[] = [];
  if (due) {
    for (let q = nextPeriod(cur); periodStart(q) <= due; q = nextPeriod(q)) {
      if (!m.hasBudget(q)) { noPlan.push(q); continue; }
      avail += m.budgetSum(q, INCOME_ORDERS) - m.budgetSum(q, FIXED_ORDERS) - m.budgetSum(q, FLEX_ORDERS) - m.budget(q, ROLE.deposit);
    }
  }
  return {
    rows, assets, total: sum(rows), assetTotal: assets.reduce((s, b) => s + b.amount, 0),
    due, need, undated: sum(rows) - need, avail, gap: need - avail, noPlan,
  };
}

import { cn } from '../i18n';
import { addDays, type ISODate } from './dates';
import { FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE, spendOf } from './categories';
import { addPeriods, listPeriods, periodEnd, periodStart, prevPeriod, type PeriodKey } from './period';
import { GOAL_ITEM, type CalendarDay, type Category, type Dataset, type SpendMode, type Tx } from './types';

export interface Flows {
  income: number; loan: number; withdraw: number; fixed: number; flex: number; repay: number; deposit: number;
  /** Tiền giữ hộ nhận vào / trả ra: có trong số dư sổ nhưng không phải thu nhập hay chi tiêu. */
  holdIn: number; holdOut: number;
}

/** Chỉ mục hoá Dataset + `today` để các hàm báo cáo dùng chung. Thuần TypeScript, không phụ thuộc React. */
export class Model {
  readonly byOrder = new Map<number, Category>();
  readonly byName = new Map<string, Category>();
  readonly txs: Tx[];
  private budgetMap = new Map<string, number>();
  private closingMap = new Map<string, number>();
  private calMap = new Map<string, CalendarDay>();
  private carryMemo = new Map<string, number>();

  constructor(readonly data: Dataset, readonly today: ISODate) {
    for (const c of data.categories) { this.byOrder.set(c.order, c); this.byName.set(c.name, c); }
    this.txs = [...data.transactions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (const b of data.budgets) this.budgetMap.set(`${b.period}|${b.item}`, b.amount);
    for (const c of data.closings) this.closingMap.set(c.period, c.actual_balance);
    for (const d of data.calendar) this.calMap.set(d.date, d);
  }

  get firstPeriod(): PeriodKey { return this.data.settings.first_period; }
  periods(n = 12): PeriodKey[] { return listPeriods(this.firstPeriod, n); }

  name(order: number): string { return this.byOrder.get(order)?.name ?? `#${order}`; }
  /** Tên hiển thị (theo cài đặt “Tên danh mục”). Dùng `name` để so khớp dữ liệu, `label` để hiện lên giao diện. */
  label(order: number): string { return cn(this.name(order)); }
  names(orders: readonly number[]): string[] { return orders.map((o) => this.name(o)); }
  color(order: number): string { return this.byOrder.get(order)?.color ?? '#999999'; }
  /** "Lần chi tới" của danh mục: hằng ngày / theo lịch / bất cứ lúc nào. */
  spend(order: number): SpendMode { return spendOf(this.byOrder.get(order), order); }

  budget(p: PeriodKey, order: number): number { return this.budgetMap.get(`${p}|${this.name(order)}`) ?? 0; }
  /** Số kế hoạch người dùng đã nhập; undefined = chưa nhập (khác với nhập số 0). */
  budgetTyped(p: PeriodKey, order: number): number | undefined { return this.budgetMap.get(`${p}|${this.name(order)}`); }
  budgetSum(p: PeriodKey, orders: readonly number[]): number { return orders.reduce((s, o) => s + this.budget(p, o), 0); }
  goal(p: PeriodKey): number { return this.budgetMap.get(`${p}|${GOAL_ITEM}`) ?? 0; }
  hasBudget(p: PeriodKey): boolean {
    return this.data.budgets.some((b) => b.period === p);
  }

  closing(p: PeriodKey): number | undefined { return this.closingMap.get(p); }
  cal(d: ISODate): CalendarDay | undefined { return this.calMap.get(d); }

  /** Tổng tiền các danh mục `orders` trong [from, to] (gồm cả hai đầu). */
  sum(orders: number | readonly number[], from: ISODate, to: ISODate): number {
    const set = new Set((Array.isArray(orders) ? orders : [orders]).map((o) => this.name(o as number)));
    let s = 0;
    for (const t of this.txs) {
      if (t.date < from) continue;
      if (t.date > to) break;
      if (set.has(t.category)) s += t.amount;
    }
    return s;
  }
  /** Tổng tiền các danh mục thuộc `orders` trong khoảng, nhóm theo ngày. */
  sumByDay(orders: readonly number[], from: ISODate, to: ISODate): Map<ISODate, number> {
    const set = new Set(orders.map((o) => this.name(o)));
    const m = new Map<ISODate, number>();
    for (const t of this.txs) {
      if (t.date < from) continue;
      if (t.date > to) break;
      if (set.has(t.category)) m.set(t.date, (m.get(t.date) ?? 0) + t.amount);
    }
    return m;
  }

  flows(p: PeriodKey, upTo?: ISODate): Flows {
    const S = periodStart(p);
    const E = upTo && upTo < periodEnd(p) ? upTo : periodEnd(p);
    return {
      income: this.sum(INCOME_ORDERS, S, E),
      loan: this.sum(ROLE.loanIn, S, E),
      withdraw: this.sum(ROLE.withdraw, S, E),
      fixed: this.sum(FIXED_ORDERS, S, E),
      flex: this.sum(FLEX_ORDERS, S, E),
      repay: this.sum(ROLE.repay, S, E),
      deposit: this.sum(ROLE.deposit, S, E),
      holdIn: this.sum(ROLE.holdIn, S, E),
      holdOut: this.sum(ROLE.holdOut, S, E),
    };
  }

  /** Tiền của người khác mình đang cầm đến hết ngày `to` (cộng dồn từ đầu sổ). */
  held(to: ISODate): number {
    return this.sum(ROLE.holdIn, '0000-01-01', to) - this.sum(ROLE.holdOut, '0000-01-01', to);
  }

  /** Tiền giữ hộ nằm trong số dư chuyển sang đầu kỳ p. Kỳ trước chưa kết thúc và chưa tự nhập số dư thì chưa có gì để trừ (0). */
  carryHeld(p: PeriodKey): number {
    const real = this.carryTyped(p) !== undefined || this.today > periodEnd(prevPeriod(p));
    return real ? Math.max(0, this.held(addDays(periodStart(p), -1))) : 0;
  }

  /**
   * Phần trả nợ trong [from, to] chỉ là trả lại tiền vay nhận ngay trong khoảng đó (vay trước, trả sau): không làm nợ cũ giảm,
   * cũng không phải khoản trả ngoài kế hoạch. Khoản trả TRƯỚC ngày vay không được tính.
   */
  loanReturned(from: ISODate, to: ISODate): number {
    const loan = this.sumByDay([ROLE.loanIn], from, to), repay = this.sumByDay([ROLE.repay], from, to);
    let pool = 0, back = 0;
    for (const d of [...new Set([...loan.keys(), ...repay.keys()])].sort()) {
      pool = Math.max(0, pool + (loan.get(d) ?? 0));
      const x = Math.min(pool, Math.max(0, repay.get(d) ?? 0));
      pool -= x; back += x;
    }
    return back;
  }

  /** Số dư chuyển sang đầu kỳ p (quy tắc Phụ lục A). */
  carry(p: PeriodKey): number {
    const memo = this.carryMemo.get(p);
    if (memo !== undefined) return memo;
    let v: number;
    if (p <= this.firstPeriod) v = this.data.settings.opening_balance;
    else {
      const prev = prevPeriod(p);
      const closed = this.closing(prev) !== undefined;
      v = closed || this.today > periodEnd(prev) ? this.carryOut(prev) : 0;
    }
    this.carryMemo.set(p, v);
    return v;
  }

  /**
   * Số dư chuyển sang do người dùng tự nhập cho kỳ p; undefined = app đang tự tính.
   * Kỳ đầu tiên là số dư mở sổ; các kỳ sau lưu như số dư thực tế cuối kỳ trước (closings.csv).
   */
  carryTyped(p: PeriodKey): number | undefined {
    return p <= this.firstPeriod ? this.data.settings.opening_balance : this.closing(prevPeriod(p));
  }
  /** Số sổ sách cuối kỳ trước, tức số app tự tính cho đầu kỳ p; undefined khi là kỳ đầu tiên hoặc kỳ trước chưa kết thúc. */
  carryBook(p: PeriodKey): number | undefined {
    if (p <= this.firstPeriod || this.today <= periodEnd(prevPeriod(p))) return undefined;
    return this.bookEnd(prevPeriod(p));
  }

  /** Số dư sổ sách cuối kỳ p. */
  bookEnd(p: PeriodKey): number {
    const f = this.flows(p);
    return this.carry(p) + f.income + f.loan + f.withdraw + f.holdIn - f.fixed - f.flex - f.repay - f.deposit - f.holdOut;
  }

  /** Số chuyển sang kỳ sau: thực tế đã chốt nếu có, ngược lại số sổ sách. */
  carryOut(p: PeriodKey): number {
    return this.closing(p) ?? this.bookEnd(p);
  }

  /** Ngân sách khả dụng của Dịp đặc biệt (quỹ cộng dồn) trong kỳ p. */
  fundBudget(p: PeriodKey): number {
    let total = 0;
    for (let q = this.firstPeriod; q <= p; q = addPeriods(q, 1)) total += this.budget(q, ROLE.special);
    return total - this.sum(ROLE.special, '0000-01-01', addDays(periodStart(p), -1));
  }
  /** Ngân sách hiệu lực của một danh mục chi trong kỳ p (DĐB theo quỹ). */
  effBudget(p: PeriodKey, order: number): number {
    return order === ROLE.special ? this.fundBudget(p) : this.budget(p, order);
  }

  /** Số ngày đánh dấu trong lịch cho 1 loại, trong [from, to]. */
  marks(kind: 'hen_ho' | 'xe' | 'ban_be', from: ISODate, to: ISODate): ISODate[] {
    return this.data.calendar.filter((d) => d[kind] && d.date >= from && d.date <= to).map((d) => d.date).sort();
  }
}


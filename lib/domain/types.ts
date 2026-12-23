import type { ISODate } from './dates';
import type { PeriodKey } from './period';

export type Group = 'Thu nhập' | 'Cố định' | 'Linh động' | 'Nợ' | 'Tiết kiệm' | 'Giữ hộ';
export type Flow = 'in' | 'out';
/** "Lần chi tới": chia đều mỗi ngày / chia theo ngày đánh dấu ở Lịch / chi bất cứ lúc nào miễn còn quỹ. */
export type SpendMode = 'daily' | 'calendar' | 'anytime';

export interface Tx {
  id: string;
  date: ISODate;
  category: string;
  amount: number;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface Category {
  order: number;
  name: string;
  group: Group;
  flow: Flow;
  color: string;
  note: string;
  /** Bỏ trống = mặc định theo vai trò (xem DEFAULT_SPEND). */
  spend?: SpendMode;
}

export interface BudgetRow { period: PeriodKey; item: string; amount: number }
export interface BudgetNote { item: string; note: string }
export interface CalendarDay { date: ISODate; hen_ho: boolean; xe: boolean; ban_be: boolean; event: string }
export interface Closing { period: PeriodKey; actual_balance: number }
export interface CashRow { account: string; amount: number; updated_at: string }
/** Một khoản nợ còn phải trả (`debt`) hoặc một khoản tích luỹ (`asset`: vàng, sổ tiết kiệm…). `amount` = số tại lúc `updated_at`. */
export interface Balance { id: string; kind: 'debt' | 'asset'; name: string; amount: number; due: ISODate | ''; updated_at: string }

export interface Settings {
  first_period: PeriodKey;
  opening_balance: number;
  yearly_goal: number;
  pay_day: number;
  schema_version: number;
}

export interface Dataset {
  settings: Settings;
  categories: Category[];
  budgets: BudgetRow[];
  budgetNotes: BudgetNote[];
  calendar: CalendarDay[];
  closings: Closing[];
  cash: CashRow[];
  balances: Balance[];
  transactions: Tx[];
}

export const GOAL_ITEM = 'Mục tiêu tiết kiệm';

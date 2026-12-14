import type { ISODate } from './dates';
import type { PeriodKey } from './period';

export type Group = 'Thu nhập' | 'Cố định' | 'Linh động' | 'Nợ' | 'Tiết kiệm';
export type Flow = 'in' | 'out';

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
}

export interface BudgetRow { period: PeriodKey; item: string; amount: number }
export interface BudgetNote { item: string; note: string }
export interface CalendarDay { date: ISODate; hen_ho: boolean; xe: boolean; ban_be: boolean; event: string }
export interface Closing { period: PeriodKey; actual_balance: number }
export interface CashRow { account: string; amount: number; updated_at: string }

export interface Settings {
  first_period: PeriodKey;
  opening_balance: number;
  yearly_goal: number;
  pay_day: number;
  schema_version: number;
}

export interface ArchiveTx {
  date: ISODate; category: string; description: string; amount: number; payment: string; note: string; group: string;
}
export interface ArchiveSummary {
  period: PeriodKey;
  items: { label: string; amount: number }[];
}

export interface Dataset {
  settings: Settings;
  categories: Category[];
  budgets: BudgetRow[];
  budgetNotes: BudgetNote[];
  calendar: CalendarDay[];
  closings: Closing[];
  cash: CashRow[];
  transactions: Tx[];
  archive: { periods: Record<string, ArchiveTx[]>; summaries: Record<string, ArchiveSummary> };
}

export const GOAL_ITEM = 'Mục tiêu tiết kiệm';

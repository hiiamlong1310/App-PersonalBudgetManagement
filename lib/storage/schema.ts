import type { ArchiveSummary, ArchiveTx, BudgetRow, CalendarDay, CashRow, Category, Closing, Settings, Tx } from '@/lib/domain/types';
import { periodOf } from '@/lib/domain/period';
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import type { Dataset } from '@/lib/domain/types';
import { num, parseCsv, parseJson, type Row } from './csv';
import type { Op } from './ops';

export const H = {
  tx: ['id', 'date', 'category', 'amount', 'note', 'created_at', 'updated_at'],
  categories: ['order', 'name', 'group', 'flow', 'color', 'note'],
  budgets: ['period', 'item', 'amount'],
  budgetNotes: ['item', 'note'],
  calendar: ['date', 'hen_ho', 'xe', 'ban_be', 'event'],
  closings: ['period', 'actual_balance'],
  cash: ['account', 'amount', 'updated_at'],
};

export const DEFAULT_SETTINGS: Settings = {
  first_period: '2026-11', opening_balance: 0, yearly_goal: 0, pay_day: 25, schema_version: 1,
};

export const PATH = {
  tx: (period: string) => `transactions/${period}.csv`,
  categories: 'categories.csv',
  budgets: 'budgets.csv',
  budgetNotes: 'budget_notes.csv',
  calendar: 'calendar.csv',
  closings: 'closings.csv',
  cash: 'cash.csv',
  settings: 'settings.json',
};

export function parseDataset(files: Record<string, string>): Dataset {
  const settings = { ...DEFAULT_SETTINGS, ...parseJson<Partial<Settings>>(files[PATH.settings], {}) };
  const catRows = parseCsv(files[PATH.categories]);
  const categories: Category[] = catRows.length
    ? catRows.map((r): Category => ({
        order: num(r.order), name: r.name, group: r.group as Category['group'], flow: r.flow === 'in' ? 'in' : 'out',
        color: r.color, note: r.note ?? '',
      })).sort((a, b) => a.order - b.order)
    : DEFAULT_CATEGORIES;

  const transactions: Tx[] = [];
  const archive: Dataset['archive'] = { periods: {}, summaries: {} };
  for (const [path, text] of Object.entries(files)) {
    if (/^transactions\/\d{4}-\d{2}\.csv$/.test(path)) {
      for (const r of parseCsv(text)) {
        transactions.push({
          id: r.id, date: r.date, category: r.category, amount: num(r.amount), note: r.note ?? '',
          created_at: r.created_at ?? '', updated_at: r.updated_at ?? '',
        });
      }
    } else if (/^archive\/\d{4}-\d{2}\.csv$/.test(path)) {
      const key = path.slice(8, 15);
      archive.periods[key] = parseCsv(text).map((r): ArchiveTx => ({
        date: r.date, category: r.category, description: r.description ?? '', amount: num(r.amount),
        payment: r.payment ?? '', note: r.note ?? '', group: r.group ?? '',
      }));
    } else if (/^archive\/\d{4}-\d{2}-summary\.json$/.test(path)) {
      const s = parseJson<ArchiveSummary | null>(text, null);
      if (s) archive.summaries[path.slice(8, 15)] = s;
    }
  }
  return {
    settings,
    categories,
    budgets: parseCsv(files[PATH.budgets]).map((r): BudgetRow => ({ period: r.period, item: r.item, amount: num(r.amount) })),
    budgetNotes: parseCsv(files[PATH.budgetNotes]).map((r) => ({ item: r.item, note: r.note ?? '' })),
    calendar: parseCsv(files[PATH.calendar]).map((r): CalendarDay => ({
      date: r.date, hen_ho: r.hen_ho === '1', xe: r.xe === '1', ban_be: r.ban_be === '1', event: r.event ?? '',
    })),
    closings: parseCsv(files[PATH.closings]).map((r): Closing => ({ period: r.period, actual_balance: num(r.actual_balance) })),
    cash: parseCsv(files[PATH.cash]).map((r): CashRow => ({ account: r.account, amount: num(r.amount), updated_at: r.updated_at ?? '' })),
    transactions,
    archive,
  };
}

// ---- Tạo thao tác (Op) cho từng loại dữ liệu --------------------------------

const s = (v: string | number | boolean) => (typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
const rowOf = (o: Record<string, string | number | boolean>): Row =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, s(v)]));

export const ops = {
  txUpsert(t: Tx): Op {
    return { kind: 'csv', path: PATH.tx(periodOf(t.date)), header: H.tx, keys: ['id'], action: 'upsert', row: rowOf({ ...t }), sort: ['date'] };
  },
  txDelete(t: Pick<Tx, 'id' | 'date'>): Op {
    return { kind: 'csv', path: PATH.tx(periodOf(t.date)), header: H.tx, keys: ['id'], action: 'delete', row: { id: t.id }, sort: ['date'] };
  },
  budgetSet(period: string, item: string, amount: number): Op {
    return { kind: 'csv', path: PATH.budgets, header: H.budgets, keys: ['period', 'item'], action: 'upsert', row: rowOf({ period, item, amount }) };
  },
  budgetNoteSet(item: string, note: string): Op {
    return note
      ? { kind: 'csv', path: PATH.budgetNotes, header: H.budgetNotes, keys: ['item'], action: 'upsert', row: { item, note } }
      : { kind: 'csv', path: PATH.budgetNotes, header: H.budgetNotes, keys: ['item'], action: 'delete', row: { item } };
  },
  calendarSet(d: CalendarDay): Op {
    const empty = !d.hen_ho && !d.xe && !d.ban_be && !d.event;
    return {
      kind: 'csv', path: PATH.calendar, header: H.calendar, keys: ['date'], action: empty ? 'delete' : 'upsert',
      row: rowOf({ ...d }), sort: ['date'],
    };
  },
  closingSet(period: string, actual: number | null): Op {
    return actual === null
      ? { kind: 'csv', path: PATH.closings, header: H.closings, keys: ['period'], action: 'delete', row: { period }, sort: ['period'] }
      : { kind: 'csv', path: PATH.closings, header: H.closings, keys: ['period'], action: 'upsert', row: rowOf({ period, actual_balance: actual }), sort: ['period'] };
  },
  cashSet(account: string, amount: number, updated_at: string): Op {
    return { kind: 'csv', path: PATH.cash, header: H.cash, keys: ['account'], action: 'upsert', row: rowOf({ account, amount, updated_at }) };
  },
  categoryUpsert(c: Category): Op {
    return { kind: 'csv', path: PATH.categories, header: H.categories, keys: ['order'], action: 'upsert', row: rowOf({ ...c }), sort: ['order'] };
  },
  settingsPatch(patch: Partial<Settings>): Op {
    return { kind: 'json', path: PATH.settings, patch: patch as Record<string, unknown> };
  },
};

/** Đổi tên danh mục ở mọi file: trả về map path → nội dung mới (chỉ file có thay đổi). */
export function renameCategoryInFiles(files: Record<string, string>, from: string, to: string): Record<string, string> {
  const out: Record<string, string> = {};
  const change = (path: string, header: string[], col: string) => {
    const text = files[path];
    if (text === undefined) return;
    const rows = parseCsv(text);
    let changed = false;
    for (const r of rows) if (r[col] === from) { r[col] = to; changed = true; }
    if (changed) out[path] = toCsv(header, rows);
  };
  for (const path of Object.keys(files)) if (/^transactions\/\d{4}-\d{2}\.csv$/.test(path)) change(path, H.tx, 'category');
  change(PATH.budgets, H.budgets, 'item');
  change(PATH.budgetNotes, H.budgetNotes, 'item');
  change(PATH.categories, H.categories, 'name');
  return out;
}

import { toCsv } from './csv';

'use client';
import { useMemo, type ReactNode } from 'react';
import { ChevronDown, Table2 } from 'lucide-react';
import { FIXED_ORDERS, FLEX_ORDERS } from '@/lib/domain/categories';
import type { DailyPoint } from '@/lib/domain/daily';
import type { Model } from '@/lib/domain/model';
import type { DayRow } from '@/lib/domain/report';
import { t } from '@/lib/i18n';
import { DailyChart, type Range } from './DailyChart';

export { lastWeek, type Range } from './DailyChart';
/** Phạm vi biểu đồ: cả nhóm Linh động, cả nhóm Cố định, hoặc một danh mục (`c<order>`). */
export type DailySel = 'flex' | 'fixed' | `c${number}`;

/** Báo cáo: biểu đồ chi theo ngày; chọn danh mục để xem riêng một khoản. */
export function ParetoDaily({ days, model, period, range, onRange, sel, onSel, onTable }: {
  days: DayRow[]; model: Model; period: string; range: Range; onRange: (r: Range) => void;
  sel: DailySel; onSel: (s: DailySel) => void; onTable: () => void;
}) {
  const order = sel.startsWith('c') ? Number(sel.slice(1)) : null;
  const flexGroup = sel === 'flex' || (order !== null && (FLEX_ORDERS as readonly number[]).includes(order));

  const { points, orders } = useMemo(() => {
    if (order === null) {
      const flex = sel === 'flex';
      return {
        orders: flex ? FLEX_ORDERS : FIXED_ORDERS,
        points: days.map((d): DailyPoint => ({
          date: d.date, weekday: d.weekday, isToday: d.isToday, isFuture: d.isFuture,
          by: flex ? d.flex : d.fixed, total: flex ? d.flexTotal : d.fixedTotal,
          cum: flex ? d.flexCumPct : d.fixedCumPct, pace: flex ? d.pace : undefined,
        })),
      };
    }
    // Một danh mục: % luỹ kế so với ngân sách riêng của danh mục đó
    const budget = model.effBudget(period, order);
    let run = 0;
    return {
      orders: [order],
      points: days.map((d): DailyPoint => {
        const v = d.flex[order] ?? d.fixed[order] ?? 0;
        run += v;
        return {
          date: d.date, weekday: d.weekday, isToday: d.isToday, isFuture: d.isFuture,
          by: { [order]: v }, total: v, cum: d.isFuture ? null : budget > 0 ? run / budget : null, pace: flexGroup ? d.pace : undefined,
        };
      }),
    };
  }, [days, model, period, sel, order, flexGroup]);

  const select: ReactNode = (
    <label className="relative block min-w-0">
      <span className="sr-only">{t('Danh mục')}</span>
      <select
        value={sel} onChange={(e) => onSel(e.target.value as DailySel)} data-daily-cat=""
        className="h-11 max-w-[11.5rem] cursor-pointer appearance-none rounded-full bg-slate-900/[.05] pl-3.5 pr-8 text-[13.5px] font-semibold text-ink outline-none ring-1 ring-inset ring-slate-900/[.06] transition hover:bg-slate-900/[.08] focus-visible:ring-2 focus-visible:ring-brand-500/50"
      >
        <option value="flex">{t('Linh động (tất cả)')}</option>
        <option value="fixed">{t('Cố định (tất cả)')}</option>
        <optgroup label={t('Danh mục')}>
          {[...FLEX_ORDERS, ...FIXED_ORDERS].map((o) => <option key={o} value={`c${o}`}>{model.name(o)}</option>)}
        </optgroup>
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
    </label>
  );
  const tableBtn: ReactNode = (
    <button
      type="button" onClick={onTable} data-daily-table-btn=""
      className="inline-flex h-11 touch-manipulation items-center gap-1.5 rounded-full bg-brand-600/10 px-3.5 text-[13.5px] font-semibold text-brand-800 ring-1 ring-inset ring-brand-600/15 transition hover:bg-brand-600/15 active:scale-95"
    >
      <Table2 size={16} aria-hidden="true" />{t('Số liệu theo ngày')}
    </button>
  );

  return (
    <DailyChart
      points={points} orders={orders} model={model} range={range} onRange={onRange} title={t('Chi theo ngày')}
      extra={<>{select}{tableBtn}</>}
    />
  );
}

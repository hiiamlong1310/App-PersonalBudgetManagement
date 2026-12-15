'use client';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { DataTable, type Col } from '@/components/table/DataTable';
import { CAL_KIND, TODAY_ORDERS, type CalKind } from '@/lib/domain/categories';
import { fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import type { Model } from '@/lib/domain/model';
import { periodDays, type PeriodKey } from '@/lib/domain/period';
import type { CalendarDay } from '@/lib/domain/types';
import { fmtK } from '@/lib/format';
import { cn, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';
import { shortCat } from './charts/common';

/** Các khoản đang chia "Theo lịch" (chỉ những khoản này có cột đánh dấu). */
export function calendarKinds(m: Model): { k: CalKind; order: number }[] {
  return TODAY_ORDERS.filter((o) => m.spend(o) === 'calendar' && CAL_KIND[o]).map((o) => ({ k: CAL_KIND[o]!, order: o }));
}

/** Số lần đánh dấu trong kỳ + ngân sách mỗi lần, để cân đối ngân sách với lịch. */
export function calendarPlan(m: Model, p: PeriodKey) {
  const days = periodDays(p);
  return calendarKinds(m).map(({ k, order }) => {
    const n = m.marks(k, days[0], days[days.length - 1]).length;
    const budget = m.budget(p, order);
    return { k, order, n, budget, per: n > 0 ? budget / n : 0 };
  });
}

/** Chip tóm tắt: "Hẹn hò 10 lần · 400k/lần". */
export function CalendarChips({ period, className = '', dense = false }: { period: PeriodKey; className?: string; dense?: boolean }) {
  const { model } = useApp();
  const plan = calendarPlan(model, period);
  if (plan.length === 0) return null;
  return (
    <div className={`flex flex-wrap ${dense ? 'gap-1 text-[12px]' : 'gap-1.5 text-[12.5px]'} ${className}`} data-cal-chips="">
      {plan.map((x) => (
        <span key={x.k} className={`inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 font-semibold text-ink-2 ring-1 ring-slate-900/[.06] ${dense ? 'py-0.5' : 'py-1'}`}>
          <i className="h-2 w-2 rounded-full" style={{ background: model.color(x.order) }} aria-hidden="true" />
          {shortCat(model.label(x.order))}
          <span className="tabular font-medium text-muted">
            {x.n > 0 ? t('{n} lần · {x}/lần', { n: x.n, x: fmtK(x.per) }) : t('chưa lên lịch')}
          </span>
        </span>
      ))}
    </div>
  );
}

function EventInput({ day, className = '' }: { day: CalendarDay; className?: string }) {
  const { setCalendar } = useApp();
  const [v, setV] = useState(day.event);
  useEffect(() => setV(day.event), [day.event]);
  return (
    <input
      value={v} onChange={(e) => setV(e.target.value)} aria-label={t('Sự kiện {d}', { d: day.date })}
      onBlur={() => v !== day.event && setCalendar({ ...day, event: v.trim() })}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={`rounded-lg border border-transparent bg-transparent px-2 py-1 outline-none transition placeholder:text-slate-400 hover:border-slate-900/10 hover:bg-white/60 focus:border-brand-600/50 focus:bg-white focus:ring-4 focus:ring-brand-500/15 ${className}`}
    />
  );
}

/** Lịch chi & nhắc việc của một kỳ: đánh dấu ngày định chi cho khoản theo lịch + ghi sự kiện. */
export function CalendarEditor({ period, inSheet = false }: { period: PeriodKey; inSheet?: boolean }) {
  const { model, today, setCalendar } = useApp();
  const desktop = !usePhone();
  const kinds = calendarKinds(model);
  const days = useMemo(
    () => periodDays(period).map((d): CalendarDay => model.cal(d) ?? { date: d, hen_ho: false, xe: false, ban_be: false, event: '' }),
    [model, period],
  );
  const color = (o: number) => model.color(o);
  const box = (d: CalendarDay, k: CalKind, o: number) => (
    <input
      type="checkbox" className="check" style={{ '--c': color(o) } as CSSProperties}
      checked={d[k]} onChange={(e) => setCalendar({ ...d, [k]: e.target.checked })} aria-label={`${model.label(o)} ${fmtDM(d.date)}`}
    />
  );
  /** Thứ 7 và Chủ nhật: chữ ở cột ngày chuyển sang đỏ */
  const weekend = (d: CalendarDay) => [0, 6].includes(weekday(d.date));
  const rowClass = (d: CalendarDay) => (d.date === today ? 'is-today' : [0, 6].includes(weekday(d.date)) ? 'is-weekend' : undefined);

  if (desktop) {
    const cols: Col<CalendarDay>[] = [
      { key: 'd', header: t('Ngày'), sticky: true, render: (d) => <b className={weekend(d) ? 'text-red-600' : ''}>{fmtDM(d.date)}</b> },
      { key: 'w', header: t('Thứ'), render: (d) => <span className={weekend(d) ? 'font-semibold text-red-600' : 'text-muted'}>{t(WEEKDAY_LABEL[weekday(d.date)])}</span> },
      ...kinds.map(({ k, order }): Col<CalendarDay> => ({
        key: k, header: <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: color(order) }} />{model.label(order)}</span>,
        render: (d) => <label className="flex h-8 w-full cursor-pointer items-center justify-center">{box(d, k, order)}</label>,
      })),
      { key: 'e', header: t('Sự kiện & nhắc việc'), render: (d) => <EventInput day={d} className="w-72 lg:w-96" /> },
    ];
    return <DataTable cols={cols} rows={days} rowKey={(d) => d.date} maxHeight={inSheet ? '52vh' : '70vh'} rowClass={rowClass} />;
  }

  const grid = { gridTemplateColumns: `48px ${'50px '.repeat(kinds.length)}minmax(0,1fr)` };
  return (
    <div className="overflow-clip rounded-[18px] bg-white/50 ring-1 ring-slate-900/[.05]">
      {/* Tiêu đề cột: Ngày · danh mục · Nhắc việc cùng nằm trên một hàng (chấm màu đứng ngay trước tên) */}
      <div data-cal-colhead="" className={`sticky ${inSheet ? 'top-[calc(var(--cal-head,0px)-4px)]' : 'top-[var(--app-top)]'} z-[2] grid h-10 items-center border-b border-slate-900/[.07] bg-[var(--th-bg)] px-2 text-[11.5px] font-semibold leading-none text-muted`} style={grid}>
        <span className="pl-1">{t('Ngày')}</span>
        {kinds.map(({ k, order }) => (
          <span key={k} className="inline-flex items-center justify-center gap-1 whitespace-nowrap"><i className="h-2 w-2 shrink-0 rounded-full" style={{ background: color(order) }} aria-hidden="true" />{shortCat(model.label(order))}</span>
        ))}
        <span className="pl-2">{t('Nhắc việc')}</span>
      </div>
      {days.map((d) => {
        const rc = rowClass(d);
        return (
          <div
            key={d.date} style={grid} data-cal-day={d.date} data-cal-today={d.date === today ? '' : undefined}
            className={`grid items-center border-b border-slate-900/[.05] px-2 py-1 last:border-b-0 sm:py-1.5 ${rc === 'is-today' ? 'bg-[var(--row-today)] shadow-[inset_3px_0_0_#f59e0b]' : rc === 'is-weekend' ? 'bg-[var(--row-weekend)]/80' : ''}`}
          >
            <span className="pl-1 leading-tight">
              <b className={`block text-[13.5px] tabular sm:text-[14px] ${weekend(d) ? 'text-red-600' : ''}`}>{fmtDM(d.date)}</b>
              <span className={`text-[11px] ${weekend(d) ? 'font-semibold text-red-500' : 'text-faint'}`}>{t(WEEKDAY_LABEL[weekday(d.date)])}</span>
            </span>
            {kinds.map(({ k, order }) => (
              <label key={k} className="flex h-9 cursor-pointer items-center justify-center sm:h-11">{box(d, k, order)}</label>
            ))}
            <EventInput day={d} className="w-full min-w-0 text-[16px]" />
          </div>
        );
      })}
    </div>
  );
}

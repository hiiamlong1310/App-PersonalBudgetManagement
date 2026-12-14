'use client';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { PageTitle, PeriodNav, Swap } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { ROLE } from '@/lib/domain/categories';
import { fmtDate, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { addPeriods, periodDays, periodLabel, periodOf } from '@/lib/domain/period';
import type { CalendarDay } from '@/lib/domain/types';
import { useApp } from '@/lib/storage/store';
import { useMedia } from '@/lib/useMedia';
import { t } from '@/lib/i18n';

type Kind = 'hen_ho' | 'xe' | 'ban_be';
const KINDS: { k: Kind; label: string; short: string; order: number }[] = [
  { k: 'hen_ho', label: 'Hẹn hò', short: 'Hẹn hò', order: ROLE.dating },
  { k: 'xe', label: 'Xe & đi lại', short: 'Xe', order: ROLE.vehicle },
  { k: 'ban_be', label: 'Bạn bè & hiếu hỉ', short: 'Bạn bè', order: ROLE.friends },
];

function EventInput({ day, className = '' }: { day: CalendarDay; className?: string }) {
  const { setCalendar } = useApp();
  const [v, setV] = useState(day.event);
  useEffect(() => setV(day.event), [day.event]);
  return (
    <input
      value={v} onChange={(e) => setV(e.target.value)} placeholder={t('Nhắc việc…')} aria-label={t('Sự kiện {d}', { d: day.date })}
      onBlur={() => v !== day.event && setCalendar({ ...day, event: v.trim() })}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={`rounded-lg border border-transparent bg-transparent px-2 py-1 outline-none transition placeholder:text-slate-400 hover:border-slate-900/10 hover:bg-white/60 focus:border-brand-600/50 focus:bg-white focus:ring-4 focus:ring-brand-500/15 ${className}`}
    />
  );
}

export default function CalendarPage() {
  const { model, today, setCalendar } = useApp();
  const desktop = useMedia('(min-width: 768px)');
  const [period, setPeriod] = useState(periodOf(today));
  const days = useMemo(
    () => periodDays(period).map((d): CalendarDay => model.cal(d) ?? { date: d, hen_ho: false, xe: false, ban_be: false, event: '' }),
    [model, period],
  );
  const count = (k: Kind) => days.filter((d) => d[k]).length;
  const color = (o: number) => model.color(o);
  const box = (d: CalendarDay, k: Kind, label: string, o: number) => (
    <input
      type="checkbox" className="check" style={{ '--c': color(o) } as CSSProperties}
      checked={d[k]} onChange={(e) => setCalendar({ ...d, [k]: e.target.checked })} aria-label={`${t(label)} ${fmtDM(d.date)}`}
    />
  );
  const rowClass = (d: CalendarDay) => (d.date === today ? 'is-today' : [0, 6].includes(weekday(d.date)) ? 'is-weekend' : undefined);

  const cols: Col<CalendarDay>[] = [
    { key: 'd', header: t('Ngày'), sticky: true, render: (d) => <b>{fmtDM(d.date)}</b> },
    { key: 'w', header: t('Thứ'), render: (d) => <span className="text-muted">{t(WEEKDAY_LABEL[weekday(d.date)])}</span> },
    ...KINDS.map(({ k, label, order }): Col<CalendarDay> => ({
      key: k, header: <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: color(order) }} />{t(label)}</span>,
      render: (d) => <label className="flex h-8 w-full cursor-pointer items-center justify-center">{box(d, k, label, order)}</label>,
    })),
    { key: 'e', header: t('Sự kiện & nhắc việc'), render: (d) => <EventInput day={d} className="w-72 lg:w-96" /> },
  ];

  return (
    <>
      <PageTitle
        title={t('Lịch chi & nhắc việc')}
        sub={t('Đánh dấu ngày định chi cho khoản theo lịch · Mục Tiêu Hôm Nay chia ngân sách theo số lần đã đánh dấu.')}
        right={<PeriodNav label={t(periodLabel(period))} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />
      <Swap k={period}>
        <div className="mb-4 flex flex-wrap gap-2 text-[13px]">
          {KINDS.map(({ k, label, order }) => (
            <span key={k} className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-semibold text-ink-2">
              <i className="h-2.5 w-2.5 rounded-full" style={{ background: color(order) }} />{t(label)}: <span className="tabular text-ink">{t('{n} lần', { n: count(k) })}</span>
            </span>
          ))}
          <span className="glass inline-flex items-center rounded-full px-3.5 py-1.5 font-semibold text-muted">{fmtDate(days[0].date)} – {fmtDate(days[days.length - 1].date)}</span>
        </div>

        {desktop ? (
          <DataTable cols={cols} rows={days} rowKey={(d) => d.date} maxHeight="75vh" rowClass={rowClass} />
        ) : (
          <div className="glass overflow-clip rounded-[22px]">
            <div className="sticky top-[calc(env(safe-area-inset-top)+56px)] z-[2] grid grid-cols-[52px_46px_46px_46px_minmax(0,1fr)] items-center border-b border-slate-900/[.07] bg-[#f5f7fa] px-2 py-2 text-[11.5px] font-semibold text-muted">
              <span className="pl-1">{t('Ngày')}</span>
              {KINDS.map(({ k, short, order }) => (
                <span key={k} className="flex flex-col items-center gap-0.5 text-center leading-tight"><i className="h-2 w-2 rounded-full" style={{ background: color(order) }} />{t(short)}</span>
              ))}
              <span className="pl-2">{t('Nhắc việc')}</span>
            </div>
            {days.map((d) => {
              const rc = rowClass(d);
              return (
                <div
                  key={d.date}
                  className={`grid grid-cols-[52px_46px_46px_46px_minmax(0,1fr)] items-center border-b border-slate-900/[.05] px-2 py-1.5 last:border-b-0 ${rc === 'is-today' ? 'bg-[var(--row-today)] shadow-[inset_3px_0_0_#f59e0b]' : rc === 'is-weekend' ? 'bg-[var(--row-weekend)]/80' : ''}`}
                >
                  <span className="pl-1 leading-tight">
                    <b className="block text-[14px] tabular">{fmtDM(d.date)}</b>
                    <span className="text-[11px] text-faint">{t(WEEKDAY_LABEL[weekday(d.date)])}</span>
                  </span>
                  {KINDS.map(({ k, label, order }) => (
                    <label key={k} className="flex h-11 cursor-pointer items-center justify-center">{box(d, k, label, order)}</label>
                  ))}
                  <EventInput day={d} className="w-full min-w-0 text-[16px]" />
                </div>
              );
            })}
          </div>
        )}
      </Swap>
    </>
  );
}

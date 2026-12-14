'use client';
import { useEffect, useMemo, useState } from 'react';
import { Card, PageTitle, PeriodNav } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { fmtDate, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { addPeriods, periodDays, periodLabel, periodOf } from '@/lib/domain/period';
import type { CalendarDay } from '@/lib/domain/types';
import { useApp } from '@/lib/storage/store';

type Kind = 'hen_ho' | 'xe' | 'ban_be';
const KINDS: { k: Kind; label: string }[] = [
  { k: 'hen_ho', label: 'Hẹn hò' }, { k: 'xe', label: 'Xe & đi lại' }, { k: 'ban_be', label: 'Bạn bè & hiếu hỉ' },
];

function EventInput({ day }: { day: CalendarDay }) {
  const { setCalendar } = useApp();
  const [v, setV] = useState(day.event);
  useEffect(() => setV(day.event), [day.event]);
  return (
    <input
      value={v} onChange={(e) => setV(e.target.value)} placeholder="Nhắc việc…" aria-label={`Sự kiện ${day.date}`}
      onBlur={() => v !== day.event && setCalendar({ ...day, event: v.trim() })}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="w-56 rounded border border-transparent bg-transparent px-1.5 py-0.5 hover:border-[#bfbfbf] focus:border-[#404040] focus:bg-white md:w-96"
    />
  );
}

export default function CalendarPage() {
  const { model, today, setCalendar } = useApp();
  const [period, setPeriod] = useState(periodOf(today));
  const days = useMemo(
    () => periodDays(period).map((d): CalendarDay => model.cal(d) ?? { date: d, hen_ho: false, xe: false, ban_be: false, event: '' }),
    [model, period],
  );
  const count = (k: Kind) => days.filter((d) => d[k]).length;

  const cols: Col<CalendarDay>[] = [
    { key: 'd', header: 'Ngày', sticky: true, render: (d) => <b>{fmtDM(d.date)}</b> },
    { key: 'w', header: 'Thứ', render: (d) => WEEKDAY_LABEL[weekday(d.date)] },
    ...KINDS.map(({ k, label }): Col<CalendarDay> => ({
      key: k, header: label,
      render: (d) => (
        <label className="flex h-7 w-full cursor-pointer items-center justify-center">
          <input type="checkbox" className="h-5 w-5 accent-[#404040]" checked={d[k]} onChange={(e) => setCalendar({ ...d, [k]: e.target.checked })} aria-label={`${label} ${fmtDM(d.date)}`} />
        </label>
      ),
    })),
    { key: 'e', header: 'Sự kiện & nhắc việc', render: (d) => <EventInput day={d} /> },
  ];

  return (
    <>
      <PageTitle
        title="Lịch chi & nhắc việc"
        sub="Đánh dấu ngày định chi cho khoản theo lịch · Mục Tiêu Hôm Nay chia ngân sách theo số lần đã đánh dấu."
        right={<PeriodNav label={periodLabel(period)} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {KINDS.map(({ k, label }) => <span key={k} className="rounded-full bg-[#f2f2f2] px-3 py-1 font-bold">{label}: {count(k)} lần</span>)}
        <span className="rounded-full bg-[#f2f2f2] px-3 py-1 font-bold">{fmtDate(days[0].date)} – {fmtDate(days[days.length - 1].date)}</span>
      </div>
      <Card className="!p-0">
        <DataTable
          cols={cols} rows={days} rowKey={(d) => d.date} maxHeight="75vh"
          rowStyle={(d) => (d.date === today ? { background: '#fff1c2' } : [0, 6].includes(weekday(d.date)) ? { background: '#efefef' } : undefined)}
        />
      </Card>
    </>
  );
}

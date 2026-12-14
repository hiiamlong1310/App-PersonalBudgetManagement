'use client';
import { useMemo, useState } from 'react';
import { BellRing, CalendarClock, Coins, Flame, PiggyBank, Sparkles, Target, Wallet } from 'lucide-react';
import { TodayBars } from '@/components/charts/TodayBars';
import { Btn, Card, Money, PageTitle, Pill, Stat, inputCls } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { fmtDate, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { mixWhite } from '@/lib/domain/colorScale';
import { periodLabel } from '@/lib/domain/period';
import { buildToday, type TodayRow, type TodayStatus } from '@/lib/domain/today';
import { fmt } from '@/lib/format';
import { useApp } from '@/lib/storage/store';

const RED: TodayStatus[] = ['Vượt mức hôm nay', 'Ngoài kế hoạch', 'Hết quỹ, tạm dừng'];
const YELLOW: TodayStatus[] = ['Chưa lên lịch', 'Không có ngân sách'];
const statusTone = (s: TodayStatus) => (RED.includes(s) ? 'bad' : YELLOW.includes(s) ? 'warn' : undefined);

export default function TodayPage() {
  const { model, today } = useApp();
  const [picked, setPicked] = useState('');
  const D = picked || today;
  const t = useMemo(() => buildToday(model, D), [model, D]);

  const cols: Col<TodayRow>[] = [
    {
      key: 'n', header: 'Danh mục', sticky: true,
      render: (r) => <span className="inline-flex items-center gap-2 font-semibold"><i className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />{r.name}</span>,
      style: (r) => ({ background: mixWhite(r.color, 0.86) }),
    },
    { key: 'how', header: 'Cách tính', render: (r) => <span className="text-muted">{r.how}</span> },
    { key: 'C', header: 'Ngân sách kỳ', num: true, render: (r) => fmt(r.C) },
    { key: 'Dt', header: 'Đã chi trước hôm nay', num: true, render: (r) => fmt(r.Dt) },
    { key: 'Er', header: 'Còn lại đầu ngày', num: true, render: (r) => <Money v={r.Er} /> },
    { key: 'F', header: 'Số ngày / lần còn', num: true, render: (r) => r.F },
    { key: 'G', header: 'Mức mỗi ngày / lần', num: true, render: (r) => fmt(r.G) },
    { key: 'H', header: 'Hôm nay được chi', num: true, render: (r) => <b className="text-ink">{fmt(r.H)}</b> },
    { key: 'I', header: 'Đã chi hôm nay', num: true, render: (r) => fmt(r.I) },
    { key: 'J', header: 'Còn được chi', num: true, render: (r) => <b><Money v={r.J} /></b> },
    { key: 'K', header: 'Lần chi tới', render: (r) => (r.next === 'Hằng ngày' || r.next === 'Chưa lên lịch' ? r.next : fmtDM(r.next)) },
    { key: 'S', header: 'Trạng thái', render: (r) => <Pill tone={statusTone(r.status)}>{r.status}</Pill> },
  ];

  const over = t.left < 0;
  const ratio = t.allowed > 0 ? Math.min(1, Math.max(0, t.spent / t.allowed)) : t.spent > 0 ? 1 : 0;

  return (
    <>
      <PageTitle
        eyebrow={periodLabel(t.period)}
        title="Hôm nay"
        sub={<>{WEEKDAY_LABEL[weekday(D)]}, {fmtDate(D)} · {periodLabel(t.period)} · còn {t.R} ngày (kể cả hôm nay)</>}
        right={
          <div className="flex items-center gap-2">
            <input type="date" aria-label="Ngày xem" value={D} onChange={(e) => setPicked(e.target.value)} className={`${inputCls} !w-auto !py-2 !text-[15px]`} />
            {picked && <Btn small onClick={() => setPicked('')}>Hôm nay</Btn>}
          </div>
        }
      />

      <div className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Thẻ chính: còn được chi hôm nay */}
        <section
          className={`relative isolate flex flex-col overflow-hidden rounded-[26px] p-5 text-white shadow-[0_24px_50px_-24px_rgba(15,118,110,.75)] sm:p-6 ${over ? 'bg-gradient-to-br from-rose-600 via-red-600 to-red-700 shadow-[0_24px_50px_-24px_rgba(220,38,38,.75)]' : 'bg-gradient-to-br from-teal-600 via-teal-700 to-cyan-800'}`}
        >
          <div className="pointer-events-none absolute -right-16 -top-20 -z-10 h-64 w-64 rounded-full bg-white/15 blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 -z-10 h-56 w-56 rounded-full bg-cyan-300/20 blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-0 -z-10 rounded-[26px] ring-1 ring-inset ring-white/20" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div className="text-[13.5px] font-medium text-white/90">Còn được chi hôm nay</div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"><Wallet size={18} /></span>
          </div>
          <div className="mt-1 font-display text-[40px] font-bold leading-none tracking-[-0.02em] tabular sm:text-[46px]">
            {fmt(t.left)}<span className="ml-1 text-[20px] font-semibold text-white/80">đ</span>
          </div>
          <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Đã chi so với được chi hôm nay" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
            <div className="grow-x h-full rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,.6)] transition-[width] duration-700 ease-out" style={{ width: `${ratio * 100}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:mt-auto lg:pt-4">
            <div className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15">
              <div className="text-[12px] text-white/85">Được chi hôm nay</div>
              <div className="font-display text-[19px] font-bold tabular">{fmt(t.allowed)}</div>
              <div className="text-[11.5px] text-white/75">chỉ các khoản linh động</div>
            </div>
            <div className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15">
              <div className="text-[12px] text-white/85">Đã chi hôm nay</div>
              <div className="font-display text-[19px] font-bold tabular">{fmt(t.spent)}</div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Stat icon={PiggyBank} label="Tiết kiệm kế hoạch kỳ" value={fmt(t.planSaving)} />
          <Stat icon={Flame} label="Đã chi vượt kế hoạch" value={fmt(t.overPlan)} tone={t.overPlan > 0 ? 'warn' : undefined} />
          <Stat icon={Target} label="Tiết kiệm dự kiến cuối kỳ" value={<Money v={t.projectedSaving} />} sub="nếu chi đúng mức từ nay" />
          <Stat icon={Sparkles} label="Quỹ Dịp đặc biệt còn" value={<Money v={t.specialFund} />} tone={t.specialFund < 0 ? 'bad' : undefined} />
          <Stat icon={Coins} className="col-span-2" label="Tổng còn lại đầu ngày" value={<Money v={t.total.Er} />} sub={`ngân sách ${fmt(t.total.C)}`} />
        </div>
      </div>

      <Card className="mb-4"><TodayBars rows={t.rows} /></Card>

      <Card title="Mục tiêu từng danh mục" icon={Target} className="mb-4">
        <DataTable cols={cols} rows={t.rows} rowKey={(r) => r.name} footer={
          <tr className="total">
            <td className="sticky-col">Tổng</td><td />
            <td className="num">{fmt(t.total.C)}</td><td className="num">{fmt(t.total.Dt)}</td>
            <td className="num"><Money v={t.total.Er} /></td><td /><td />
            <td className="num">{fmt(t.total.H)}</td><td className="num">{fmt(t.total.I)}</td>
            <td className="num"><Money v={t.total.J} /></td><td /><td />
          </tr>
        } />
        <p className="mt-2.5 text-[12.5px] text-faint">Dịp đặc biệt không nằm trong bảng này (quỹ cộng dồn, chi khi có dịp).</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Khoản theo lịch (kỳ này)" icon={CalendarClock}>
          <DataTable
            rows={t.schedule} rowKey={(r) => r.name}
            cols={[
              { key: 'n', header: 'Khoản', sticky: true, render: (r) => <b>{r.name}</b> },
              { key: 't', header: 'Số lần trong kỳ', num: true, render: (r) => r.total },
              { key: 'p', header: 'Đã qua', num: true, render: (r) => r.passed },
              { key: 'l', header: 'Còn lại', num: true, render: (r) => r.left },
              { key: 'b', header: 'Ngân sách / lần', num: true, render: (r) => fmt(r.perTime) },
              { key: 'c', header: 'Mức / lần hiện tại', num: true, render: (r) => fmt(r.current) },
            ]}
          />
        </Card>
        <Card title="Nhắc việc 14 ngày tới" icon={BellRing}>
          {t.reminders.length === 0 ? <p className="py-2 text-[14px] text-faint">Không có sự kiện nào.</p> : (
            <ul className="stagger space-y-1.5">
              {t.reminders.map((r) => (
                <li key={r.date + r.event} className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2 ring-1 ring-slate-900/[.05]">
                  <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-teal-600/10 py-1 leading-none text-teal-800">
                    <span className="font-display text-[16px] font-bold tabular">{fmtDM(r.date).slice(0, 2)}</span>
                    <span className="mt-0.5 text-[10.5px] font-semibold">th {fmtDM(r.date).slice(3)}</span>
                  </span>
                  <span className="min-w-0 text-[14px] text-ink">{r.event}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

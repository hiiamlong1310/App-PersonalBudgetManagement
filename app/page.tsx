'use client';
import { useMemo, useState } from 'react';
import { TodayBars } from '@/components/charts/TodayBars';
import { Btn, Card, Money, PageTitle, Stat } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { fmtDate, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { mixWhite } from '@/lib/domain/colorScale';
import { periodLabel } from '@/lib/domain/period';
import { buildToday, type TodayRow, type TodayStatus } from '@/lib/domain/today';
import { fmt } from '@/lib/format';
import { useApp } from '@/lib/storage/store';

const RED: TodayStatus[] = ['Vượt mức hôm nay', 'Ngoài kế hoạch', 'Hết quỹ, tạm dừng'];
const YELLOW: TodayStatus[] = ['Chưa lên lịch', 'Không có ngân sách'];
export const statusClass = (s: TodayStatus) => (RED.includes(s) ? 'alert' : YELLOW.includes(s) ? 'warn' : '');

export default function TodayPage() {
  const { model, today } = useApp();
  const [picked, setPicked] = useState('');
  const D = picked || today;
  const t = useMemo(() => buildToday(model, D), [model, D]);

  const cols: Col<TodayRow>[] = [
    { key: 'n', header: 'Danh mục', sticky: true, render: (r) => <b>{r.name}</b>, style: (r) => ({ background: mixWhite(r.color, 0.8) }) },
    { key: 'how', header: 'Cách tính', render: (r) => r.how },
    { key: 'C', header: 'Ngân sách kỳ', num: true, render: (r) => fmt(r.C) },
    { key: 'Dt', header: 'Đã chi trước hôm nay', num: true, render: (r) => fmt(r.Dt) },
    { key: 'Er', header: 'Còn lại đầu ngày', num: true, render: (r) => <Money v={r.Er} /> },
    { key: 'F', header: 'Số ngày / lần còn', num: true, render: (r) => r.F },
    { key: 'G', header: 'Mức mỗi ngày / lần', num: true, render: (r) => fmt(r.G) },
    { key: 'H', header: 'Hôm nay được chi', num: true, render: (r) => <b>{fmt(r.H)}</b> },
    { key: 'I', header: 'Đã chi hôm nay', num: true, render: (r) => fmt(r.I) },
    { key: 'J', header: 'Còn được chi', num: true, render: (r) => <Money v={r.J} /> },
    { key: 'K', header: 'Lần chi tới', render: (r) => (r.next === 'Hằng ngày' || r.next === 'Chưa lên lịch' ? r.next : fmtDM(r.next)) },
    { key: 'S', header: 'Trạng thái', render: (r) => r.status, className: (r) => statusClass(r.status) },
  ];

  return (
    <>
      <PageTitle
        title="Hôm nay"
        sub={<>{WEEKDAY_LABEL[weekday(D)]}, {fmtDate(D)} · {periodLabel(t.period)} · còn {t.R} ngày (kể cả hôm nay)</>}
        right={
          <div className="flex items-center gap-2">
            <input type="date" aria-label="Ngày xem" value={D} onChange={(e) => setPicked(e.target.value)} className="rounded-md border border-[#bfbfbf] px-2 py-1.5" />
            {picked && <Btn small onClick={() => setPicked('')}>Hôm nay</Btn>}
          </div>
        }
      />

      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Được chi hôm nay" value={fmt(t.allowed)} sub="chỉ các khoản linh động" />
        <Stat label="Đã chi hôm nay" value={fmt(t.spent)} />
        <Stat label="Còn được chi hôm nay" value={<Money v={t.left} className={t.left < 0 ? '!text-white' : ''} />} tone={t.left < 0 ? 'bad' : undefined} />
        <Stat label="Tiết kiệm kế hoạch kỳ" value={fmt(t.planSaving)} />
        <Stat label="Đã chi vượt kế hoạch" value={fmt(t.overPlan)} tone={t.overPlan > 0 ? 'warn' : undefined} />
        <Stat label="Tiết kiệm dự kiến cuối kỳ" value={<Money v={t.projectedSaving} />} sub="nếu chi đúng mức từ nay" />
        <Stat label="Quỹ Dịp đặc biệt còn" value={<Money v={t.specialFund} className={t.specialFund < 0 ? '!text-white' : ''} />} tone={t.specialFund < 0 ? 'bad' : undefined} />
        <Stat label="Tổng còn lại đầu ngày" value={<Money v={t.total.Er} />} sub={`ngân sách ${fmt(t.total.C)}`} />
      </div>

      <Card className="mb-3"><TodayBars rows={t.rows} /></Card>

      <Card title="Mục tiêu từng danh mục" className="mb-3">
        <DataTable cols={cols} rows={t.rows} rowKey={(r) => r.name} footer={
          <tr className="total">
            <td className="sticky-col">Tổng</td><td />
            <td className="num">{fmt(t.total.C)}</td><td className="num">{fmt(t.total.Dt)}</td>
            <td className="num"><Money v={t.total.Er} /></td><td /><td />
            <td className="num">{fmt(t.total.H)}</td><td className="num">{fmt(t.total.I)}</td>
            <td className="num"><Money v={t.total.J} /></td><td /><td />
          </tr>
        } />
        <p className="mt-2 text-xs text-[#7f7f7f]">Dịp đặc biệt không nằm trong bảng này (quỹ cộng dồn, chi khi có dịp).</p>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Khoản theo lịch (kỳ này)">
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
        <Card title="Nhắc việc 14 ngày tới">
          {t.reminders.length === 0 ? <p className="text-sm text-[#7f7f7f]">Không có sự kiện nào.</p> : (
            <ul className="divide-y divide-[#e3e3e3]">
              {t.reminders.map((r) => (
                <li key={r.date + r.event} className="flex gap-3 py-1.5"><span className="w-14 shrink-0 font-bold tabular-nums">{fmtDM(r.date)}</span><span>{r.event}</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

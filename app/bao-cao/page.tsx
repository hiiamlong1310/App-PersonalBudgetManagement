'use client';
import { useMemo, useState } from 'react';
import { FundDonut } from '@/components/charts/FundDonut';
import { ParetoDaily } from '@/components/charts/ParetoDaily';
import { RankedBudgetBars } from '@/components/charts/RankedBudgetBars';
import { Waterfall } from '@/components/charts/Waterfall';
import { DataTable, type Col } from '@/components/table/DataTable';
import { Card, Money, PageTitle, PeriodNav, Stat } from '@/components/ui';
import { FIXED_ORDERS, FLEX_ORDERS, SPEND_ORDERS } from '@/lib/domain/categories';
import { mixWhite, scaleBg } from '@/lib/domain/colorScale';
import { fmtDate, fmtDM, WEEKDAY_LABEL } from '@/lib/domain/dates';
import { addPeriods, periodLabel, periodOf } from '@/lib/domain/period';
import { buildReport, type DayRow, type EventRow, type RankRow } from '@/lib/domain/report';
import { fmt, fmtPct } from '@/lib/format';
import { useApp } from '@/lib/storage/store';

const rankClass = (s: string) => (s === 'Vượt ngân sách' ? 'alert' : s === 'Sắp hết' ? 'warn' : '');
const shortCat = (n: string) => n.split(' & ')[0];

export default function ReportPage() {
  const { model, today } = useApp();
  const [period, setPeriod] = useState(periodOf(today));
  const r = useMemo(() => buildReport(model, period), [model, period]);

  const flowRows: { k: string; a: number; p: number; bold?: boolean; sign?: string }[] = [
    { k: 'Đầu kỳ (số dư chuyển sang)', a: r.actual.open, p: r.plan.open },
    { k: '+ Thu nhập', a: r.actual.income, p: r.plan.income },
    { k: '+ Vay', a: r.actual.loan, p: r.plan.loan },
    { k: '+ Rút tiết kiệm', a: r.actual.withdraw, p: r.plan.withdraw },
    { k: '− Chi cố định', a: r.actual.fixed, p: r.plan.fixed },
    { k: '− Chi linh động', a: r.actual.flex, p: r.plan.flex },
    { k: '− Trả nợ', a: r.actual.repay, p: r.plan.repay },
    { k: '− Gửi tiết kiệm', a: r.actual.deposit, p: r.plan.deposit },
    { k: 'Số dư cuối kỳ (sổ sách)', a: r.actual.close, p: r.plan.close, bold: true },
    { k: 'Kết quả kỳ (thu − chi − trả nợ)', a: r.actual.result, p: r.plan.result, bold: true },
  ];

  const rankCols: Col<RankRow>[] = [
    { key: 'i', header: '#', num: true, render: (_r, i) => i + 1 },
    { key: 'n', header: 'Danh mục', sticky: true, render: (x) => <b>{x.name}</b>, style: (x) => ({ background: mixWhite(x.color, 0.8) }) },
    { key: 's', header: 'Đã chi', num: true, render: (x) => fmt(x.spent) },
    { key: 'b', header: 'Ngân sách', num: true, render: (x) => fmt(x.budget) },
    { key: 'r', header: 'Còn lại', num: true, render: (x) => <Money v={x.remaining} /> },
    { key: 'p', header: '% ngân sách', num: true, render: (x) => fmtPct(x.pct) },
    { key: 'sh', header: 'Tỷ trọng', num: true, render: (x) => fmtPct(x.share) },
    { key: 't', header: 'Tình trạng', render: (x) => x.status, className: (x) => rankClass(x.status) },
  ];

  const maxBy: Record<number, number> = {};
  for (const o of SPEND_ORDERS) maxBy[o] = Math.max(0, ...r.daily.map((d) => (d.flex[o] ?? d.fixed[o] ?? 0)));
  const dayCols: Col<DayRow>[] = [
    { key: 'd', header: 'Ngày', sticky: true, render: (d) => fmtDM(d.date) },
    { key: 'w', header: 'Thứ', render: (d) => WEEKDAY_LABEL[d.weekday] },
    ...SPEND_ORDERS.map((o): Col<DayRow> => ({
      key: `c${o}`, header: shortCat(model.name(o)), num: true,
      render: (d) => fmt(d.flex[o] ?? d.fixed[o] ?? 0),
      style: (d) => ({ background: scaleBg(model.color(o), d.flex[o] ?? d.fixed[o] ?? 0, maxBy[o]) }),
    })),
    { key: 'ft', header: 'Linh động', num: true, render: (d) => <b>{fmt(d.flexTotal)}</b> },
    { key: 'fp', header: '% LĐ luỹ kế', num: true, render: (d) => (d.flexCumPct === null ? '' : fmtPct(d.flexCumPct)) },
    { key: 'xp', header: '% CĐ luỹ kế', num: true, render: (d) => (d.fixedCumPct === null ? '' : fmtPct(d.fixedCumPct)) },
  ];

  const evCols: Col<EventRow>[] = [
    { key: 'd', header: 'Ngày', sticky: true, render: (e) => fmtDate(e.date) },
    { key: 'e', header: 'Sự kiện', render: (e) => e.event },
    { key: 's', header: 'Trạng thái', render: (e) => e.status, className: (e) => (e.soon ? 'warn' : '') },
  ];

  return (
    <>
      <PageTitle
        title="Báo cáo kỳ"
        sub={`${fmtDate(r.start)} – ${fmtDate(r.end)} · ${r.days} ngày${r.state === 'future' ? ' · chưa bắt đầu' : r.state === 'current' ? ' · đang diễn ra' : ''}`}
        right={<PeriodNav label={periodLabel(period)} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />

      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
        {r.kpis.map((k) => (
          <Stat
            key={k.key} label={k.title} value={<Money v={k.main} />}
            sub={k.key === 'close' ? (k.subAmount !== undefined ? `Thực tế: ${fmt(k.subAmount)}` : 'Chưa chốt') : `KH: ${fmt(k.subAmount)}`}
          />
        ))}
      </div>

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <Card title="Dòng tiền: thực tế và kế hoạch">
          <DataTable
            rows={flowRows} rowKey={(x) => x.k}
            rowClass={(x) => (x.bold ? 'total' : '')}
            cols={[
              { key: 'k', header: 'Khoản', sticky: true, render: (x) => x.k },
              { key: 'a', header: 'Thực tế', num: true, render: (x) => <Money v={x.a} /> },
              { key: 'p', header: 'Kế hoạch', num: true, render: (x) => <Money v={x.p} /> },
            ]}
          />
        </Card>
        <Card><Waterfall steps={r.waterfall} /></Card>
      </div>

      <Card title="Chi theo danh mục (xếp theo đã chi)" className="mb-3">
        <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
          <DataTable
            cols={rankCols} rows={r.ranking} rowKey={(x) => x.name}
            footer={
              <>
                <TotalTr row={r.totalSpend} />
                <TotalTr row={r.repayRow} plain />
                <TotalTr row={r.totalAll} />
              </>
            }
          />
          <RankedBudgetBars rows={r.ranking} />
        </div>
      </Card>

      <Card title="Quỹ đã dùng" className="mb-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {r.funds.map((f) => <FundDonut key={f.key} fund={f} />)}
        </div>
        <p className="mt-1 text-xs text-[#7f7f7f]">Tô màu = đã dùng · đỏ = vượt · nét đứt = còn lại. Dịp đặc biệt tính theo quỹ cộng dồn.</p>
      </Card>

      <div className="mb-3 grid gap-3 lg:grid-cols-2">
        <Card><ParetoDaily title="Linh động theo ngày (Pareto)" days={r.daily} orders={FLEX_ORDERS} kind="flex" model={model} /></Card>
        <Card><ParetoDaily title="Cố định theo ngày (Pareto)" days={r.daily} orders={FIXED_ORDERS} kind="fixed" model={model} /></Card>
      </div>

      <Card title="Số liệu theo ngày" className="mb-3">
        <DataTable
          cols={dayCols} rows={r.daily} rowKey={(d) => d.date} maxHeight="60vh"
          rowStyle={(d) => (d.isToday ? { background: '#fff1c2' } : d.weekday === 0 || d.weekday === 6 ? { background: '#efefef' } : undefined)}
        />
      </Card>

      <Card title="Sự kiện trong kỳ">
        {r.events.length ? <DataTable cols={evCols} rows={r.events} rowKey={(e) => e.date + e.event} /> : <p className="text-sm text-[#7f7f7f]">Không có sự kiện nào trong kỳ.</p>}
      </Card>
    </>
  );
}

function TotalTr({ row, plain }: { row: { name: string; spent: number; budget: number; remaining: number; pct: number | null; share: number | null }; plain?: boolean }) {
  return (
    <tr className={plain ? '' : 'total'}>
      <td />
      <td className="sticky-col">{plain ? <b>{row.name}</b> : row.name}</td>
      <td className="num">{fmt(row.spent)}</td>
      <td className="num">{fmt(row.budget)}</td>
      <td className="num"><Money v={row.remaining} /></td>
      <td className="num">{fmtPct(row.pct)}</td>
      <td className="num">{row.share === null ? '' : fmtPct(row.share)}</td>
      <td />
    </tr>
  );
}

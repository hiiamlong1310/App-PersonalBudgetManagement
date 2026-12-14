'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRightLeft, CalendarRange, ChartBar, CircleDollarSign, Landmark, PiggyBank, TableProperties, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { FundDonut } from '@/components/charts/FundDonut';
import { ParetoDaily } from '@/components/charts/ParetoDaily';
import { RankedBudgetBars } from '@/components/charts/RankedBudgetBars';
import { Waterfall } from '@/components/charts/Waterfall';
import { DataTable, type Col } from '@/components/table/DataTable';
import { Reveal, RowList, TotalRow } from '@/components/table/RowList';
import { usePhone } from '@/lib/useMedia';
import { Card, Money, PageTitle, PeriodNav, Pill, Stat, Swap, type IconType } from '@/components/ui';
import { FIXED_ORDERS, FLEX_ORDERS, SPEND_ORDERS } from '@/lib/domain/categories';
import { mixWhite, scaleBg } from '@/lib/domain/colorScale';
import type { Tone } from '@/lib/domain/tone';
import { fmtDate, fmtDM, WEEKDAY_LABEL } from '@/lib/domain/dates';
import { addPeriods, periodLabel, periodOf } from '@/lib/domain/period';
import { buildReport, type DayRow, type EventRow, type RankRow } from '@/lib/domain/report';
import { fmt, fmtPct } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { t } from '@/lib/i18n';

const rankTone = (s: string) => (s === 'Vượt ngân sách' ? 'bad' : s === 'Sắp hết' ? 'warn' : undefined);
const shortCat = (n: string) => n.split(' & ')[0];
const KPI_ICON: Record<string, IconType> = { income: TrendingUp, spend: TrendingDown, repay: Landmark, saving: PiggyBank, close: Wallet };
/** Xanh: thu nhập, tiết kiệm. Đỏ: chi tiêu, trả nợ. Số dư: trung tính. */
const KPI_TONE: Record<string, Tone | 'signed' | undefined> = { income: 'in', spend: 'out', repay: 'out', saving: 'signed' };

export default function ReportPage() {
  const { model, today } = useApp();
  const [period, setPeriod] = useState(periodOf(today));
  const r = useMemo(() => buildReport(model, period), [model, period]);
  const phone = usePhone();

  const flowRows: { k: string; a: number; p: number; bold?: boolean; tone?: Tone | 'signed' }[] = [
    { k: 'Đầu kỳ (số dư chuyển sang)', a: r.actual.open, p: r.plan.open },
    { k: '+ Thu nhập', a: r.actual.income, p: r.plan.income, tone: 'in' },
    { k: '+ Vay', a: r.actual.loan, p: r.plan.loan, tone: 'in' },
    { k: '+ Rút tiết kiệm', a: r.actual.withdraw, p: r.plan.withdraw, tone: 'in' },
    { k: '− Chi cố định', a: r.actual.fixed, p: r.plan.fixed, tone: 'out' },
    { k: '− Chi linh động', a: r.actual.flex, p: r.plan.flex, tone: 'out' },
    { k: '− Trả nợ', a: r.actual.repay, p: r.plan.repay, tone: 'out' },
    { k: '− Gửi tiết kiệm', a: r.actual.deposit, p: r.plan.deposit, tone: 'in' },
    { k: 'Số dư cuối kỳ (sổ sách)', a: r.actual.close, p: r.plan.close, bold: true },
    { k: 'Kết quả kỳ (thu − chi − trả nợ)', a: r.actual.result, p: r.plan.result, bold: true, tone: 'signed' },
  ];

  const rankCols: Col<RankRow>[] = [
    { key: 'i', header: '#', num: true, render: (_r, i) => <span className="text-faint">{i + 1}</span> },
    {
      key: 'n', header: t('Danh mục'), sticky: true,
      render: (x) => <span className="inline-flex items-center gap-2 font-semibold"><i className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />{x.name}</span>,
      style: (x) => ({ background: mixWhite(x.color, 0.86) }),
    },
    { key: 's', header: t('Đã chi'), num: true, render: (x) => <b><Money v={x.spent} tone="out" /></b> },
    { key: 'b', header: t('Ngân sách'), num: true, render: (x) => fmt(x.budget) },
    { key: 'r', header: t('Còn lại'), num: true, render: (x) => <Money v={x.remaining} /> },
    { key: 'p', header: t('% ngân sách'), num: true, render: (x) => fmtPct(x.pct) },
    { key: 'sh', header: t('Tỷ trọng'), num: true, render: (x) => fmtPct(x.share) },
    { key: 't', header: t('Tình trạng'), render: (x) => <Pill tone={rankTone(x.status)}>{t(x.status)}</Pill> },
  ];

  const maxBy: Record<number, number> = {};
  for (const o of SPEND_ORDERS) maxBy[o] = Math.max(0, ...r.daily.map((d) => (d.flex[o] ?? d.fixed[o] ?? 0)));
  const dayCols: Col<DayRow>[] = [
    { key: 'd', header: t('Ngày'), sticky: true, render: (d) => <b>{fmtDM(d.date)}</b> },
    { key: 'w', header: t('Thứ'), render: (d) => <span className="text-muted">{t(WEEKDAY_LABEL[d.weekday])}</span> },
    ...SPEND_ORDERS.map((o): Col<DayRow> => ({
      key: `c${o}`, header: shortCat(model.name(o)), num: true,
      render: (d) => fmt(d.flex[o] ?? d.fixed[o] ?? 0),
      style: (d) => {
        const v = d.flex[o] ?? d.fixed[o] ?? 0;
        return v > 0 ? { background: scaleBg(model.color(o), v, maxBy[o]) } : undefined;
      },
    })),
    { key: 'ft', header: t('Linh động'), num: true, render: (d) => <b><Money v={d.flexTotal} tone="out" /></b> },
    { key: 'fp', header: t('% LĐ luỹ kế'), num: true, render: (d) => (d.flexCumPct === null ? '' : fmtPct(d.flexCumPct)) },
    { key: 'xp', header: t('% CĐ luỹ kế'), num: true, render: (d) => (d.fixedCumPct === null ? '' : fmtPct(d.fixedCumPct)) },
  ];

  const evCols: Col<EventRow>[] = [
    { key: 'd', header: t('Ngày'), sticky: true, render: (e) => fmtDate(e.date) },
    { key: 'e', header: t('Sự kiện'), render: (e) => e.event },
    { key: 's', header: t('Trạng thái'), render: (e) => <Pill tone={e.soon ? 'warn' : undefined}>{t(e.status)}</Pill> },
  ];

  return (
    <>
      <PageTitle
        title={t('Báo cáo kỳ')}
        sub={`${fmtDate(r.start)} – ${fmtDate(r.end)} · ${t('{n} ngày', { n: r.days })}${r.state === 'future' ? ` · ${t('chưa bắt đầu')}` : r.state === 'current' ? ` · ${t('đang diễn ra')}` : ''}`}
        right={<PeriodNav label={t(periodLabel(period))} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />

      <Swap k={period}>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {r.kpis.map((k, i) => (
            <Stat
              key={k.key} icon={KPI_ICON[k.key] ?? Wallet} label={t(k.title)} value={<Money v={k.main} tone={KPI_TONE[k.key]} />}
              money={KPI_TONE[k.key] === 'out' ? 'out' : KPI_TONE[k.key] ? 'in' : undefined}
              className={i === r.kpis.length - 1 && r.kpis.length % 2 === 1 ? 'col-span-2 md:col-span-1' : ''}
              sub={k.key === 'close' ? (k.subAmount !== undefined ? t('Thực tế: {x}', { x: fmt(k.subAmount) }) : t('Chưa chốt')) : t('KH: {x}', { x: fmt(k.subAmount) })}
            />
          ))}
        </div>

        <div className="mb-4 grid gap-4 lg:grid-cols-2">
          <Card title={t('Dòng tiền: thực tế và kế hoạch')} icon={ArrowRightLeft}>
            {phone ? (
              <RowList
                flat rows={flowRows} rowKey={(x) => x.k}
                rowClass={(x) => (x.bold ? 'bg-[var(--total-bg)]' : undefined)}
                title={(x) => (x.bold ? <b>{t(x.k)}</b> : t(x.k))}
                value={(x) => <Money v={x.a} tone={x.tone} />}
                valueSub={(x) => t('KH: {x}', { x: fmt(x.p) })}
              />
            ) : (
            <DataTable
              rows={flowRows} rowKey={(x) => x.k}
              rowClass={(x) => (x.bold ? 'total' : '')}
              cols={[
                { key: 'k', header: t('Khoản'), sticky: true, render: (x) => t(x.k) },
                { key: 'a', header: t('Thực tế'), num: true, render: (x) => <Money v={x.a} tone={x.tone} /> },
                { key: 'p', header: t('Kế hoạch'), num: true, render: (x) => <Money v={x.p} tone={x.tone} /> },
              ]}
            />
            )}
          </Card>
          <Card><Waterfall steps={r.waterfall} /></Card>
        </div>

        <Card title={t('Chi theo danh mục (xếp theo đã chi)')} icon={ChartBar} className="mb-4">
          <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
            {phone ? (
              <RowList
                flat rows={r.ranking} rowKey={(x) => x.name} accent={(x) => x.color}
                title={(x, i) => `${i + 1}. ${x.name}`}
                sub={(x) => <span className="inline-flex flex-wrap items-center gap-1.5"><Pill tone={rankTone(x.status)}>{t(x.status)}</Pill>{fmtPct(x.pct)} {t('ngân sách')}</span>}
                value={(x) => <Money v={x.spent} tone="out" />}
                valueSub={(x) => `/ ${fmt(x.budget)}`}
                details={(x) => [[t('Ngân sách'), fmt(x.budget)], [t('Còn lại'), <Money key="r" v={x.remaining} />], [t('% ngân sách'), fmtPct(x.pct)], [t('Tỷ trọng'), fmtPct(x.share)]]}
                footer={[r.totalSpend, r.repayRow, r.totalAll].map((row, i) => (
                  <TotalRow key={row.name} strong={i !== 1} label={t(row.name)} value={<Money v={row.spent} tone="out" />} valueSub={`/ ${fmt(row.budget)} · ${t('còn')} ${fmt(row.remaining)}`} />
                ))}
              />
            ) : (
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
            )}
            <Reveal phone={phone} label={t('biểu đồ so với ngân sách')}><RankedBudgetBars rows={r.ranking} /></Reveal>
          </div>
        </Card>

        <Card title={t('Quỹ đã dùng')} icon={CircleDollarSign} className="mb-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {r.funds.map((f) => <FundDonut key={f.key} fund={f} />)}
          </div>
          <p className="mt-3 text-[12.5px] text-faint">{t('Tô màu = đã dùng · đỏ = vượt · nét đứt = còn lại. Dịp đặc biệt tính theo quỹ cộng dồn. Số ở giữa = % đã chi so với ngân sách.')}</p>
        </Card>

        <div className="mb-4">
          <Reveal phone={phone} label={t('biểu đồ chi theo ngày (Pareto)')}>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card><ParetoDaily title={t('Linh động theo ngày (Pareto)')} days={r.daily} orders={FLEX_ORDERS} kind="flex" model={model} /></Card>
              <Card><ParetoDaily title={t('Cố định theo ngày (Pareto)')} days={r.daily} orders={FIXED_ORDERS} kind="fixed" model={model} /></Card>
            </div>
          </Reveal>
        </div>

        <Card title={t('Số liệu theo ngày')} icon={TableProperties} className="mb-4">
          {phone ? (
            <Reveal phone label={t('số liệu từng ngày')}>
              <RowList
                flat rows={r.daily} rowKey={(d) => d.date}
                rowClass={(d) => (d.isToday ? 'bg-[var(--row-today)]' : undefined)}
                title={(d) => `${t(WEEKDAY_LABEL[d.weekday])}, ${fmtDM(d.date)}`}
                sub={(d) => (d.flexCumPct === null ? '' : `${t('% LĐ luỹ kế')}: ${fmtPct(d.flexCumPct)}`)}
                value={(d) => <Money v={d.flexTotal} tone="out" />} valueSub={() => t('Linh động')}
                details={(d) => {
                  const items = SPEND_ORDERS.map((o) => [o, d.flex[o] ?? d.fixed[o] ?? 0] as const).filter(([, v]) => v > 0);
                  return [
                    ...items.map(([o, v]): [string, ReactNode] => [model.name(o), <Money key={o} v={v} tone="out" />]),
                    ...(d.fixedCumPct === null ? [] : [[t('% CĐ luỹ kế'), fmtPct(d.fixedCumPct)] as [string, ReactNode]]),
                  ];
                }}
              />
            </Reveal>
          ) : (
          <DataTable
            cols={dayCols} rows={r.daily} rowKey={(d) => d.date} maxHeight="60vh"
            rowClass={(d) => (d.isToday ? 'is-today' : d.weekday === 0 || d.weekday === 6 ? 'is-weekend' : undefined)}
          />
          )}
        </Card>

        <Card title={t('Sự kiện trong kỳ')} icon={CalendarRange}>
          {r.events.length ? (phone ? (
            <RowList flat rows={r.events} rowKey={(e) => e.date + e.event} title={(e) => e.event} sub={(e) => fmtDate(e.date)} value={(e) => <Pill tone={e.soon ? 'warn' : undefined}>{t(e.status)}</Pill>} />
          ) : <DataTable cols={evCols} rows={r.events} rowKey={(e) => e.date + e.event} />) : <p className="py-2 text-[14px] text-faint">{t('Không có sự kiện nào trong kỳ.')}</p>}
        </Card>
      </Swap>
    </>
  );
}

function TotalTr({ row, plain }: { row: { name: string; spent: number; budget: number; remaining: number; pct: number | null; share: number | null }; plain?: boolean }) {
  return (
    <tr className={plain ? '' : 'total'}>
      <td />
      <td className="sticky-col">{plain ? <b>{t(row.name)}</b> : t(row.name)}</td>
      <td className="num"><Money v={row.spent} tone="out" /></td>
      <td className="num">{fmt(row.budget)}</td>
      <td className="num"><Money v={row.remaining} /></td>
      <td className="num">{fmtPct(row.pct)}</td>
      <td className="num">{row.share === null ? '' : fmtPct(row.share)}</td>
      <td />
    </tr>
  );
}

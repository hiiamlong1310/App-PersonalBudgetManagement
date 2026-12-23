'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRightLeft, ChevronRight, Table2 } from 'lucide-react';
import { InOutHistory, type HistKey } from '@/components/InOutHistory';
import { BalanceForm, DebtCard, type BalanceEdit } from '@/components/DebtCard';
import { OwnMoneyCard } from '@/components/OwnMoneyCard';
import { ParetoDaily, type DailySel, type Range } from '@/components/charts/ParetoDaily';
import { Waterfall } from '@/components/charts/Waterfall';
import { DataTable, type Col } from '@/components/table/DataTable';
import { RowList } from '@/components/table/RowList';
import { Card, IconAction, Modal, Money, PageTitle, PeriodNav, Swap } from '@/components/ui';
import { COLORS, SPEND_ORDERS } from '@/lib/domain/categories';
import { mixWhite, scaleBg } from '@/lib/domain/colorScale';
import { fmtDM, WEEKDAY_LABEL } from '@/lib/domain/dates';
import { buildDebt } from '@/lib/domain/debt';
import { buildOwn } from '@/lib/domain/own';
import { addPeriods, periodLabel, periodOf } from '@/lib/domain/period';
import { buildReport, type DayRow } from '@/lib/domain/report';
import type { Tone } from '@/lib/domain/tone';
import { fmt, fmtK } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';
import { cn, t } from '@/lib/i18n';

const shortCat = (n: string) => n.split(' & ')[0];

/** Một dòng của bảng Thực tế – Kế hoạch. `good`: 1 = cao hơn kế hoạch là tốt (thu, tiết kiệm), −1 = thấp hơn là tốt (chi), 0 = không tô màu. */
interface FlowRow { k: string; hk?: HistKey; short?: string; a: number; p: number; color: string; good: 1 | -1 | 0; bold?: boolean; tone?: Tone | 'signed'; /** Phần chênh không tính là vượt (trả khoản vay ngay trong kỳ). */ free?: number }

export default function ReportPage() {
  const { model, today } = useApp();
  const [period, setPeriod] = useState(periodOf(today));
  const [range, setRange] = useState<Range>('7');
  const [sel, setSel] = useState<DailySel>('flex');
  const [flowOpen, setFlowOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState(false);
  const [hist, setHist] = useState<HistKey | null>(null);
  const [edit, setEdit] = useState<BalanceEdit | null>(null);
  const r = useMemo(() => buildReport(model, period), [model, period]);
  const own = useMemo(() => buildOwn(model, period), [model, period]);
  const ends = useMemo(() => new Map(own.days.flatMap((d) => (d.own === null ? [] : [[d.date, d.own] as const]))), [own]);
  const debt = useMemo(() => buildDebt(model), [model]);
  const phone = usePhone();

  const flowRows: FlowRow[] = [
    { k: 'Đầu kỳ (số dư chuyển sang)', short: 'Đầu kỳ', a: r.actual.open, p: r.plan.open, color: COLORS.balance, good: 0 },
    { k: '+ Thu nhập', hk: 'income', a: r.actual.income, p: r.plan.income, color: COLORS.income, good: 1, tone: 'in' },
    { k: '+ Vay', hk: 'loan', a: r.actual.loan, p: r.plan.loan, color: COLORS.loan, good: 0, tone: 'loan' },
    { k: '+ Rút tiết kiệm', hk: 'withdraw', a: r.actual.withdraw, p: r.plan.withdraw, color: COLORS.saving, good: 0, tone: 'in' },
    ...(r.actual.holdIn ? [{ k: '+ Nhận giữ hộ', hk: 'holdIn', a: r.actual.holdIn, p: 0, color: COLORS.hold, good: 0, tone: 'loan' } satisfies FlowRow] : []),
    { k: '− Chi cố định', hk: 'fixed', a: r.actual.fixed, p: r.plan.fixed, color: COLORS.fixed, good: -1, tone: 'out' },
    { k: '− Chi linh động', hk: 'flex', a: r.actual.flex, p: r.plan.flex, color: COLORS.flex, good: -1, tone: 'out' },
    { k: '− Trả nợ', hk: 'repay', a: r.actual.repay, p: r.plan.repay, color: COLORS.debt, good: -1, tone: 'out', free: r.actual.loanBack },
    { k: '− Gửi tiết kiệm', hk: 'deposit', a: r.actual.deposit, p: r.plan.deposit, color: COLORS.saving, good: 1, tone: 'save' },
    ...(r.actual.holdOut ? [{ k: '− Trả giữ hộ', hk: 'holdOut', a: r.actual.holdOut, p: 0, color: COLORS.hold, good: 0, tone: 'out' } satisfies FlowRow] : []),
    { k: 'Số dư cuối kỳ (sổ sách)', short: 'Số dư cuối kỳ', a: r.actual.close, p: r.plan.close, color: COLORS.balance, good: 0, bold: true },
    { k: 'Kết quả kỳ (thu − chi − trả nợ)', short: 'Kết quả kỳ', a: r.actual.result, p: r.plan.result, color: COLORS.income, good: 1, bold: true, tone: 'signed' },
  ];
  /** Gap = Thực tế − Kế hoạch; xanh = đúng hướng tốt, đỏ = ngược lại. */
  const gap = (x: FlowRow) => {
    const g = x.a - x.p;
    if (g === 0) return <span className="text-faint">–</span>;
    const judged = g - (x.free ?? 0);
    const cls = x.good === 0 || (judged <= 0 && g > 0) ? 'text-ink-2' : g * x.good > 0 ? 'amt-in' : 'amt-out';
    return <span className={`amt font-semibold ${cls}`} data-gap={x.k}>{g > 0 ? '+' : '−'}{fmt(Math.abs(g))}</span>;
  };
  const nameCol: Col<FlowRow> = {
    key: 'k', header: t('Khoản'), sticky: true,
    render: (x) => <span className={x.bold ? 'font-bold' : 'font-semibold'}>{t(phone && x.short ? x.short : x.k)}</span>,
    style: (x) => (x.bold ? undefined : { background: mixWhite(x.color, 0.86) }),
  };
  const gapCol: Col<FlowRow> = { key: 'g', header: <span title={t('Thực tế − Kế hoạch')}>Gap</span>, num: true, render: gap };
  // Điện thoại: Thực tế và Kế hoạch xếp chồng trong một cột để cả 3 cột vừa màn hình ~330px
  const flowCols: Col<FlowRow>[] = phone
    ? [
      nameCol,
      {
        key: 'ap', num: true, header: <>{t('Thực tế')}<span className="block font-normal text-faint">/ {t('Kế hoạch')}</span></>,
        render: (x) => (<><Money v={x.a} tone={x.tone} /><span className="amt block text-[11px] font-normal text-faint">{fmt(x.p, '–')}</span></>),
      },
      gapCol,
    ]
    : [
      nameCol,
      { key: 'a', header: t('Thực tế'), num: true, render: (x) => <Money v={x.a} tone={x.tone} /> },
      { key: 'p', header: t('Kế hoạch'), num: true, render: (x) => <Money v={x.p} tone={x.tone} /> },
      gapCol,
    ];

  const maxBy: Record<number, number> = {};
  for (const o of SPEND_ORDERS) maxBy[o] = Math.max(0, ...r.daily.map((d) => (d.flex[o] ?? d.fixed[o] ?? 0)));
  const dayCols: Col<DayRow>[] = [
    { key: 'd', header: t('Ngày'), sticky: true, render: (d) => <b>{fmtDM(d.date)}</b> },
    { key: 'w', header: t('Thứ'), render: (d) => <span className="text-muted">{t(WEEKDAY_LABEL[d.weekday])}</span> },
    ...SPEND_ORDERS.map((o): Col<DayRow> => ({
      key: `c${o}`, header: shortCat(model.label(o)), num: true,
      render: (d) => { const v = d.flex[o] ?? d.fixed[o] ?? 0; return v > 0 ? <button type="button" data-day-cat={o} onClick={() => setHist(`c${o}`)} aria-label={t('Xem lịch sử {n} theo ngày', { n: model.label(o) })} className="amt cursor-pointer rounded px-1 underline decoration-slate-400/60 decoration-dotted underline-offset-2 hover:bg-white/60">{fmt(v)}</button> : fmt(v); },
      style: (d) => {
        const v = d.flex[o] ?? d.fixed[o] ?? 0;
        return v > 0 ? { background: scaleBg(model.color(o), v, maxBy[o]) } : undefined;
      },
    })),
  ];

  const navSub = `${fmtDM(r.start)} – ${fmtDM(r.end)}${r.state === 'future' ? ` · ${t('chưa bắt đầu')}` : ''}`;
  const tableBtn = (label: string, onClick: () => void, attr: string): ReactNode => (
    <IconAction label={label} kind="tint" onClick={onClick} {...{ [attr]: '' }}><Table2 size={19} aria-hidden="true" /></IconAction>
  );

  // Phần thân (biểu đồ) chỉ dựng lại khi dữ liệu/lựa chọn đổi: mở/đóng cửa sổ nổi không được kéo theo dựng lại cả biểu đồ (máy yếu đơ cả giây, cửa sổ kẹt giữa chừng)
  const bodyView = useMemo(() => (
  <Swap k={period}>
    {/* 1. Còn bao nhiêu tiền của mình tới ngày lương (kỳ đã qua: đường số dư của kỳ) */}
    <OwnMoneyCard o={own} onAll={() => setHist('all')} onFlex={() => setHist('flex')} />

    {/* 2. Nợ và tích luỹ: tính từ hôm nay nên chỉ hiện ở kỳ hiện tại */}
    {r.state === 'current' && <DebtCard v={debt} today={today} onEdit={setEdit} onRepay={() => setHist('repay')} />}

    {/* 3. Dòng tiền: thực tế và kế hoạch (bảng nằm trong nút) */}
    <Card
      className="mb-3" icon={ArrowRightLeft} title={t('Dòng tiền: thực tế và kế hoạch')}
      right={tableBtn(t('Thực tế vs. kế hoạch'), () => setFlowOpen(true), 'data-flow-table-btn')}
    >
      <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-white/60 px-3 py-2 ring-1 ring-slate-900/[.05]">
        <span className="min-w-0 text-[13px] font-medium leading-tight text-muted">{t('Kết quả kỳ')} <span className="block whitespace-nowrap text-[11.5px] font-normal text-faint sm:inline sm:text-[13px] sm:font-medium sm:text-muted">({t('thu − chi − trả nợ')})</span>
          {r.actual.loanBack > 0 && <span className="block text-[11.5px] font-normal text-faint" data-k="loan-back">{t('không tính {x} vay rồi trả ngay trong kỳ', { x: fmtK(r.actual.loanBack) })}</span>}
        </span>
        <span className="font-display text-[16px] font-bold" data-k="result"><Money v={r.actual.result} tone="signed" zero="0" /></span>
      </div>
      <Waterfall steps={r.waterfall} onPick={setHist} />
    </Card>

    {/* 4. Chi theo ngày: chọn danh mục; bảng số liệu nằm trong nút */}
    <Card className="mb-3">
      <ParetoDaily days={r.daily} model={model} period={period} range={range} onRange={setRange} sel={sel} onSel={setSel} onTable={() => setDayOpen(true)} onHist={setHist} />
    </Card>
  </Swap>
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [r, own, debt, model, today, period, range, sel, phone]);

  return (
    <>
      <PageTitle
        title={t('Báo cáo kỳ')}
        right={<PeriodNav label={t(periodLabel(period))} sub={navSub} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />

      {bodyView}

      {/* Cửa sổ nổi nằm ngoài khối Swap (transform sẽ nhốt phần tử fixed) */}
      <Modal open={flowOpen} onClose={() => setFlowOpen(false)} wide title={t('Dòng tiền: thực tế và kế hoạch')}>
        <p className="mb-2.5 text-[13px] leading-snug text-muted">{t('Gap = Thực tế − Kế hoạch. Xanh: đúng hướng tốt (thu nhiều hơn, chi ít hơn kế hoạch); đỏ: ngược lại.')}</p>
        <div data-flow-table="">
          <DataTable compact flat={false} rows={flowRows} rowKey={(x) => x.k} rowClass={(x) => (x.bold ? 'total' : '')} cols={flowCols} onRowClick={(x) => x.hk && setHist(x.hk)} rowCan={(x) => !!x.hk} />
        </div>
      </Modal>

      <Modal open={dayOpen} onClose={() => setDayOpen(false)} wide="xl" fixedHeight title={phone ? t('Số liệu theo ngày') : `${t('Số liệu theo ngày')} · ${t(periodLabel(period))}`}>
        <div data-day-table="">
          {phone ? (
            <RowList
              flat rows={r.daily} rowKey={(d) => d.date}
              rowClass={(d) => (d.isToday ? 'bg-[var(--row-today)]' : undefined)}
              title={(d) => `${t(WEEKDAY_LABEL[d.weekday])}, ${fmtDM(d.date)}`}
              value={(d) => <Money v={d.flexTotal + d.fixedTotal} tone="out" />}
              sub={(d) => { const all = SPEND_ORDERS.map((o) => [o, d.flex[o] ?? d.fixed[o] ?? 0] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]); if (!all.length) return null; const s = all.slice(0, 2).map(([o, v]) => `${model.label(o)} ${fmtK(v)}`).join(' · ') + (all.length > 2 ? ` +${all.length - 2}` : ''); return <span className="block truncate">{s}</span>; }}
              details={(d) => SPEND_ORDERS
                .map((o) => [o, d.flex[o] ?? d.fixed[o] ?? 0] as const)
                .filter(([, v]) => v > 0)
                .map(([o, v]): [ReactNode, ReactNode] => [<button key={o} type="button" data-day-cat={o} onClick={() => setHist(`c${o}`)} aria-label={t('Xem lịch sử {n} theo ngày', { n: model.label(o) })} className="inline-flex min-h-8 cursor-pointer items-center gap-0.5 text-left font-medium text-ink underline decoration-slate-400/60 decoration-dotted underline-offset-2">{model.label(o)}<ChevronRight size={13} aria-hidden="true" className="text-faint" /></button>, <Money key={`m${o}`} v={v} tone="out" />])}
            />
          ) : (
            <DataTable
              cols={dayCols} rows={r.daily} rowKey={(d) => d.date}
              rowClass={(d) => (d.isToday ? 'is-today' : d.weekday === 0 || d.weekday === 6 ? 'is-weekend' : undefined)}
            />
          )}
        </div>
      </Modal>

      <InOutHistory open={hist} onClose={() => setHist(null)} model={model} from={r.start} to={r.end} today={today} ends={ends} />
      <BalanceForm edit={edit} onClose={() => setEdit(null)} />
    </>
  );
}

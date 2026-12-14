'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { ActualStack, ActualVsPlan } from '@/components/charts/YearCharts';
import { Card, Money, PageTitle, PeriodNav, Swap } from '@/components/ui';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, GROUP_COLOR, INCOME_ORDERS, ROLE } from '@/lib/domain/categories';
import { groupRowBg, groupRowText } from '@/lib/domain/colorScale';
import { addPeriods, periodLabel, periodOf } from '@/lib/domain/period';
import { buildYearSummary, type YearCol } from '@/lib/domain/yearSummary';
import { fmt } from '@/lib/format';
import { useApp } from '@/lib/storage/store';

const LABEL_CELL = 'sticky-col min-w-[10.5rem] max-w-[10.5rem] whitespace-normal! leading-snug md:min-w-[16rem] md:max-w-none md:whitespace-nowrap!';

type Spec =
  | { t: 'group'; label: string; color: string }
  | { t: 'row'; label: string; get: (c: YearCol) => ReactNode; total?: ReactNode; strong?: boolean; always?: boolean; warnIf?: (c: YearCol) => boolean };

export default function YearPage() {
  const { model, data, today } = useApp();
  const first = data.settings.first_period;
  const [year, setYear] = useState(() => {
    const cur = periodOf(today);
    let y = 0;
    while (addPeriods(first, (y + 1) * 12) <= cur) y++;
    return y;
  });
  const start = addPeriods(first, year * 12);
  const sum = useMemo(() => buildYearSummary(model, start), [model, start]);
  const T = sum.total;
  const cat = (o: number): Spec => ({ t: 'row', label: model.name(o), get: (c) => fmt(c.byOrder[o]), total: fmt(T.byOrder[o]) });
  const lastP = sum.columns[sum.columns.length - 1].period;
  const curP = periodOf(today);

  const specs: Spec[] = [
    { t: 'group', label: 'THU NHẬP', color: GROUP_COLOR['Thu nhập'] },
    ...INCOME_ORDERS.map(cat),
    { t: 'row', label: 'Tổng thu nhập', get: (c) => fmt(c.income), total: fmt(T.income), strong: true },
    { t: 'group', label: 'CHI CỐ ĐỊNH', color: GROUP_COLOR['Cố định'] },
    ...FIXED_ORDERS.map(cat),
    { t: 'row', label: 'Tổng chi cố định', get: (c) => fmt(c.fixed), total: fmt(T.fixed), strong: true },
    { t: 'group', label: 'CHI LINH ĐỘNG', color: GROUP_COLOR['Linh động'] },
    ...FLEX_ORDERS.map(cat),
    { t: 'row', label: 'Tổng chi linh động', get: (c) => fmt(c.flex), total: fmt(T.flex), strong: true },
    { t: 'group', label: 'NỢ', color: GROUP_COLOR['Nợ'] },
    cat(ROLE.loanIn), cat(ROLE.repay),
    { t: 'group', label: 'TIẾT KIỆM', color: GROUP_COLOR['Tiết kiệm'] },
    cat(ROLE.deposit), cat(ROLE.withdraw),
    { t: 'group', label: 'TỔNG KẾT', color: COLORS.balance },
    { t: 'row', label: 'Tổng chi & trả nợ (thực tế)', get: (c) => fmt(c.outTotal), total: fmt(T.outTotal), strong: true },
    { t: 'row', label: 'Kế hoạch chi & trả nợ', get: (c) => fmt(c.planOut), total: fmt(T.planOut), always: true },
    { t: 'row', label: 'Chênh lệch (kế hoạch − thực tế)', get: (c) => <Money v={c.diff} />, total: <Money v={T.diff} /> },
    { t: 'row', label: 'Kết quả kỳ (thu − chi − trả nợ)', get: (c) => <Money v={c.result} />, total: <Money v={T.result} />, strong: true },
    { t: 'row', label: 'Tiết kiệm ròng (gửi − rút)', get: (c) => <Money v={c.netSaving} />, total: <Money v={T.netSaving} /> },
    { t: 'row', label: 'Tiết kiệm kế hoạch', get: (c) => fmt(c.planSaving), total: fmt(T.planSaving), always: true },
    { t: 'row', label: 'Tiết kiệm ròng cộng dồn (thực tế)', get: (c) => fmt(c.cumActual) },
    { t: 'row', label: 'Tiết kiệm kế hoạch cộng dồn', get: (c) => fmt(c.cumPlan), always: true },
    { t: 'group', label: 'SỐ DƯ', color: COLORS.balance },
    { t: 'row', label: 'Đầu kỳ', get: (c) => fmt(c.open) },
    { t: 'row', label: 'Cuối kỳ (sổ sách)', get: (c) => <Money v={c.bookEnd} /> },
    { t: 'row', label: 'Thực tế đã chốt', get: (c) => (c.actualClose === undefined ? '' : fmt(c.actualClose)) },
    { t: 'row', label: 'Chuyển sang kỳ sau', get: (c) => fmt(c.carryOut) },
    { t: 'row', label: 'Chênh lệch chưa ghi sổ', get: (c) => (c.unbooked === undefined ? '' : <Money v={c.unbooked} zero="0" />), warnIf: (c) => c.unbooked !== undefined && c.unbooked !== 0 },
  ];

  return (
    <>
      <PageTitle
        title="Tổng hợp năm"
        sub={`${periodLabel(start)} – ${periodLabel(lastP)} · kỳ chưa bắt đầu để trống`}
        right={<PeriodNav label="Năm kế hoạch" sub={`${periodLabel(start)} – ${periodLabel(lastP)}`} onPrev={() => setYear(Math.max(0, year - 1))} onNext={() => setYear(year + 1)} />}
      />
      <Swap k={start}>
        <Card flush className="mb-4">
          <div className="tbl-wrap scroll-thin max-h-[78vh] overflow-auto overscroll-x-contain">
            <table className="tbl" style={{ minWidth: 1250 }}>
              <thead>
                <tr>
                  <th className={`${LABEL_CELL} text-left`}>Khoản mục</th>
                  {sum.columns.map((c) => <th key={c.period} className={`min-w-[6.8rem] ${c.period === curP ? '!bg-teal-50 !text-teal-900' : ''}`}>{periodLabel(c.period)}</th>)}
                  <th className="min-w-[7.5rem]">Tổng</th>
                </tr>
              </thead>
              <tbody>
                {specs.map((s, i) =>
                  s.t === 'group' ? (
                    <tr key={i} className="group">
                      <td colSpan={sum.columns.length + 2} style={{ background: groupRowBg(s.color), color: groupRowText(s.color) }}>
                        <span className="sticky left-3 inline-block">{s.label}</span>
                      </td>
                    </tr>
                  ) : (
                    <tr key={i} className={s.strong ? 'total' : ''}>
                      <td className={LABEL_CELL}>{s.label}</td>
                      {sum.columns.map((c) => (
                        <td key={c.period} className={`num ${s.warnIf?.(c) ? 'warn' : ''}`}>{c.started || s.always ? s.get(c) : ''}</td>
                      ))}
                      <td className="num font-semibold">{s.total ?? ''}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><ActualStack cols={sum.columns.filter((c) => c.started)} /></Card>
          <Card><ActualVsPlan cols={sum.columns} /></Card>
        </div>
      </Swap>
    </>
  );
}

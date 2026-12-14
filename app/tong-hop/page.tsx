'use client';
import { useMemo, type ReactNode } from 'react';
import { ActualStack, ActualVsPlan } from '@/components/charts/YearCharts';
import { GroupHead, Reveal, RowList } from '@/components/table/RowList';
import { Card, Money, PageTitle, PeriodNav, Swap } from '@/components/ui';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, GROUP_COLOR, INCOME_ORDERS, ROLE } from '@/lib/domain/categories';
import { groupRowBg, groupRowText } from '@/lib/domain/colorScale';
import { periodLabel, periodOf } from '@/lib/domain/period';
import { buildYearSummary, type YearCol } from '@/lib/domain/yearSummary';
import { toneOf, type Tone } from '@/lib/domain/tone';
import { fmt } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';
import { usePlanYear } from '@/lib/usePlanYear';
import { t } from '@/lib/i18n';

const LABEL_CELL = 'sticky-col min-w-[10.5rem] max-w-[10.5rem] whitespace-normal! leading-snug md:min-w-[16rem] md:max-w-none md:whitespace-nowrap!';

type Spec =
  | { t: 'group'; label: string; color: string }
  | { t: 'row'; label: string; raw?: boolean; tone?: Tone; get: (c: YearCol) => ReactNode; total?: ReactNode; strong?: boolean; always?: boolean; warnIf?: (c: YearCol) => boolean };
type RowSpec = Extract<Spec, { t: 'row' }>;

export default function YearPage() {
  const { model, data, today } = useApp();
  const first = data.settings.first_period;
  const phone = usePhone();
  const py = usePlanYear(first, today);
  const { year, start } = py;
  const sum = useMemo(() => buildYearSummary(model, start), [model, start]);
  const T = sum.total;
  const cat = (o: number): Spec => ({ t: 'row', label: model.name(o), raw: true, tone: toneOf(data.categories.find((x) => x.order === o)), get: (c) => fmt(c.byOrder[o]), total: fmt(T.byOrder[o]) });
  const lastP = sum.columns[sum.columns.length - 1].period;
  const curP = periodOf(today);

  const specs: Spec[] = [
    { t: 'group', label: 'THU NHẬP', color: GROUP_COLOR['Thu nhập'] },
    ...INCOME_ORDERS.map(cat),
    { t: 'row', label: 'Tổng thu nhập', tone: 'in', get: (c) => fmt(c.income), total: fmt(T.income), strong: true },
    { t: 'group', label: 'CHI CỐ ĐỊNH', color: GROUP_COLOR['Cố định'] },
    ...FIXED_ORDERS.map(cat),
    { t: 'row', label: 'Tổng chi cố định', tone: 'out', get: (c) => fmt(c.fixed), total: fmt(T.fixed), strong: true },
    { t: 'group', label: 'CHI LINH ĐỘNG', color: GROUP_COLOR['Linh động'] },
    ...FLEX_ORDERS.map(cat),
    { t: 'row', label: 'Tổng chi linh động', tone: 'out', get: (c) => fmt(c.flex), total: fmt(T.flex), strong: true },
    { t: 'group', label: 'NỢ', color: GROUP_COLOR['Nợ'] },
    cat(ROLE.loanIn), cat(ROLE.repay),
    { t: 'group', label: 'TIẾT KIỆM', color: GROUP_COLOR['Tiết kiệm'] },
    cat(ROLE.deposit), cat(ROLE.withdraw),
    { t: 'group', label: 'TỔNG KẾT', color: COLORS.balance },
    { t: 'row', label: 'Tổng chi & trả nợ (thực tế)', tone: 'out', get: (c) => fmt(c.outTotal), total: fmt(T.outTotal), strong: true },
    { t: 'row', label: 'Kế hoạch chi & trả nợ', tone: 'out', get: (c) => fmt(c.planOut), total: fmt(T.planOut), always: true },
    { t: 'row', label: 'Chênh lệch (kế hoạch − thực tế)', get: (c) => <Money v={c.diff} tone="signed" />, total: <Money v={T.diff} tone="signed" /> },
    { t: 'row', label: 'Kết quả kỳ (thu − chi − trả nợ)', get: (c) => <Money v={c.result} tone="signed" />, total: <Money v={T.result} tone="signed" />, strong: true },
    { t: 'row', label: 'Tiết kiệm ròng (gửi − rút)', get: (c) => <Money v={c.netSaving} tone="signed" />, total: <Money v={T.netSaving} tone="signed" /> },
    { t: 'row', label: 'Tiết kiệm kế hoạch', tone: 'in', get: (c) => fmt(c.planSaving), total: fmt(T.planSaving), always: true },
    { t: 'row', label: 'Tiết kiệm ròng cộng dồn (thực tế)', tone: 'in', get: (c) => fmt(c.cumActual) },
    { t: 'row', label: 'Tiết kiệm kế hoạch cộng dồn', tone: 'in', get: (c) => fmt(c.cumPlan), always: true },
    { t: 'group', label: 'SỐ DƯ', color: COLORS.balance },
    { t: 'row', label: 'Đầu kỳ', get: (c) => fmt(c.open) },
    { t: 'row', label: 'Cuối kỳ (sổ sách)', get: (c) => <Money v={c.bookEnd} /> },
    { t: 'row', label: 'Thực tế đã chốt', get: (c) => (c.actualClose === undefined ? '' : fmt(c.actualClose)) },
    { t: 'row', label: 'Chuyển sang kỳ sau', get: (c) => fmt(c.carryOut) },
    { t: 'row', label: 'Chênh lệch chưa ghi sổ', get: (c) => (c.unbooked === undefined ? '' : <Money v={c.unbooked} zero="0" />), warnIf: (c) => c.unbooked !== undefined && c.unbooked !== 0 },
  ];

  // Điện thoại: xem từng kỳ, mỗi nhóm là một danh sách gọn.
  const sections: { head: Extract<Spec, { t: 'group' }>; rows: RowSpec[] }[] = [];
  for (const s of specs) {
    if (s.t === 'group') sections.push({ head: s, rows: [] });
    else sections[sections.length - 1].rows.push(s);
  }
  const col = sum.columns[py.idx];
  const p = col.period;

  return (
    <>
      <PageTitle
        title={t('Tổng hợp năm')}
        hint={`${t(periodLabel(start))} – ${t(periodLabel(lastP))} · ${t('kỳ chưa bắt đầu để trống')}`}
        right={phone
          ? <PeriodNav label={t(periodLabel(p))} sub={t('Kỳ {i}/12 của năm kế hoạch', { i: py.idx + 1 })} onPrev={py.prev} onNext={py.next} onToday={p !== curP ? py.toToday : undefined} />
          : <PeriodNav label={t('Năm kế hoạch')} sub={`${t(periodLabel(start))} – ${t(periodLabel(lastP))}`} onPrev={() => py.setYear(year - 1)} onNext={() => py.setYear(year + 1)} />}
      />
      {phone && (
        <Swap k={p} className="mb-4">
          {!col.started && <p className="mb-3 rounded-2xl bg-white/55 px-3.5 py-2.5 text-[13.5px] text-muted ring-1 ring-slate-900/[.06]">{t('Kỳ này chưa bắt đầu: chỉ hiện số kế hoạch.')}</p>}
          {sections.map((sec) => (
            <section key={sec.head.label}>
              <GroupHead bg={groupRowBg(sec.head.color)} color={groupRowText(sec.head.color)}>{t(sec.head.label)}</GroupHead>
              <RowList
                flat rows={sec.rows} rowKey={(s) => s.label}
                rowClass={(s) => (s.warnIf?.(col) ? 'warn' : s.strong ? 'bg-[var(--total-bg)]' : undefined)}
                title={(s) => (s.raw ? s.label : t(s.label))}
                value={(s) => (col.started || s.always ? <span className={s.tone ? `amt-${s.tone}` : ''}>{s.get(col)}</span> : <span className="text-faint">–</span>)}
                details={(s) => (s.total === undefined ? null : [[t('Tổng 12 kỳ'), <span key="t" className={s.tone ? `amt-${s.tone}` : ''}>{s.total}</span>]])}
              />
            </section>
          ))}
        </Swap>
      )}
      <Swap k={start}>
        {!phone && (
        <Card flush className="mb-4">
          <div className="tbl-wrap scroll-thin max-h-[78vh] overflow-auto overscroll-x-contain">
            <table className="tbl" style={{ minWidth: 1250 }}>
              <thead>
                <tr>
                  <th className={`${LABEL_CELL} text-left`}>{t('Khoản mục')}</th>
                  {sum.columns.map((c) => <th key={c.period} className={`min-w-[6.8rem] ${c.period === curP ? '!bg-brand-50 !text-brand-900' : ''}`}>{t(periodLabel(c.period))}</th>)}
                  <th className="min-w-[7.5rem]">{t('Tổng')}</th>
                </tr>
              </thead>
              <tbody>
                {specs.map((s, i) =>
                  s.t === 'group' ? (
                    <tr key={i} className="group">
                      <td colSpan={sum.columns.length + 2} style={{ background: groupRowBg(s.color), color: groupRowText(s.color) }}>
                        <span className="sticky left-3 inline-block">{t(s.label)}</span>
                      </td>
                    </tr>
                  ) : (
                    <tr key={i} className={s.strong ? 'total' : ''}>
                      <td className={LABEL_CELL}>{s.raw ? s.label : t(s.label)}</td>
                      {sum.columns.map((c) => (
                        <td key={c.period} className={`num ${s.tone ? `amt-${s.tone}` : ''} ${s.warnIf?.(c) ? 'warn' : ''}`}>{c.started || s.always ? s.get(c) : ''}</td>
                      ))}
                      <td className={`num font-semibold ${s.tone ? `amt-${s.tone}` : ''}`}>{s.total ?? ''}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </Card>
        )}
        <Reveal phone={phone} label={t('biểu đồ cả năm')}>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><ActualStack cols={sum.columns.filter((c) => c.started)} /></Card>
            <Card><ActualVsPlan cols={sum.columns} /></Card>
          </div>
        </Reveal>
      </Swap>
    </>
  );
}

'use client';
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS } from '@/lib/domain/categories';
import { fmtDM } from '@/lib/domain/dates';
import type { Model } from '@/lib/domain/model';
import type { DayRow } from '@/lib/domain/report';
import { fmt, fmtK } from '@/lib/format';
import { t } from '@/lib/i18n';
import { Seg } from '@/components/ui';
import { A, AXIS, BORDER, ChartBox, GRID, Legend, shortCat, TIP } from './common';

export type Range = '7' | 'all';
export type Kind = 'flex' | 'fixed';
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/**
 * 7 ngày gần nhất trong kỳ: kỳ đang chạy → 7 ngày tính đến hôm nay (đầu kỳ chưa đủ 7 ngày thì lấy 7 ngày đầu kỳ);
 * kỳ đã qua → 7 ngày cuối kỳ; kỳ chưa tới → 7 ngày đầu kỳ.
 */
export function lastWeek(days: DayRow[]): DayRow[] {
  if (days.length <= 7) return days;
  const ti = days.findIndex((d) => d.isToday);
  const end = ti >= 0 ? Math.max(ti, 6) : days.every((d) => d.isFuture) ? 6 : days.length - 1;
  return days.slice(end - 6, end + 1);
}

/** Pareto theo ngày: cột chồng theo danh mục (trái) + đường % luỹ kế so với ngân sách kỳ (phải). */
export function ParetoDaily({ days, model, range, onRange, kind, onKind }: {
  days: DayRow[]; model: Model; range: Range; onRange: (r: Range) => void; kind: Kind; onKind: (k: Kind) => void;
}) {
  const week = range === '7';
  const orders = kind === 'flex' ? FLEX_ORDERS : FIXED_ORDERS;
  const shown = week ? lastWeek(days) : days;

  const data = shown.map((d) => {
    const by = kind === 'flex' ? d.flex : d.fixed;
    return {
      d: week ? `${t(WD[d.weekday])}|${fmtDM(d.date)}` : d.date.slice(8),
      total: (kind === 'flex' ? d.flexTotal : d.fixedTotal) || null,
      cum: kind === 'flex' ? d.flexCumPct : d.fixedCumPct, pace: kind === 'flex' ? d.pace : undefined,
      today: d.isToday,
      ...Object.fromEntries(orders.map((o) => [`c${o}`, by[o] || 0])),
    };
  });
  const maxCum = Math.max(1, ...data.map((r) => Math.max(r.cum ?? 0, r.pace ?? 0)));
  const used = orders.filter((o) => shown.some((d) => ((kind === 'flex' ? d.flex : d.fixed)[o] ?? 0) > 0));
  // Số chốt: ngày gần nhất đã có % luỹ kế
  const last = [...data].reverse().find((r) => r.cum !== null && r.cum !== undefined);
  const ahead = last && last.pace !== undefined && (last.cum ?? 0) > last.pace;

  const WeekTick = (p: { x?: number | string; y?: number | string; payload?: { value?: unknown } }) => {
    const [wd, dm] = String(p.payload?.value ?? '').split('|');
    const isToday = data.find((r) => r.d === p.payload?.value)?.today;
    return (
      <g transform={`translate(${Number(p.x)},${Number(p.y)})`}>
        <text textAnchor="middle" fontSize={11} style={{ fill: isToday ? 'var(--color-brand-800)' : '#64748b' }} fontWeight={isToday ? 700 : 500}>
          <tspan x={0} dy={10}>{wd}</tspan>
          <tspan x={0} dy={14} fontSize={10.5}>{dm}</tspan>
        </text>
      </g>
    );
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="chart-title text-[15px]">{t('Chi theo ngày')}</h2>
        <div className="flex flex-wrap gap-1.5">
          <Seg label={t('Khoảng ngày')} value={range} onChange={onRange} options={[{ id: '7', label: t('7 ngày') }, { id: 'all', label: t('Cả kỳ') }]} />
          <Seg label={t('Loại chi')} value={kind} onChange={onKind} options={[{ id: 'flex', label: t('Linh động') }, { id: 'fixed', label: t('Cố định') }]} />
        </div>
      </div>
      {last && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
          <span>{t('Đã dùng')} <b className={`amt font-display text-[15px] ${ahead || (last.cum ?? 0) > 1 ? 'amt-out' : 'text-ink'}`}>{Math.round((last.cum ?? 0) * 100)}%</b></span>
          {last.pace !== undefined && <span>{t('Nhịp đều')} <b className="amt font-display text-[15px] text-ink">{Math.round(last.pace * 100)}%</b></span>}
        </div>
      )}
      <ChartBox height={week ? 250 : 270}>
        <ComposedChart data={data} margin={{ top: week ? 18 : 8, right: 0, left: week ? 4 : -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          {week
            ? <XAxis dataKey="d" interval={0} tick={WeekTick} tickLine={false} axisLine={false} height={34} />
            : <XAxis dataKey="d" {...AXIS} interval={1} />}
          <YAxis yAxisId="l" {...AXIS} tickFormatter={fmtK} width={44} hide={week} />
          <YAxis yAxisId="r" orientation="right" {...AXIS} domain={[0, Math.ceil(maxCum * 10) / 10]} tickFormatter={(v) => `${Math.round(v * 100)}%`} width={44} />
          <Tooltip
            {...TIP}
            labelFormatter={(l) => String(l).replace('|', ' ')}
            formatter={(v, n) => (n === 'cum' ? [`${(Number(v) * 100).toFixed(0)}%`, t('% luỹ kế')] : n === 'pace' ? [`${(Number(v) * 100).toFixed(0)}%`, t('Nhịp chi đều')] : n === 'total' ? [fmt(Number(v)), t('Tổng')] : [fmt(Number(v)), String(n)])}
          />
          {orders.map((o) => <Bar key={o} yAxisId="l" dataKey={`c${o}`} name={model.name(o)} stackId="s" fill={model.color(o)} maxBarSize={44} {...BORDER} {...A} />)}
          {week && (
            <Line
              yAxisId="l" dataKey="total" name="total" stroke="none" dot={false} activeDot={false} legendType="none" {...A}
              label={{ position: 'top', fontSize: 11, fontWeight: 700, fill: '#0f172a', formatter: (v: unknown) => (Number(v) > 0 ? fmtK(Number(v)) : '') }}
            />
          )}
          <ReferenceLine yAxisId="r" y={1} stroke={COLORS.red} strokeDasharray="5 4" />
          {kind === 'flex' && <Line yAxisId="r" dataKey="pace" name="pace" stroke="#94a3b8" strokeDasharray="3 3" dot={false} strokeWidth={1.5} {...A} />}
          <Line yAxisId="r" dataKey="cum" name="cum" stroke="#0f172a" strokeWidth={2.25} dot={week ? { r: 2.5, fill: '#0f172a' } : false} connectNulls={false} {...A} animationDuration={1100} />
        </ComposedChart>
      </ChartBox>
      <Legend items={[
        ...used.map((o) => ({ label: shortCat(model.name(o)), color: model.color(o) })),
        { label: '% luỹ kế', line: 'solid' as const, color: '#0f172a' },
        ...(kind === 'flex' ? [{ label: 'Nhịp chi đều', line: 'dotted' as const, color: '#94a3b8' }] : []),
        { label: 'Mốc 100%', line: 'dashed' as const, color: COLORS.red },
      ]} />
    </div>
  );
}

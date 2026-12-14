'use client';
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { Model } from '@/lib/domain/model';
import type { DayRow } from '@/lib/domain/report';
import { fmt, fmtK } from '@/lib/format';
import { A, AXIS, BORDER, ChartBox, GRID, Legend, shortCat, TIP } from './common';
import { t } from '@/lib/i18n';

/** Pareto theo ngày, 2 trục: cột chồng theo danh mục (trái, k) + đường % luỹ kế (phải). */
export function ParetoDaily({ title, days, orders, kind, model }: {
  title: string; days: DayRow[]; orders: readonly number[]; kind: 'flex' | 'fixed'; model: Model;
}) {
  const data = days.map((d) => ({
    d: d.date.slice(8), cum: kind === 'flex' ? d.flexCumPct : d.fixedCumPct, pace: kind === 'flex' ? d.pace : undefined,
    ...Object.fromEntries(orders.map((o) => [`c${o}`, (kind === 'flex' ? d.flex : d.fixed)[o] || 0])),
  }));
  const maxCum = Math.max(1, ...data.map((r) => r.cum ?? 0));
  return (
    <div className="min-w-0">
      <ChartBox title={title} height={280}>
        <ComposedChart data={data} margin={{ top: 8, right: 0, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="d" {...AXIS} interval={1} />
          <YAxis yAxisId="l" {...AXIS} tickFormatter={fmtK} width={44} />
          <YAxis yAxisId="r" orientation="right" {...AXIS} domain={[0, Math.ceil(maxCum * 10) / 10]} tickFormatter={(v) => `${Math.round(v * 100)}%`} width={44} />
          <Tooltip {...TIP} formatter={(v, n) => (n === 'cum' ? [`${(Number(v) * 100).toFixed(0)}%`, t('% luỹ kế')] : n === 'pace' ? [`${(Number(v) * 100).toFixed(0)}%`, t('Nhịp chi đều')] : [fmt(Number(v)), String(n)])} />
          {orders.map((o) => <Bar key={o} yAxisId="l" dataKey={`c${o}`} name={model.name(o)} stackId="s" fill={model.color(o)} {...BORDER} {...A} />)}
          <ReferenceLine yAxisId="r" y={1} stroke={COLORS.red} strokeDasharray="5 4" />
          {kind === 'flex' && <Line yAxisId="r" dataKey="pace" name="pace" stroke="#94a3b8" strokeDasharray="3 3" dot={false} strokeWidth={1.5} {...A} />}
          <Line yAxisId="r" dataKey="cum" name="cum" stroke="#0f172a" strokeWidth={2.25} dot={false} connectNulls={false} {...A} animationDuration={1100} />
        </ComposedChart>
      </ChartBox>
      <Legend items={[
        ...orders.map((o) => ({ label: shortCat(model.name(o)), color: model.color(o) })),
        { label: '% luỹ kế', line: 'solid' as const, color: '#0f172a' },
        ...(kind === 'flex' ? [{ label: 'Nhịp chi đều', line: 'dotted' as const, color: '#94a3b8' }] : []),
        { label: 'Mốc 100%', line: 'dashed' as const, color: COLORS.red },
      ]} />
    </div>
  );
}

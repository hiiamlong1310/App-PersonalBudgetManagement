'use client';
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { Model } from '@/lib/domain/model';
import type { DayRow } from '@/lib/domain/report';
import { fmt, fmtK } from '@/lib/format';
import { BORDER, ChartBox, GRID, shortCat, TICK } from './common';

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
    <div>
      <ChartBox title={title} height={280}>
        <ComposedChart data={data} margin={{ top: 8, right: 0, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="d" tick={TICK} tickLine={false} interval={1} />
          <YAxis yAxisId="l" tick={TICK} tickLine={false} tickFormatter={fmtK} width={44} />
          <YAxis yAxisId="r" orientation="right" tick={TICK} tickLine={false} domain={[0, Math.ceil(maxCum * 10) / 10]} tickFormatter={(v) => `${Math.round(v * 100)}%`} width={44} />
          <Tooltip formatter={(v, n) => (n === 'cum' ? [`${(Number(v) * 100).toFixed(0)}%`, '% luỹ kế'] : n === 'pace' ? [`${(Number(v) * 100).toFixed(0)}%`, 'Nhịp chi đều'] : [fmt(Number(v)), String(n)])} />
          {orders.map((o) => <Bar key={o} yAxisId="l" dataKey={`c${o}`} name={model.name(o)} stackId="s" fill={model.color(o)} {...BORDER} isAnimationActive={false} />)}
          <ReferenceLine yAxisId="r" y={1} stroke={COLORS.red} strokeDasharray="5 4" />
          {kind === 'flex' && <Line yAxisId="r" dataKey="pace" name="pace" stroke="#7f7f7f" strokeDasharray="3 3" dot={false} strokeWidth={1.5} isAnimationActive={false} />}
          <Line yAxisId="r" dataKey="cum" name="cum" stroke="#1a1a1a" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ChartBox>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px]">
        {orders.map((o) => <span key={o} className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: model.color(o) }} />{shortCat(model.name(o))}</span>)}
        <span className="inline-flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-black" />% luỹ kế</span>
        {kind === 'flex' && <span className="inline-flex items-center gap-1"><i className="inline-block h-0.5 w-4 border-t-2 border-dotted border-[#7f7f7f]" />Nhịp chi đều</span>}
        <span className="inline-flex items-center gap-1"><i className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#d9534f]" />Mốc 100%</span>
      </div>
    </div>
  );
}

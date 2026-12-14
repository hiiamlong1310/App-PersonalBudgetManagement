'use client';
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import type { WaterfallStep } from '@/lib/domain/report';
import { fmt, fmtK } from '@/lib/format';
import { BORDER, ChartBox, GRID, TICK } from './common';

export function Waterfall({ steps }: { steps: WaterfallStep[] }) {
  return (
    <ChartBox title="Dòng tiền kỳ: từ đầu kỳ đến cuối kỳ" height={300}>
      <BarChart data={steps} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={TICK} tickLine={false} tickFormatter={fmtK} />
        <YAxis type="category" dataKey="label" tick={TICK} width={128} tickLine={false} interval={0} />
        <Tooltip formatter={(v, n, p) => (n === 'bar' ? [fmt((p.payload as WaterfallStep).value), 'Giá trị'] : [fmt(Number(v)), n])} />
        <Bar dataKey="base" stackId="w" fill="transparent" stroke="none" isAnimationActive={false} legendType="none" />
        <Bar dataKey="bar" stackId="w" {...BORDER} isAnimationActive={false}>
          {steps.map((s) => <Cell key={s.name} fill={s.color} />)}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

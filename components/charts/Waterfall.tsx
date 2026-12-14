'use client';
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import type { WaterfallStep } from '@/lib/domain/report';
import { fmt, fmtK } from '@/lib/format';
import { A, AXIS, ChartBox, GRID, TIP } from './common';
import { t } from '@/lib/i18n';

export function Waterfall({ steps }: { steps: WaterfallStep[] }) {
  return (
    <ChartBox title={t('Dòng tiền kỳ: từ đầu kỳ đến cuối kỳ')} height={310}>
      <BarChart data={steps.map((s) => ({ ...s, label: t(s.label) }))} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" {...AXIS} tickFormatter={fmtK} />
        <YAxis type="category" dataKey="label" {...AXIS} width={128} interval={0} />
        <Tooltip {...TIP} formatter={(v, n, p) => (n === 'bar' ? [fmt((p.payload as WaterfallStep).value), t('Giá trị')] : [fmt(Number(v)), n])} />
        <Bar dataKey="base" stackId="w" fill="transparent" stroke="none" isAnimationActive={false} legendType="none" tooltipType="none" />
        <Bar dataKey="bar" stackId="w" radius={5} {...A}>
          {steps.map((s) => <Cell key={s.name} fill={s.color} />)}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

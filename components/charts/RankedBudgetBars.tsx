'use client';
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { RankRow } from '@/lib/domain/report';
import { fmt, fmtK } from '@/lib/format';
import { BORDER, ChartBox, DASH, GRID, shortCat, TICK } from './common';

/** Phần trong ngân sách tô màu danh mục, phần vượt đỏ, phần còn lại khung nét đứt. */
export function RankedBudgetBars({ rows }: { rows: RankRow[] }) {
  const data = rows.map((r, i) => ({
    label: `${i + 1}. ${shortCat(r.name)} · ${Math.round(r.share * 100)}% · ${fmtK(r.spent)}`,
    within: Math.min(r.spent, Math.max(0, r.budget)),
    over: Math.max(0, r.spent - Math.max(0, r.budget)),
    rest: Math.max(0, r.budget - r.spent),
    color: r.color, spent: r.spent, budget: r.budget,
  }));
  return (
    <ChartBox title="Chi theo danh mục (tô màu = trong ngân sách, đỏ = vượt, nét đứt = còn lại)" height={Math.max(220, rows.length * 34 + 30)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={TICK} tickLine={false} tickFormatter={fmtK} />
        <YAxis type="category" dataKey="label" tick={TICK} width={150} tickLine={false} interval={0} />
        <Tooltip formatter={(_v, _n, p) => [`${fmt(p.payload.spent)} / ${fmt(p.payload.budget)}`, 'Đã chi / ngân sách']} />
        <Bar dataKey="within" stackId="r" {...BORDER} isAnimationActive={false}>
          {data.map((d) => <Cell key={d.label} fill={d.color} />)}
        </Bar>
        <Bar dataKey="over" stackId="r" fill={COLORS.red} {...{ stroke: COLORS.chartBorder, strokeWidth: 0.75 }} isAnimationActive={false} />
        <Bar dataKey="rest" stackId="r" {...DASH} isAnimationActive={false} />
      </BarChart>
    </ChartBox>
  );
}

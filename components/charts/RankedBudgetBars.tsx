'use client';
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { RankRow } from '@/lib/domain/report';
import { fmt, fmtK } from '@/lib/format';
import { A, AXIS, BORDER, ChartBox, DASH, GRID, Legend, shortCat, TIP } from './common';
import { t } from '@/lib/i18n';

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
    <div className="min-w-0">
      <ChartBox title={t('Chi theo danh mục so với ngân sách')} height={Math.max(220, rows.length * 36 + 30)}>
        <BarChart data={data} layout="vertical" barCategoryGap="22%" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" {...AXIS} tickFormatter={fmtK} />
          <YAxis type="category" dataKey="label" {...AXIS} width={150} interval={0} />
          <Tooltip {...TIP} formatter={(_v, _n, p) => [`${fmt(p.payload.spent)} / ${fmt(p.payload.budget)}`, t('Đã chi / ngân sách')]} />
          <Bar dataKey="within" stackId="r" {...BORDER} {...A}>
            {data.map((d) => <Cell key={d.label} fill={d.color} />)}
          </Bar>
          <Bar dataKey="over" stackId="r" fill={COLORS.red} {...BORDER} {...A} />
          <Bar dataKey="rest" stackId="r" {...DASH} {...A} />
        </BarChart>
      </ChartBox>
      <Legend items={[{ label: 'Trong ngân sách (màu danh mục)', color: 'var(--color-brand-500)' }, { label: 'Vượt', color: COLORS.red }, { label: 'Còn lại', box: 'dashed' }]} />
    </div>
  );
}

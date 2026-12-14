'use client';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Tooltip, XAxis, YAxis } from 'recharts';
import type { TodayRow } from '@/lib/domain/today';
import { fmt, fmtK } from '@/lib/format';
import { A, AXIS, bottomLabel, ChartBox, DASH, GRID, Legend, shortCat, TIP } from './common';
import { t } from '@/lib/i18n';

/** "Được chi" vẽ khung nét đứt, "đã chi" tô màu danh mục; nhãn ở đáy cột. */
export function TodayBars({ rows }: { rows: TodayRow[] }) {
  const data = rows.map((r) => ({ name: shortCat(r.name), allowed: Math.round(r.H), spent: r.I, color: r.color }));
  return (
    <>
      <ChartBox title={t('Hôm nay: được chi (nét đứt) và đã chi (tô màu)')} height={240}>
        <BarChart data={data} barGap={-30} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="name" {...AXIS} interval={0} />
          <YAxis {...AXIS} tickFormatter={fmtK} width={44} />
          <Tooltip {...TIP} formatter={(v, n) => [fmt(Number(v)), n === 'allowed' ? t('Được chi') : t('Đã chi')]} />
          <Bar dataKey="allowed" barSize={30} radius={[8, 8, 2, 2]} {...DASH} {...A} />
          <Bar dataKey="spent" barSize={30} radius={[8, 8, 2, 2]} {...A} animationBegin={150}>
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            <LabelList dataKey="spent" content={bottomLabel(fmtK)} />
          </Bar>
        </BarChart>
      </ChartBox>
      <Legend items={[{ label: 'Được chi', box: 'dashed' }, { label: 'Đã chi (màu danh mục)', color: 'var(--color-brand-500)' }]} />
    </>
  );
}

'use client';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Tooltip, XAxis, YAxis } from 'recharts';
import type { TodayRow } from '@/lib/domain/today';
import { fmt, fmtK } from '@/lib/format';
import { BORDER, bottomLabel, ChartBox, DASH, GRID, shortCat, TICK } from './common';

/** "Được chi" vẽ khung nét đứt, "đã chi" tô màu danh mục; nhãn ở đáy cột. */
export function TodayBars({ rows }: { rows: TodayRow[] }) {
  const data = rows.map((r) => ({ name: shortCat(r.name), allowed: Math.round(r.H), spent: r.I, color: r.color }));
  return (
    <ChartBox title="Hôm nay: được chi (nét đứt) và đã chi (tô màu)" height={240}>
      <BarChart data={data} barGap={-28} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" tick={TICK} tickLine={false} interval={0} />
        <YAxis tick={TICK} tickLine={false} tickFormatter={fmtK} width={44} />
        <Tooltip formatter={(v, n) => [fmt(Number(v)), n === 'allowed' ? 'Được chi' : 'Đã chi']} />
        <Bar dataKey="allowed" barSize={28} {...DASH} isAnimationActive={false} />
        <Bar dataKey="spent" barSize={28} {...BORDER} isAnimationActive={false}>
          {data.map((d) => <Cell key={d.name} fill={d.color} />)}
          <LabelList dataKey="spent" content={bottomLabel(fmtK)} />
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

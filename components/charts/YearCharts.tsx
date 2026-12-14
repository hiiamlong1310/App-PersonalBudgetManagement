'use client';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { BudgetColumn } from '@/lib/domain/budget';
import type { YearCol } from '@/lib/domain/yearSummary';
import { periodShort } from '@/lib/domain/period';
import { fmt, fmtK } from '@/lib/format';
import { BORDER, ChartBox, DASH, GRID, TICK } from './common';

/** Kế hoạch từng kỳ: cố định + linh động + trả nợ + tiết kiệm (cột chồng). */
export function PlanStack({ cols }: { cols: BudgetColumn[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), fixed: c.fixed, flex: c.flex, repay: c.repay, saving: Math.max(0, c.saving) }));
  return (
    <ChartBox title="Kế hoạch mỗi kỳ: chi cố định · linh động · trả nợ · tiết kiệm" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="p" tick={TICK} tickLine={false} />
        <YAxis tick={TICK} tickLine={false} tickFormatter={fmtK} width={44} />
        <Tooltip formatter={(v, n) => [fmt(Number(v)), String(n)]} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="fixed" name="Cố định" stackId="a" fill={COLORS.fixed} {...BORDER} isAnimationActive={false} />
        <Bar dataKey="flex" name="Linh động" stackId="a" fill={COLORS.flex} {...BORDER} isAnimationActive={false} />
        <Bar dataKey="repay" name="Trả nợ" stackId="a" fill={COLORS.debt} {...BORDER} isAnimationActive={false} />
        <Bar dataKey="saving" name="Tiết kiệm" stackId="a" fill={COLORS.saving} {...BORDER} isAnimationActive={false} />
      </BarChart>
    </ChartBox>
  );
}

/** Tiết kiệm kế hoạch cộng dồn so với lộ trình mục tiêu năm. */
export function PlanCumulative({ cols }: { cols: BudgetColumn[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), cum: c.cumSaving, path: c.pathGoal }));
  return (
    <ChartBox title="Tiết kiệm KH cộng dồn so với lộ trình mục tiêu năm" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="p" tick={TICK} tickLine={false} />
        <YAxis tick={TICK} tickLine={false} tickFormatter={fmtK} width={48} />
        <Tooltip formatter={(v, n) => [fmt(Number(v)), n === 'cum' ? 'KH cộng dồn' : 'Lộ trình']} />
        <Line dataKey="path" name="path" stroke={COLORS.chartBorder} strokeDasharray="5 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
        <Line dataKey="cum" name="cum" stroke={COLORS.saving} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
      </LineChart>
    </ChartBox>
  );
}

/** Thực tế từng kỳ: cố định + linh động + trả nợ (cột chồng). */
export function ActualStack({ cols }: { cols: YearCol[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), fixed: c.fixed, flex: c.flex, repay: c.repay }));
  return (
    <ChartBox title="Thực tế mỗi kỳ: chi cố định · linh động · trả nợ" height={260}>
      <BarChart data={data} maxBarSize={56} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="p" tick={TICK} tickLine={false} />
        <YAxis tick={TICK} tickLine={false} tickFormatter={fmtK} width={44} />
        <Tooltip formatter={(v, n) => [fmt(Number(v)), String(n)]} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="fixed" name="Cố định" stackId="a" fill={COLORS.fixed} {...BORDER} isAnimationActive={false} />
        <Bar dataKey="flex" name="Linh động" stackId="a" fill={COLORS.flex} {...BORDER} isAnimationActive={false} />
        <Bar dataKey="repay" name="Trả nợ" stackId="a" fill={COLORS.debt} {...BORDER} isAnimationActive={false} />
      </BarChart>
    </ChartBox>
  );
}

/** Thực tế (tô màu) so với kế hoạch (nét đứt) về chi & trả nợ. */
export function ActualVsPlan({ cols }: { cols: YearCol[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), actual: c.started ? c.outTotal : 0, plan: c.planOut }));
  return (
    <ChartBox title="Chi & trả nợ: thực tế (tô màu) so với kế hoạch (nét đứt)" height={260}>
      <BarChart data={data} barGap={-14} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="p" tick={TICK} tickLine={false} />
        <YAxis tick={TICK} tickLine={false} tickFormatter={fmtK} width={44} />
        <Tooltip formatter={(v, n) => [fmt(Number(v)), n === 'plan' ? 'Kế hoạch' : 'Thực tế']} />
        <Bar dataKey="plan" name="plan" barSize={14} {...DASH} isAnimationActive={false} />
        <Bar dataKey="actual" name="actual" barSize={14} fill={COLORS.balance} {...BORDER} isAnimationActive={false}>
          {data.map((d) => <Cell key={d.p} fill={d.actual > d.plan ? COLORS.red : COLORS.balance} />)}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

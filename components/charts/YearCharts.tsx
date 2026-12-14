'use client';
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { BudgetColumn } from '@/lib/domain/budget';
import type { YearCol } from '@/lib/domain/yearSummary';
import { periodShort } from '@/lib/domain/period';
import { fmt, fmtK } from '@/lib/format';
import { A, AXIS, BORDER, ChartBox, DASH, GRID, Legend, TIP } from './common';
import { t } from '@/lib/i18n';

const STACK = [
  { k: 'fixed', name: 'Cố định', color: COLORS.fixed },
  { k: 'flex', name: 'Linh động', color: COLORS.flex },
  { k: 'repay', name: 'Trả nợ', color: COLORS.debt },
  { k: 'saving', name: 'Tiết kiệm', color: COLORS.saving },
] as const;

/** Kế hoạch từng kỳ: cố định + linh động + trả nợ + tiết kiệm (cột chồng). */
export function PlanStack({ cols }: { cols: BudgetColumn[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), fixed: c.fixed, flex: c.flex, repay: c.repay, saving: Math.max(0, c.saving) }));
  return (
    <div className="min-w-0">
      <ChartBox title={t('Kế hoạch mỗi kỳ: chi cố định · linh động · trả nợ · tiết kiệm')} height={280}>
        <BarChart data={data} barCategoryGap="24%" margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="p" {...AXIS} />
          <YAxis {...AXIS} tickFormatter={fmtK} width={44} />
          <Tooltip {...TIP} formatter={(v, n) => [fmt(Number(v)), String(n)]} />
          {STACK.map((s, i) => (
            <Bar key={s.k} dataKey={s.k} name={t(s.name)} stackId="a" fill={s.color} {...BORDER} {...A} radius={i === STACK.length - 1 ? [6, 6, 0, 0] : 0} />
          ))}
        </BarChart>
      </ChartBox>
      <Legend items={STACK.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

/** Tiết kiệm kế hoạch cộng dồn so với lộ trình mục tiêu năm. */
export function PlanCumulative({ cols }: { cols: BudgetColumn[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), cum: c.cumSaving, path: c.pathGoal }));
  return (
    <div className="min-w-0">
      <ChartBox title={t('Tiết kiệm KH cộng dồn so với lộ trình mục tiêu năm')} height={260}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
          <defs>
            <linearGradient id="cumFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={COLORS.saving} stopOpacity={0.28} />
              <stop offset="100%" stopColor={COLORS.saving} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="p" {...AXIS} />
          <YAxis {...AXIS} tickFormatter={fmtK} width={48} />
          <Tooltip {...TIP} formatter={(v, n) => [fmt(Number(v)), n === 'cum' ? t('KH cộng dồn') : t('Lộ trình')]} />
          <Line dataKey="path" name="path" stroke="#94a3b8" strokeDasharray="5 4" strokeWidth={1.5} dot={false} {...A} />
          <Area dataKey="cum" name="cum" type="monotone" stroke={COLORS.saving} strokeWidth={2.5} fill="url(#cumFill)" dot={{ r: 3, fill: '#fff', strokeWidth: 2 }} activeDot={{ r: 5 }} {...A} animationDuration={1000} />
        </ComposedChart>
      </ChartBox>
      <Legend items={[{ label: 'Tiết kiệm KH cộng dồn', color: COLORS.saving }, { label: 'Lộ trình mục tiêu', line: 'dashed', color: '#94a3b8' }]} />
    </div>
  );
}

/** Thực tế từng kỳ: cố định + linh động + trả nợ (cột chồng). */
export function ActualStack({ cols }: { cols: YearCol[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), fixed: c.fixed, flex: c.flex, repay: c.repay }));
  const S = STACK.slice(0, 3);
  return (
    <div className="min-w-0">
      <ChartBox title={t('Thực tế mỗi kỳ: chi cố định · linh động · trả nợ')} height={260}>
        <BarChart data={data} maxBarSize={56} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="p" {...AXIS} />
          <YAxis {...AXIS} tickFormatter={fmtK} width={44} />
          <Tooltip {...TIP} formatter={(v, n) => [fmt(Number(v)), String(n)]} />
          {S.map((s, i) => (
            <Bar key={s.k} dataKey={s.k} name={t(s.name)} stackId="a" fill={s.color} {...BORDER} {...A} radius={i === S.length - 1 ? [6, 6, 0, 0] : 0} />
          ))}
        </BarChart>
      </ChartBox>
      <Legend items={S.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

/** Thực tế (tô màu) so với kế hoạch (nét đứt) về chi & trả nợ. */
export function ActualVsPlan({ cols }: { cols: YearCol[] }) {
  const data = cols.map((c) => ({ p: periodShort(c.period), actual: c.started ? c.outTotal : 0, plan: c.planOut }));
  return (
    <div className="min-w-0">
      <ChartBox title={t('Chi & trả nợ: thực tế (tô màu) so với kế hoạch (nét đứt)')} height={260}>
        <BarChart data={data} barGap={-16} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="p" {...AXIS} />
          <YAxis {...AXIS} tickFormatter={fmtK} width={44} />
          <Tooltip {...TIP} formatter={(v, n) => [fmt(Number(v)), n === 'plan' ? t('Kế hoạch') : t('Thực tế')]} />
          <Bar dataKey="plan" name="plan" barSize={16} radius={[5, 5, 1, 1]} {...DASH} {...A} />
          <Bar dataKey="actual" name="actual" barSize={16} radius={[5, 5, 1, 1]} fill={COLORS.balance} {...A} animationBegin={150}>
            {data.map((d) => <Cell key={d.p} fill={d.actual > d.plan ? COLORS.red : '#475569'} />)}
          </Bar>
        </BarChart>
      </ChartBox>
      <Legend items={[{ label: 'Kế hoạch', box: 'dashed' }, { label: 'Thực tế', color: '#475569' }, { label: 'Vượt kế hoạch', color: COLORS.red }]} />
    </div>
  );
}

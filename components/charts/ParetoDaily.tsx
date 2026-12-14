'use client';
import { FIXED_ORDERS, FLEX_ORDERS } from '@/lib/domain/categories';
import type { DailyPoint } from '@/lib/domain/daily';
import type { Model } from '@/lib/domain/model';
import type { DayRow } from '@/lib/domain/report';
import { t } from '@/lib/i18n';
import { Seg } from '@/components/ui';
import { DailyChart, type Range } from './DailyChart';

export { lastWeek, type Range } from './DailyChart';
export type Kind = 'flex' | 'fixed';

/** Báo cáo: Pareto theo ngày cho chi linh động (có nhịp chi đều) hoặc chi cố định. */
export function ParetoDaily({ days, model, range, onRange, kind, onKind }: {
  days: DayRow[]; model: Model; range: Range; onRange: (r: Range) => void; kind: Kind; onKind: (k: Kind) => void;
}) {
  const flex = kind === 'flex';
  const points: DailyPoint[] = days.map((d) => ({
    date: d.date, weekday: d.weekday, isToday: d.isToday, isFuture: d.isFuture,
    by: flex ? d.flex : d.fixed, total: flex ? d.flexTotal : d.fixedTotal,
    cum: flex ? d.flexCumPct : d.fixedCumPct, pace: flex ? d.pace : undefined,
  }));
  return (
    <DailyChart
      points={points} orders={flex ? FLEX_ORDERS : FIXED_ORDERS} model={model} range={range} onRange={onRange} title={t('Chi theo ngày')}
      extra={<Seg label={t('Loại chi')} value={kind} onChange={onKind} options={[{ id: 'flex', label: t('Linh động') }, { id: 'fixed', label: t('Cố định') }]} />}
    />
  );
}

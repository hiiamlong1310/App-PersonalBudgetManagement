'use client';
import { ComposedChart, CartesianGrid, Line, ReferenceArea, ReferenceDot, ReferenceLine, XAxis, YAxis } from 'recharts';
import { fmtDM } from '@/lib/domain/dates';
import type { OwnReport } from '@/lib/domain/own';
import { fmtK } from '@/lib/format';
import { t } from '@/lib/i18n';
import { A, AXIS, ChartBox, GRID, Legend } from './common';

const LINE = 'var(--color-brand-600)';

/** Bước chia trục tròn số (1, 2, 2.5, 5 × 10ⁿ) sao cho có khoảng 3–5 mốc. */
function niceStep(range: number): number {
  const raw = Math.max(1, range) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5].find((k) => k * mag >= raw) ?? 10) * mag;
}

/**
 * Đường số dư theo ngày: nét liền = đã qua, nét đứt = dự báo tới ngày lương, vùng dưới 0 tô đỏ nhạt.
 * Chấm đặc = hôm nay, vòng tròn = điểm thấp nhất (số ghi ở chú giải để không đè lên đường);
 * số của từng ngày nằm trong cửa sổ lịch sử mở khi chạm vào biểu đồ.
 */
export function BalanceLine({ o }: { o: OwnReport }) {
  const { days, low } = o;
  const last = days.length - 1;
  const ticks = days.filter((_, i) => i === last || (i % 7 === 0 && last - i >= 4)).map((d) => d.date);
  const nowAt = days.findIndex((d) => d.ahead !== null);
  const now = nowAt >= 0 ? days[nowAt] : undefined;
  const vals = days.map((d) => d.own ?? d.ahead ?? 0);
  const top = Math.max(1, ...vals), bottom = Math.min(0, ...vals);
  const span = top - bottom;
  const domain = [bottom < 0 ? bottom - span * 0.06 : 0, top + span * 0.06];
  const step = niceStep(span);
  const yTicks: number[] = [];
  for (let v = Math.ceil(domain[0] / step) * step; v <= domain[1]; v += step) yTicks.push(v);
  const hasAhead = nowAt >= 0 && nowAt < last;
  const Dot = (p: { cx?: number; cy?: number }) => <circle cx={p.cx} cy={p.cy} r={5} fill={LINE} stroke="#fff" strokeWidth={2} />;
  return (
    <>
      <ChartBox height={180}>
        <ComposedChart data={days} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          {bottom < 0 && <ReferenceArea y1={domain[0]} y2={0} fill="#D9534F" fillOpacity={0.09} />}
          <XAxis dataKey="date" {...AXIS} ticks={ticks} interval={0} tickFormatter={fmtDM} height={22} />
          <YAxis {...AXIS} width={42} ticks={yTicks} interval={0} tickFormatter={fmtK} domain={domain} />
          <ReferenceLine y={0} stroke="#64748b" strokeWidth={1} />
          <Line dataKey="own" type="linear" stroke={LINE} strokeWidth={2} dot={false} activeDot={false} connectNulls={false} {...A} />
          <Line dataKey="ahead" type="linear" stroke={LINE} strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={false} connectNulls={false} {...A} />
          {now && <ReferenceDot x={now.date} y={now.own ?? 0} shape={Dot} />}
          <ReferenceDot x={low.date} y={low.amount} shape={(p: { cx?: number; cy?: number }) => <circle data-low="" cx={p.cx} cy={p.cy} r={5} fill="#fff" stroke={LINE} strokeWidth={2} />} />
        </ComposedChart>
      </ChartBox>
      <Legend items={[
        ...(hasAhead ? [{ label: 'Đã qua', line: 'solid' as const, color: LINE }, { label: 'Dự báo', line: 'dashed' as const, color: LINE }] : []),
        { label: <span className="inline-flex items-center gap-1.5" data-k="low-note"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 bg-white" style={{ borderColor: LINE }} aria-hidden="true" />{t('Thấp nhất {d}: {x}', { d: fmtDM(low.date), x: fmtK(low.amount) })}</span> },
      ]} />
    </>
  );
}

'use client';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Bar, CartesianGrid, ComposedChart, DefaultTooltipContent, Line, ReferenceLine, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { COLORS } from '@/lib/domain/categories';
import type { DailyPoint } from '@/lib/domain/daily';
import { fmtDM } from '@/lib/domain/dates';
import type { Model } from '@/lib/domain/model';
import { fmt, fmtK } from '@/lib/format';
import { t } from '@/lib/i18n';
import { Seg } from '@/components/ui';
import { A, AXIS, BORDER, ChartBox, GRID, Legend, shortCat, TIP } from './common';

export type Range = '7' | 'all';
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/**
 * 7 ngày gần nhất trong kỳ: kỳ đang chạy → 7 ngày tính đến hôm nay (đầu kỳ chưa đủ 7 ngày thì lấy 7 ngày đầu kỳ);
 * kỳ đã qua → 7 ngày cuối kỳ; kỳ chưa tới → 7 ngày đầu kỳ.
 */
export function lastWeek<T extends { isToday: boolean; isFuture: boolean }>(days: T[]): T[] {
  if (days.length <= 7) return days;
  const ti = days.findIndex((d) => d.isToday);
  const end = ti >= 0 ? Math.max(ti, 6) : days.every((d) => d.isFuture) ? 6 : days.length - 1;
  return days.slice(end - 6, end + 1);
}

/** Dòng số chốt "Đã dùng … Nhịp đều …"; có `onClick` thì cả dòng là nút mở lịch sử theo ngày (mũi tên ở cuối dòng). */
function SummaryRow({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  const cls = 'mt-2 flex items-center gap-x-4 text-[13px] text-muted';
  if (!onClick) return <div className={`${cls} flex-wrap gap-y-1`}>{children}</div>;
  return (
    <button
      type="button" data-daily-hist="" onClick={onClick} aria-label={t('Lịch sử theo ngày')} title={t('Lịch sử theo ngày')}
      className={`${cls} -mx-1.5 min-h-10 w-[calc(100%+12px)] cursor-pointer touch-manipulation rounded-xl px-1.5 text-left transition active:bg-slate-900/[.05] focus-visible:ring-2 focus-visible:ring-brand-500/50`}
    >
      {children}<ChevronRight size={16} aria-hidden="true" className="ml-auto shrink-0 text-faint" />
    </button>
  );
}

/**
 * Pareto theo ngày: cột chồng theo danh mục (trái) + đường % luỹ kế so với ngân sách (phải)
 * + đường nhịp chi đều (nếu có). Dùng chung cho Báo cáo và chi tiết cảnh báo ở Hôm nay.
 */
export function DailyChart({ points, orders, model, range, onRange, title, extra, heading = 'h2', onPick, onSummary }: {
  points: DailyPoint[]; orders: readonly number[]; model: Model; range: Range; onRange: (r: Range) => void;
  title: string; extra?: ReactNode; heading?: 'h2' | 'h3';
  /** Chạm vào một khối màu của cột → lịch sử theo ngày của danh mục đó (chạm chỗ trống trong cột vẫn hiện chú thích của ngày). */
  onPick?: (order: number) => void;
  /** Chạm vào nút "Lịch sử" cạnh dòng "Đã dùng … Nhịp đều" → lịch sử theo ngày của phạm vi đang xem. */
  onSummary?: () => void;
}) {
  const week = range === '7';
  // 7 ngày: vẽ cả kỳ nhưng chỉ thấy 7 cột, cuộn ngang để xem thêm; mở sẵn ở 7 ngày gần nhất
  const win = Math.min(7, points.length);
  const endIdx = Math.max(0, points.indexOf(lastWeek(points).at(-1)!));
  const shown = points;
  const hasPace = shown.some((d) => d.pace !== undefined);
  const boxRef = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(0);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!week || !el) return;
    const ro = new ResizeObserver(() => setCw(el.clientWidth));
    ro.observe(el);
    setCw(el.clientWidth);
    return () => ro.disconnect();
  }, [week]);
  // Chú thích chỉ hiện khi CHẠM/NHẤN vào cột (không hiện khi rê chuột hay lướt qua biểu đồ)
  const [armed, setArmed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setArmed(false); }, [range, points]);
  useEffect(() => {
    if (!armed) return;
    const off = (e: Event) => { if (!wrapRef.current?.contains(e.target as Node)) setArmed(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setArmed(false);
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [armed]);
  const AXW = 48; // trục % bên phải (44) + lề trái (4)
  const colW = cw > 0 ? (cw - 4) / win : 0; // đúng 7 cột lấp đầy khung nhìn
  useLayoutEffect(() => {
    if (week && cw > 0 && boxRef.current) boxRef.current.scrollLeft = Math.max(0, (endIdx - win + 1) * colW);
  }, [week, cw, colW, endIdx, win]);

  const data = shown.map((d) => ({
    d: week ? `${t(WD[d.weekday])}|${fmtDM(d.date)}` : d.date.slice(8),
    total: d.total || null, cum: d.cum, pace: d.pace, today: d.isToday,
    ...Object.fromEntries(orders.map((o) => [`c${o}`, d.by[o] || 0])),
  }));
  const maxCum = Math.max(1, ...data.map((r) => Math.max(r.cum ?? 0, r.pace ?? 0)));
  const used = orders.filter((o) => shown.some((d) => (d.by[o] ?? 0) > 0));
  // Số chốt: ngày gần nhất đã có % luỹ kế
  const last = [...data].reverse().find((r) => r.cum !== null && r.cum !== undefined);
  const ahead = last && last.pace !== undefined && (last.cum ?? 0) > last.pace;
  const H = heading;

  const WeekTick = (p: { x?: number | string; y?: number | string; payload?: { value?: unknown } }) => {
    const [wd, dm] = String(p.payload?.value ?? '').split('|');
    const isToday = data.find((r) => r.d === p.payload?.value)?.today;
    return (
      <g transform={`translate(${Number(p.x)},${Number(p.y)})`}>
        <text textAnchor="middle" fontSize={11} style={{ fill: isToday ? 'var(--color-brand-800)' : '#64748b' }} fontWeight={isToday ? 700 : 500}>
          <tspan x={0} dy={10}>{wd}</tspan>
          <tspan x={0} dy={14} fontSize={10.5}>{dm}</tspan>
        </text>
      </g>
    );
  };

  const chart = (w?: number, h?: number) => {
    const size = w && h ? [w, h] : null;
    return (
      <ComposedChart data={data} {...(size ? { width: size[0], height: size[1] } : {})} margin={{ top: week ? 18 : 8, right: 0, left: week ? 4 : -8, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          {week
            ? <XAxis dataKey="d" interval={0} tick={WeekTick} tickLine={false} axisLine={false} height={34} />
            : <XAxis dataKey="d" {...AXIS} interval={1} />}
          <YAxis yAxisId="l" {...AXIS} tickFormatter={fmtK} width={44} hide={week} />
          <YAxis yAxisId="r" orientation="right" {...AXIS} domain={[0, Math.ceil(maxCum * 10) / 10]} tickFormatter={(v) => `${Math.round(v * 100)}%`} width={44} />
          <Tooltip
            {...TIP} trigger="click" active={armed ? undefined : false}
            content={(p: TooltipContentProps<ValueType, NameType>) => {
              // Ngày không có khoản chi (không có cột) thì không hiện gì; ẩn các danh mục bằng 0 cho gọn
              const rank = (k: unknown) => { const key = String(k); return key === 'total' ? 1e3 : key === 'cum' ? 1e3 + 1 : key === 'pace' ? 1e3 + 2 : orders.indexOf(Number(key.slice(1))); };
              const rows = (p.payload ?? []).filter((it) => !(String(it.dataKey).startsWith('c') && !Number(it.value))).sort((a, b) => rank(a.dataKey) - rank(b.dataKey));
              if (!p.active || !(p.payload?.[0]?.payload as { total?: number | null } | undefined)?.total) return null;
              return <DefaultTooltipContent {...p} payload={rows} />;
            }}
            labelFormatter={(l) => String(l).replace('|', ' ')}
            formatter={(v, n) => (n === 'cum' ? [`${(Number(v) * 100).toFixed(0)}%`, t('% luỹ kế')] : n === 'pace' ? [`${(Number(v) * 100).toFixed(0)}%`, t('Nhịp chi đều')] : n === 'total' ? [fmt(Number(v)), t('Tổng')] : [fmt(Number(v)), String(n)])}
          />
          {orders.map((o) => (
            <Bar
              key={o} yAxisId="l" dataKey={`c${o}`} name={model.label(o)} stackId="s" fill={model.color(o)} maxBarSize={44} {...BORDER} {...A}
              {...(onPick ? { cursor: 'pointer', onClick: (_: unknown, __: number, e: { stopPropagation?: () => void }) => { e?.stopPropagation?.(); setArmed(false); onPick(o); } } : {})}
            />
          ))}
          {week && (
            <Line
              yAxisId="l" dataKey="total" name="total" stroke="none" dot={false} activeDot={false} legendType="none" {...A}
              label={{ position: 'top', fontSize: 11, fontWeight: 700, fill: '#0f172a', formatter: (v: unknown) => (Number(v) > 0 ? fmtK(Number(v)) : '') }}
            />
          )}
          <ReferenceLine yAxisId="r" y={1} stroke={COLORS.red} strokeDasharray="5 4" />
          {hasPace && <Line yAxisId="r" dataKey="pace" name="pace" stroke="#94a3b8" strokeDasharray="3 3" dot={false} strokeWidth={1.5} {...A} />}
          <Line yAxisId="r" dataKey="cum" name="cum" stroke="#0f172a" strokeWidth={2.25} dot={week ? { r: 2.5, fill: '#0f172a' } : false} connectNulls={false} {...A} animationDuration={1100} />
        </ComposedChart>
    );
  };

  return (
    <div className="min-w-0">
      {/* Điện thoại: tiêu đề + 7 ngày/Cả kỳ một hàng, ô chọn danh mục + nút bảng một hàng (không có hàng thừa) */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <H className="chart-title min-w-0 flex-1 text-[15px]">{title}</H>
        <Seg label={t('Khoảng ngày')} value={range} onChange={onRange} options={[{ id: '7', label: t('7 ngày') }, { id: 'all', label: t('Cả kỳ') }]} />
        {extra && <div className="flex w-full items-center justify-end gap-1.5 sm:w-auto">{extra}</div>}
      </div>
      {last && (
        <SummaryRow onClick={onSummary}>
          <span>{t('Đã dùng')} <b className={`amt font-display text-[15px] ${ahead || (last.cum ?? 0) > 1 ? 'amt-out' : 'text-ink'}`}>{Math.round((last.cum ?? 0) * 100)}%</b></span>
          {last.pace !== undefined && <span>{t('Nhịp đều')} <b className="amt font-display text-[15px] text-ink">{Math.round(last.pace * 100)}%</b></span>}
        </SummaryRow>
      )}
      <div ref={wrapRef} data-daily-chart="" onClick={() => setArmed(true)} className="min-w-0">
      {week ? (
        <div ref={boxRef} data-week-scroll className="scroll-thin mt-2 overflow-x-auto overscroll-x-contain">
          {cw > 0 && (
            <div style={{ width: Math.max(cw, colW * points.length + AXW), height: 250 }}>
              {chart(Math.max(cw, colW * points.length + AXW), 250)}
            </div>
          )}
          {cw === 0 && <div style={{ height: 250 }} />}
        </div>
      ) : (
        <ChartBox height={270}>{chart()}</ChartBox>
      )}
      </div>
      <Legend items={[
        ...used.map((o) => ({ label: shortCat(model.label(o)), color: model.color(o) })),
        { label: '% luỹ kế', line: 'solid' as const, color: '#0f172a' },
        ...(hasPace ? [{ label: 'Nhịp chi đều', line: 'dotted' as const, color: '#94a3b8' }] : []),
        { label: 'Mốc 100%', line: 'dashed' as const, color: COLORS.red },
      ]} />
      <p className="mt-1.5 text-[12px] text-faint">{onPick ? t('Chạm vào khối màu để xem lịch sử khoản đó, chạm chỗ trống trong cột để xem chi tiết ngày.') : t('Chạm vào cột để xem chi tiết từng ngày.')}</p>
    </div>
  );
}

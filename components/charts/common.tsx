'use client';
import type { CSSProperties, ReactNode } from 'react';
import { ResponsiveContainer } from 'recharts';
import { t } from '@/lib/i18n';

/** Viền trắng mảnh tách các khối cột chồng. */
export const BORDER = { stroke: '#ffffff', strokeWidth: 1 } as const;
/** Khung nét đứt = phần được chi / còn lại. */
export const DASH = { fill: 'rgba(148,163,184,0.08)', stroke: '#94a3b8', strokeWidth: 1.25, strokeDasharray: '4 3' } as const;
export const GRID = 'rgba(15,23,42,0.07)';
export const TICK = { fontSize: 11, fill: '#64748b' } as const;
export const AXIS = { tick: TICK, tickLine: false, axisLine: false } as const;

/** Hiệu ứng vẽ biểu đồ (tắt khi người dùng chọn giảm chuyển động). */
const ANIM = typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const A = { isAnimationActive: ANIM, animationDuration: 750, animationEasing: 'ease-out' } as const;

/** Hộp chú thích kiểu kính. */
export const TIP = {
  contentStyle: {
    background: 'rgba(255,255,255,0.88)', border: '1px solid rgba(255,255,255,0.9)', borderRadius: 14,
    boxShadow: '0 0 0 1px rgba(15,23,42,0.05), 0 12px 28px -10px rgba(15,23,42,0.28)',
    backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', padding: '8px 12px', fontSize: 12.5,
  } as CSSProperties,
  labelStyle: { fontWeight: 600, color: '#0f172a', marginBottom: 2 } as CSSProperties,
  itemStyle: { padding: 0, color: '#334155' } as CSSProperties,
  cursor: { fill: 'rgba(15,23,42,0.045)' },
} as const;

/** "Xe & đi lại" → "Xe", "Bạn bè & hiếu hỉ" → "Bạn bè" */
export const shortCat = (n: string) => n.split(' & ')[0];

export function ChartBox({ title, sub, height = 260, children }: { title?: ReactNode; sub?: ReactNode; height?: number; children: ReactNode }) {
  return (
    <div className="min-w-0">
      {title && <div className="chart-title text-[14.5px] leading-snug">{title}</div>}
      {sub && <div className="mb-1 text-[12px] text-faint">{sub}</div>}
      <div className="mt-2" style={{ height, width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>{children as React.ReactElement}</ResponsiveContainer>
      </div>
    </div>
  );
}

/** Chú giải nhỏ dưới biểu đồ. */
export function Legend({ items }: { items: { label: ReactNode; color?: string; line?: 'solid' | 'dashed' | 'dotted'; box?: 'dashed' }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-muted">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {it.line
            ? <i className="inline-block w-4" style={{ borderTop: `2px ${it.line} ${it.color ?? '#0f172a'}` }} />
            : it.box === 'dashed'
              ? <i className="inline-block h-2.5 w-2.5 rounded-[3px] border border-dashed border-slate-400" />
              : it.color ? <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: it.color }} /> : null}
          {typeof it.label === 'string' ? t(it.label) : it.label}
        </span>
      ))}
    </div>
  );
}

interface LabelProps { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: unknown }
/** Nhãn giá trị đặt ở đáy cột. */
export function bottomLabel(fmtFn: (v: number) => string) {
  return function BottomLabel(p: LabelProps): React.ReactElement<unknown> {
    const v = Number(p.value ?? 0);
    if (!v) return <g />;
    const x = Number(p.x) + Number(p.width) / 2;
    const y = Number(p.y) + Number(p.height) - 5;
    return <text x={x} y={y} textAnchor="middle" fontSize={10} fontWeight={700} fill="#0f172a" style={{ paintOrder: 'stroke' }} stroke="rgba(255,255,255,.85)" strokeWidth={3}>{fmtFn(v)}</text>;
  };
}

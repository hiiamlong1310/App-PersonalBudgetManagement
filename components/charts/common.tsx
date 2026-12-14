'use client';
import type { ReactNode } from 'react';
import { ResponsiveContainer } from 'recharts';
import { COLORS } from '@/lib/domain/categories';

export const BORDER = { stroke: COLORS.chartBorder, strokeWidth: 0.75 } as const;
export const DASH = { fill: 'none', stroke: COLORS.chartBorder, strokeWidth: 0.75, strokeDasharray: '4 3' } as const;
export const GRID = COLORS.grid;
export const TICK = { fontSize: 11, fill: '#404040' } as const;

/** "Xe & đi lại" → "Xe", "Bạn bè & hiếu hỉ" → "Bạn bè" */
export const shortCat = (n: string) => n.split(' & ')[0];

export function ChartBox({ title, sub, height = 260, children }: { title?: ReactNode; sub?: ReactNode; height?: number; children: ReactNode }) {
  return (
    <div>
      {title && <div className="chart-title text-[14px]">{title}</div>}
      {sub && <div className="mb-1 text-[12px] text-[#7f7f7f]">{sub}</div>}
      <div style={{ height, width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>{children as React.ReactElement}</ResponsiveContainer>
      </div>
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
    const y = Number(p.y) + Number(p.height) - 4;
    return <text x={x} y={y} textAnchor="middle" fontSize={10} fontWeight={700} fill="#1a1a1a">{fmtFn(v)}</text>;
  };
}

'use client';
import type { CSSProperties, ReactNode } from 'react';

export interface Col<T> {
  key: string;
  header: ReactNode;
  render: (row: T, i: number) => ReactNode;
  num?: boolean;
  sticky?: boolean;
  style?: (row: T, i: number) => CSSProperties | undefined;
  className?: (row: T, i: number) => string | undefined;
  width?: number | string;
}

/** Bảng thống nhất: nền trắng mờ, tiêu đề dính trên, cột đầu dính trái, cuộn trong khung. */
export function DataTable<T>({
  cols, rows, footer, rowKey, rowClass, rowStyle, maxHeight, onRowClick, flat, compact,
}: {
  cols: Col<T>[]; rows: T[]; footer?: ReactNode; rowKey: (r: T, i: number) => string;
  rowClass?: (r: T, i: number) => string | undefined; rowStyle?: (r: T, i: number) => CSSProperties | undefined;
  maxHeight?: string; onRowClick?: (r: T) => void;
  /** Không viền/bo góc riêng (khi đã nằm sát mép trong một Card). */
  flat?: boolean;
  /** Lề ô hẹp + tiêu đề/ô được xuống dòng: vừa khung hẹp mà không phải cuộn ngang. */
  compact?: boolean;
}) {
  return (
    <div
      className={`tbl-wrap ${compact ? 'tbl-compact' : ''} scroll-thin overflow-auto overscroll-x-contain ${flat ? '' : 'rounded-2xl ring-1 ring-slate-900/[.07] shadow-[0_1px_2px_rgba(15,23,42,.04)]'}`}
      style={{ maxHeight }}
    >
      <table className="tbl">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} className={c.sticky ? 'sticky-col' : ''} style={{ width: c.width }}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={rowKey(r, i)} className={`${rowClass?.(r, i) ?? ''} ${onRowClick ? 'clickable' : ''}`} style={rowStyle?.(r, i)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
            >
              {cols.map((c) => (
                <td key={c.key} className={`${c.num ? 'num' : ''} ${c.sticky ? 'sticky-col' : ''} ${c.className?.(r, i) ?? ''}`} style={c.style?.(r, i)}>
                  {c.render(r, i)}
                </td>
              ))}
            </tr>
          ))}
          {footer}
        </tbody>
      </table>
    </div>
  );
}

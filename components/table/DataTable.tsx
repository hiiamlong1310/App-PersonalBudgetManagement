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

/** Kiểu bảng thống nhất: tiêu đề #404040, kẻ lưới mảnh, dòng tổng nền #F2F2F2, cuộn ngang với cột đầu cố định. */
export function DataTable<T>({
  cols, rows, footer, rowKey, rowClass, rowStyle, maxHeight, onRowClick,
}: {
  cols: Col<T>[]; rows: T[]; footer?: ReactNode; rowKey: (r: T, i: number) => string;
  rowClass?: (r: T, i: number) => string | undefined; rowStyle?: (r: T, i: number) => CSSProperties | undefined;
  maxHeight?: string; onRowClick?: (r: T) => void;
}) {
  return (
    <div className="overflow-auto rounded-md border border-[#bfbfbf]" style={{ maxHeight }}>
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
            <tr key={rowKey(r, i)} className={`${rowClass?.(r, i) ?? ''} ${onRowClick ? 'cursor-pointer hover:brightness-95' : ''}`} style={rowStyle?.(r, i)} onClick={onRowClick ? () => onRowClick(r) : undefined}>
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

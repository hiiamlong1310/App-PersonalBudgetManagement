// Quy ước màu số tiền: xanh = tiền vào, thu nhập, tiết kiệm; đỏ = tiền ra, chi tiêu, trả nợ.
import type { Category } from './types';

export type Tone = 'in' | 'out';

/** Vay (tiền vào) tính là xanh vì là tiền vào ví; Gửi tiết kiệm tính là xanh vì là tiết kiệm. */
export const toneOf = (c: Pick<Category, 'flow' | 'group'> | undefined): Tone | undefined =>
  !c ? undefined : c.flow === 'in' || c.group === 'Tiết kiệm' ? 'in' : 'out';

/** Lớp CSS cho một số tiền. Số âm luôn đỏ; `signed` = dương xanh, âm đỏ. */
export function toneClass(v: number | null | undefined, tone?: Tone | 'signed'): string {
  const r = v === null || v === undefined || Number.isNaN(v) ? 0 : Math.round(v);
  if (r < 0) return 'amt-out';
  if (r === 0) return '';
  if (tone === 'signed') return 'amt-in';
  return tone === 'in' ? 'amt-in' : tone === 'out' ? 'amt-out' : '';
}

/** Mức độ lớn (1–4) của một khoản so với các khoản cùng danh mục, theo phân vị. */
export const amountLevel = (pctl: number) => (pctl >= 0.75 ? 4 : pctl >= 0.5 ? 3 : pctl >= 0.25 ? 2 : 1);

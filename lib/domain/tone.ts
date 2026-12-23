// Quy ước màu số tiền: xanh = tiền vào, thu nhập, tiết kiệm; đỏ = tiền ra, chi tiêu, trả nợ.
import { ROLE } from './categories';
import type { Category } from './types';

/** in = xanh lá, out = đỏ; loan = cam (khoản Vay); save = xanh nước biển (khoản Gửi tiết kiệm). */
export type Tone = 'in' | 'out' | 'loan' | 'save';

/**
 * Màu số tiền theo danh mục. Vay, Nhận giữ hộ (tiền của người khác) → cam, Gửi tiết kiệm → xanh nước biển (nhận ra ngay khi lướt qua);
 * còn lại: tiền vào / Rút tiết kiệm → xanh lá, tiền ra → đỏ.
 */
export const toneOf = (c: Pick<Category, 'flow' | 'group' | 'order'> | undefined): Tone | undefined =>
  !c ? undefined
    : c.order === ROLE.loanIn || c.order === ROLE.holdIn ? 'loan'
      : c.order === ROLE.deposit ? 'save'
        : c.flow === 'in' || c.group === 'Tiết kiệm' ? 'in' : 'out';

/** Lớp CSS cho một số tiền. Số âm luôn đỏ; `signed` = dương xanh, âm đỏ. */
export function toneClass(v: number | null | undefined, tone?: Tone | 'signed'): string {
  const r = v === null || v === undefined || Number.isNaN(v) ? 0 : Math.round(v);
  if (r < 0) return 'amt-out';
  if (r === 0) return '';
  if (tone === 'signed') return 'amt-in';
  return tone === 'in' ? 'amt-in' : tone === 'out' ? 'amt-out' : tone === 'loan' ? 'amt-loan' : tone === 'save' ? 'amt-save' : '';
}

/** Mức độ lớn (1–4) của một khoản so với các khoản cùng danh mục, theo phân vị. */
export const amountLevel = (pctl: number) => (pctl >= 0.75 ? 4 : pctl >= 0.5 ? 3 : pctl >= 0.25 ? 2 : 1);

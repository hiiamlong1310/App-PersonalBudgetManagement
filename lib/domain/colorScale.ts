// Pha màu & thang màu theo danh mục (quy ước Ver5).

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const toHex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
export const rgbToHex = (r: number, g: number, b: number) => `#${toHex(r)}${toHex(g)}${toHex(b)}`;

/** Pha `color` với trắng: t = tỷ lệ trắng (0 = nguyên màu, 1 = trắng). */
export function mixWhite(color: string, t: number): string {
  const [r, g, b] = hexToRgb(color);
  return rgbToHex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
}
/** Pha `color` với đen: t = tỷ lệ đen. */
export function mixBlack(color: string, t: number): string {
  const [r, g, b] = hexToRgb(color);
  return rgbToHex(r * (1 - t), g * (1 - t), b * (1 - t));
}

/** Nền ô Danh mục ở Nhật ký. */
export const categoryCellBg = (color: string) => mixWhite(color, 0.8);
/** Dòng nhóm: nền = màu nhóm pha 82% trắng; chữ = màu nhóm pha 45% đen. */
export const groupRowBg = (color: string) => mixWhite(color, 0.82);
export const groupRowText = (color: string) => mixBlack(color, 0.45);

/** Phân vị (0..1) của x trong mảng `values` (tỷ lệ phần tử ≤ x; có tính chính nó). */
export function percentileRank(x: number, values: number[]): number {
  if (values.length <= 1) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  // vị trí xếp hạng trung bình của x → [0,1]
  const lo = sorted.findIndex((v) => v >= x);
  let hi = lo;
  while (hi + 1 < sorted.length && sorted[hi + 1] === x) hi++;
  return ((lo + hi) / 2) / (sorted.length - 1);
}

/** Ô Số tiền: 4 mức theo phân vị trong chính danh mục của nó. */
export function amountCellBg(color: string, pctl: number): string {
  const t = pctl >= 0.75 ? 0.5 : pctl >= 0.5 ? 0.65 : pctl >= 0.25 ? 0.78 : 0.9;
  return mixWhite(color, t);
}

/** Thang màu trắng→màu danh mục theo giá trị; giá trị lớn nhất chỉ đạt ~2/3 độ đậm. */
export function scaleBg(color: string, value: number, max: number): string {
  if (value <= 0 || max <= 0) return '#ffffff';
  return mixWhite(color, 1 - (value / max) * (2 / 3));
}

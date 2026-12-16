// Tìm phần tử trên màn hình cho hướng dẫn: chỉ tính phần tử đang NHÌN THẤY (không bị ẩn, không nằm trong vùng inert, không phải của chính lớp hướng dẫn).
export function vis(el: Element | null | undefined): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest('[inert],[data-tour-root]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}
/** Phần tử đầu tiên nhìn thấy khớp bộ chọn (bộ chọn có thể là danh sách cách nhau bằng dấu phẩy). */
export function qv(sel: string, root: ParentNode = document): HTMLElement | null {
  for (const el of root.querySelectorAll(sel)) if (vis(el)) return el as HTMLElement;
  return null;
}

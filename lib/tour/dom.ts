// Tìm phần tử trên màn hình cho hướng dẫn: chỉ tính phần tử đang NHÌN THẤY (không bị ẩn, không nằm trong vùng inert, không phải của chính lớp hướng dẫn).
export function vis(el: Element | null | undefined): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest('[inert],[data-tour-root]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}
/** Phần tử có đang là lớp trên cùng tại tâm của nó không (không bị hàng tiêu đề ghim, thanh… che). Bỏ qua lớp hướng dẫn. */
export function onTop(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
  const hit = document.elementsFromPoint(x, y).find((n) => !n.closest('[data-tour-root]'));
  return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
}
/** Phần tử đầu tiên nhìn thấy khớp bộ chọn (bộ chọn có thể là danh sách cách nhau bằng dấu phẩy). */
export function qv(sel: string, root: ParentNode = document): HTMLElement | null {
  for (const el of root.querySelectorAll(sel)) if (vis(el)) return el as HTMLElement;
  return null;
}

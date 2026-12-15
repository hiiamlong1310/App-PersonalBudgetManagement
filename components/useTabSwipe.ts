'use client';
import { useEffect, useRef, type RefObject } from 'react';

/** Lướt ngang tối thiểu (px) để tính là đổi tab, và độ "ngang" so với độ lướt dọc (dx ≥ 1.6·dy, tức lệch dưới ~32°). */
export const SWIPE_MIN = 64;
export const SWIPE_RATIO = 1.6;
/** Vùng sát mép màn hình (px) dành cho cử chỉ "quay lại" của Android: không tính là lướt đổi tab. */
export const SWIPE_EDGE = 18;

/**
 * Điểm chạm có nên để yên cho thành phần đang chạm xử lý không: ô nhập, thanh trượt, cửa sổ đang mở,
 * vùng tự xử lý lướt (`data-no-swipe`) hoặc vùng đang cuộn ngang được (bảng, dải chọn…).
 */
export function swipeBlocked(from: EventTarget | null, root?: Element | null): boolean {
  let n = from instanceof Element ? from : null;
  // `root`: phần tử tự xử lý lướt (cửa sổ nhập nhanh) → chỉ xét các thành phần nằm bên trong nó
  while (n && n !== document.body && n !== root) {
    if (n instanceof HTMLElement) {
      if (n.hasAttribute('data-no-swipe')) return true;
      const tag = n.tagName;
      // Ô nhập chữ/số/ngày, danh sách chọn: để yên. Ô tích (Lịch chi) thì vẫn cho lướt: chỉ chạm nhẹ mới đổi trạng thái.
      if (tag === 'INPUT' && !/^(checkbox|radio|button|submit)$/.test((n as HTMLInputElement).type)) return true;
      if (tag === 'TEXTAREA' || tag === 'SELECT' || n.isContentEditable) return true;
      const role = n.getAttribute('role');
      if (role === 'dialog' || role === 'slider') return true;
      const ox = getComputedStyle(n).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true;
    }
    n = n.parentElement;
  }
  return false;
}

interface Opts {
  /** Tắt hẳn (đang ở trang con, có cửa sổ mở…). */
  enabled: boolean;
  /** Địa chỉ tab bên trái / bên phải; thiếu = đang ở đầu / cuối dãy, lướt về phía đó không làm gì. */
  prev?: string;
  next?: string;
  go: (href: string) => void;
}

/**
 * Lướt ngang trên màn hình cảm ứng để đổi tab: lướt sang TRÁI → tab bên phải, lướt sang PHẢI → tab bên trái.
 * Chỉ nhận cử chỉ một ngón, đủ dài, đủ ngang, bắt đầu ngoài mép màn hình và không phải trên thành phần cần lướt riêng.
 */
export function useTabSwipe(o: Opts) {
  const cur = useRef(o);
  useEffect(() => { cur.current = o; });
  useEffect(() => {
    let s: { x: number; y: number } | null = null;
    const start = (e: TouchEvent) => {
      s = null;
      if (!cur.current.enabled || e.touches.length !== 1) return;
      if (document.documentElement.classList.contains('modal-open')) return;
      const p = e.touches[0];
      if (p.clientX < SWIPE_EDGE || p.clientX > window.innerWidth - SWIPE_EDGE) return;
      if (swipeBlocked(e.target)) return;
      s = { x: p.clientX, y: p.clientY };
    };
    const move = (e: TouchEvent) => { if (s && e.touches.length !== 1) s = null; }; // thêm ngón thứ hai (phóng to) thì bỏ
    const end = (e: TouchEvent) => {
      const a = s; s = null;
      if (!a || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - a.x;
      const dy = e.changedTouches[0].clientY - a.y;
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return;
      if (window.getSelection()?.toString()) return; // đang bôi đen chữ
      const to = dx < 0 ? cur.current.next : cur.current.prev;
      if (to) cur.current.go(to);
    };
    const cancel = () => { s = null; };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', cancel);
    };
  }, []);
}

/**
 * Lướt ngang ngay trong một cửa sổ (Nhập nhanh: Tiền chi ⇄ Tiền thu ⇄ Lịch chi). Lướt sang TRÁI → `onSwipe(1)` (mục kế tiếp),
 * sang PHẢI → `onSwipe(-1)`. Cùng ngưỡng và cùng những chỗ được bỏ qua (ô nhập, dải cuộn ngang…) như đổi tab.
 */
export function useSheetSwipe(ref: RefObject<HTMLElement | null>, enabled: boolean, onSwipe: (step: 1 | -1) => void) {
  const cur = useRef(onSwipe);
  useEffect(() => { cur.current = onSwipe; });
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let s: { x: number; y: number } | null = null;
    const start = (e: TouchEvent) => {
      s = null;
      if (e.touches.length !== 1) return;
      const p = e.touches[0];
      if (p.clientX < SWIPE_EDGE || p.clientX > window.innerWidth - SWIPE_EDGE) return;
      if (swipeBlocked(e.target, el)) return;
      s = { x: p.clientX, y: p.clientY };
    };
    const move = (e: TouchEvent) => { if (s && e.touches.length !== 1) s = null; };
    const end = (e: TouchEvent) => {
      const a = s; s = null;
      if (!a || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - a.x;
      const dy = e.changedTouches[0].clientY - a.y;
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return;
      if (window.getSelection()?.toString()) return;
      cur.current(dx < 0 ? 1 : -1);
    };
    const cancel = () => { s = null; };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
    };
  }, [ref, enabled]);
}

'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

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
      if (document.documentElement.hasAttribute('data-tour-lock')) return; // đang hướng dẫn: chỉ bước "vuốt" mới cho vuốt đổi tab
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

/** Màn hình điện thoại (cùng điều kiện với `usePhone`): chỉ ở đây cửa sổ mới đóng được bằng cách vuốt. */
const PHONE_Q = '(max-width: 767.98px), (max-height: 520px) and (pointer: coarse)';
/** Vuốt xuống từ thanh nắm tối thiểu (px) để đóng; vuốt nhanh (≥ 0,5 px/ms) thì chỉ cần FLICK_MIN. */
export const DISMISS_DOWN = 56;
const FLICK_MIN = 36;
const FLICK_SPEED = 0.5;
const FLY_MS = 200;

interface DismissOpts {
  enabled: boolean;
  /** Gọi sau khi cửa sổ đã trượt khỏi màn hình (thường là hàm đóng). */
  onDismiss: () => void;
  /** Cho vuốt từ TRÁI sang PHẢI ở bất cứ đâu trong cửa sổ (trừ ô nhập, dải cuộn ngang…) để đóng. */
  right?: boolean;
}

/**
 * Vuốt để đóng cửa sổ trên điện thoại: vuốt từ trái sang phải (trong cửa sổ), hoặc vuốt xuống bắt đầu từ vùng nắm
 * (phần tử có `data-grab`: thanh nắm + dòng tiêu đề, trừ các nút bên trong). Cửa sổ chạy theo ngón tay; thả ra đủ xa
 * (hoặc vuốt nhanh) thì trượt hẳn ra ngoài rồi gọi `onDismiss`, chưa đủ thì bật về chỗ cũ.
 * Dùng thuộc tính `translate` riêng để không đụng hiệu ứng `transform` mở cửa sổ. Trả về hàm trượt-đóng bằng mã
 * (`'x'` sang phải, `'y'` xuống) cho trường hợp cửa sổ tự nhận cử chỉ.
 */
export function useSwipeDismiss(ref: RefObject<HTMLElement | null>, o: DismissOpts): (dir: 'x' | 'y') => void {
  const cur = useRef(o);
  useEffect(() => { cur.current = o; });
  const fly = useRef<(dir: 'x' | 'y') => void>(() => {});
  // Layout effect: cửa sổ dựng sẵn (keepMounted) mở lại thì dọn kiểu dáng của lần vuốt đóng trước TRƯỚC khi vẽ
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !o.enabled) return;
    type G = { x: number; y: number; t: number; grab: boolean; right: boolean; mode: 'x' | 'y' | null };
    let g: G | null = null;
    let timers: number[] = [];
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    const ms = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FLY_MS);
    const place = (x: number, y: number, dur = 0, ease = 'ease-out') => {
      el.style.transition = dur ? `translate ${dur}ms ${ease}` : 'none';
      el.style.translate = `${x}px ${y}px`;
    };
    const reset = () => { el.style.transition = ''; el.style.translate = ''; el.style.visibility = ''; };
    reset();
    const settle = () => { place(0, 0, 220); later(reset, 240); };
    const flyOut = (dir: 'x' | 'y') => {
      clear();
      const r = el.getBoundingClientRect();
      const d = dir === 'x' ? window.innerWidth - r.left + 8 : window.innerHeight - r.top + 8;
      const dur = ms();
      place(dir === 'x' ? d : 0, dir === 'y' ? d : 0, dur, 'ease-in');
      later(() => {
        el.style.visibility = 'hidden';
        cur.current.onDismiss();
        // Nếu bên ngoài không đóng (từ chối), cửa sổ trượt về lại; còn đã đóng thì chỉ là dọn kiểu dáng.
        later(() => { el.style.visibility = ''; settle(); }, 420);
      }, dur);
    };
    fly.current = flyOut;
    const start = (e: TouchEvent) => {
      g = null;
      if (e.touches.length !== 1 || !window.matchMedia(PHONE_Q).matches) return;
      const tg = e.target instanceof Element ? e.target : null;
      if (!tg || tg.closest('[role=dialog]') !== el) return; // chạm vào cửa sổ con thì để cửa sổ con lo
      clear(); reset();
      const p = e.touches[0];
      const grab = !!tg.closest('[data-grab]') && !tg.closest('button, a, input, select, textarea, [role=tab], [role=radio]');
      const right = !!cur.current.right && p.clientX >= SWIPE_EDGE && p.clientX <= window.innerWidth - SWIPE_EDGE && !swipeBlocked(tg, el);
      if (!grab && !right) return;
      g = { x: p.clientX, y: p.clientY, t: performance.now(), grab, right, mode: null };
    };
    const move = (e: TouchEvent) => {
      if (!g) return;
      if (e.touches.length !== 1) { if (g.mode) settle(); g = null; return; }
      const dx = e.touches[0].clientX - g.x;
      const dy = e.touches[0].clientY - g.y;
      if (!g.mode) {
        const ax = Math.abs(dx), ay = Math.abs(dy);
        if (ax < 8 && ay < 8) return;
        if (g.grab && dy > 0 && dy >= ax * 1.2) g.mode = 'y';
        else if (g.right && dx > 0 && dx >= ay * SWIPE_RATIO) g.mode = 'x';
        else { g = null; return; } // cử chỉ khác (cuộn dọc…): để yên
      }
      if (e.cancelable) e.preventDefault();
      if (g.mode === 'x') place(Math.max(0, dx), 0); else place(0, Math.max(0, dy));
    };
    const end = (e: TouchEvent) => {
      const a = g; g = null;
      if (!a || !a.mode || !e.changedTouches.length) return;
      const p = e.changedTouches[0];
      const d = a.mode === 'x' ? p.clientX - a.x : p.clientY - a.y;
      const min = a.mode === 'x' ? SWIPE_MIN : DISMISS_DOWN;
      const fast = d >= FLICK_MIN && d / Math.max(1, performance.now() - a.t) >= FLICK_SPEED;
      if ((d >= min || fast) && !window.getSelection()?.toString()) flyOut(a.mode); else settle();
    };
    const cancel = () => { if (g?.mode) settle(); g = null; };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
      clear();
      fly.current = () => {};
    };
  }, [ref, o.enabled]);
  return useCallback((dir) => fly.current(dir), []);
}

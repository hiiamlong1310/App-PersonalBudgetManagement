'use client';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Giữ nguyên độ cao trang khi một khối nằm CUỐI trang co lại (đổi bộ lọc → ít dòng hơn).
 * Nếu không, trang ngắn đi và trình duyệt kéo cuộn lên: các nút lọc vừa bấm "nhảy" xuống dưới ngón tay.
 *
 * Dùng: gắn `card` vào khối co giãn, đặt `<div ref={pad} aria-hidden />` ngay dưới nó, gọi `hold()` TRƯỚC khi đổi bộ lọc,
 * và truyền bộ lọc làm `dep`. Đệm (card + pad = đỉnh cao nhất đã thấy) tự bỏ khi người dùng cuộn lên khỏi vùng cần đệm,
 * lúc đó bỏ đệm không làm gì dịch chuyển nên không ai nhận ra.
 */
export function useHoldHeight<T extends HTMLElement>(dep: unknown) {
  const card = useRef<T>(null);
  const pad = useRef<HTMLDivElement>(null);
  const peak = useRef(0);
  const set = (px: number) => { if (pad.current) pad.current.style.height = `${Math.max(0, Math.round(px))}px`; };

  /** Gọi ngay trước khi đổi bộ lọc (cùng một lượt xử lý sự kiện, trước khi trình duyệt tính lại bố cục):
   *  cho đệm thêm đúng bằng độ cao thẻ hiện tại → trang không thể ngắn lại dù thẻ co về mức nhỏ nhất. */
  const hold = useCallback(() => {
    const c = card.current;
    if (c) set((pad.current?.offsetHeight ?? 0) + c.offsetHeight);
  }, []);

  // Sau khi đổi: đệm chính xác = đỉnh − độ cao thẻ mới
  useLayoutEffect(() => {
    const c = card.current;
    if (!c) return;
    const h = c.offsetHeight;
    peak.current = Math.max(peak.current, h);
    set(peak.current - h);
  }, [dep]);

  useEffect(() => {
    let raf = 0;
    // Mép trên của đệm đã nằm dưới đáy màn hình → bỏ đệm không làm trang ngắn lại tới chỗ đang xem
    const relax = () => {
      raf = 0;
      const p = pad.current, c = card.current;
      if (!p || !c || p.offsetHeight === 0) return;
      if (p.getBoundingClientRect().top >= window.innerHeight + 2) { peak.current = c.offsetHeight; set(0); }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(relax); };
    // Đổi bề rộng màn hình / xoay máy: độ cao cũ không còn đúng. (Chỉ xét bề rộng: thanh địa chỉ ẩn/hiện khi cuộn cũng gây resize chiều cao.)
    let w = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === w) return;
      w = window.innerWidth;
      const c = card.current;
      if (c) { peak.current = c.offsetHeight; set(0); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResize); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return { card, pad, hold };
}

'use client';
import { useEffect, useState } from 'react';

/** true khi màn hình khớp media query (chỉ chạy phía trình duyệt). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(query).matches));
  useEffect(() => {
    const m = window.matchMedia(query);
    const h = () => setOn(m.matches);
    h();
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, [query]);
  return on;
}

/** Điện thoại (đứng hoặc nằm ngang): dùng danh sách gọn thay cho bảng nhiều cột. */
export const PHONE_QUERY = '(max-width: 767.98px), (max-height: 520px) and (pointer: coarse)';
export const usePhone = () => useMedia(PHONE_QUERY);

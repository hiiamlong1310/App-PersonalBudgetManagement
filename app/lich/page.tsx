'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Lịch chi đã gộp vào trang Ngân sách: giữ đường dẫn cũ để không bị lỗi khi mở lại. */
export default function CalendarMoved() {
  const router = useRouter();
  useEffect(() => { router.replace('/ngan-sach/#lich'); }, [router]);
  return null;
}

'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuick } from '@/components/Shell';

/** Lịch chi giờ là cửa sổ mở từ nút nổi: đường dẫn cũ về Hôm nay và mở cửa sổ lịch. */
export default function CalendarMoved() {
  const router = useRouter();
  const { openCalendar } = useQuick();
  useEffect(() => { router.replace('/'); openCalendar(); }, [router, openCalendar]);
  return null;
}

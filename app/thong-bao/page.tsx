'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuick } from '@/components/Shell';

/**
 * Thông báo giờ là cửa sổ nổi (nút chuông). Đường dẫn này còn lại cho thông báo đẩy và liên kết cũ:
 * chuyển về Hôm nay và mở cửa sổ Thông báo.
 */
export default function NoticeRedirect() {
  const router = useRouter();
  const { openNotice } = useQuick();
  useEffect(() => {
    openNotice();
    router.replace('/');
  }, [openNotice, router]);
  return null;
}

'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Trang Lưu trữ Kỳ 10 đã bỏ: đường dẫn cũ chuyển về Hôm nay. */
export default function ArchiveRemoved() {
  const router = useRouter();
  useEffect(() => { router.replace('/'); }, [router]);
  return null;
}

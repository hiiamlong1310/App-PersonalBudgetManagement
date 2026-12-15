'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { useSwipeDismiss } from '@/components/useTabSwipe';
import { t } from '@/lib/i18n';

/**
 * Khung cửa sổ nổi dùng chung (Thông báo, Giao diện & ngôn ngữ): nổi trên trang đang xem,
 * chạm ra ngoài / Esc để ẩn. Nằm dưới thanh trên (có các nút mở cửa sổ) và thanh điều hướng.
 */
export function PopPanel({ label, onClose, escape = true, className = '', children, ...data }: {
  label: string; onClose: () => void; escape?: boolean; className?: string; children: ReactNode;
} & Record<`data-${string}`, string | undefined>) {
  const box = useRef<HTMLElement>(null);
  // Điện thoại: vuốt từ trái sang phải trong cửa sổ, hoặc vuốt xuống từ dòng tiêu đề (`data-grab`) để ẩn
  useSwipeDismiss(box, { enabled: true, onDismiss: onClose, right: true });
  useEffect(() => {
    if (!escape) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [escape, onClose]);

  return (
    <>
      <div className="fixed inset-0 z-[19]" onClick={onClose} aria-hidden="true" data-pop-backdrop="" />
      <section
        ref={box} role="dialog" aria-label={t(label)} {...data}
        style={{ animation: 'pop-in .22s ease-out both' }}
        className={`glass-strong fixed inset-x-3 top-[calc(env(safe-area-inset-top)+62px)] z-[25] flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-164px)] flex-col overflow-hidden rounded-[24px] desk:inset-x-auto desk:right-7 desk:top-[58px] desk:max-h-[calc(100dvh-76px)] desk:w-[29rem] short:left-[calc(env(safe-area-inset-left)+5.5rem)]! short:right-3! short:top-2! short:max-h-[calc(100dvh-16px)]! short:w-auto! ${className}`}
      >
        {children}
      </section>
    </>
  );
}

'use client';
import { useEffect, useState } from 'react';
import { Quote } from 'lucide-react';
import { t } from '@/lib/i18n';

/**
 * Màn hình chờ khi chuyển tab: khung xương giao diện + thanh tiến trình chạy đúng `ms` mili giây,
 * kèm câu nhắc "suy nghĩ 5 giây trước khi tiêu xài" và số giây còn lại.
 */
export function RouteVeil({ ms }: { ms: number }) {
  const total = Math.max(1, Math.round(ms / 1000));
  const [left, setLeft] = useState(total);
  useEffect(() => {
    const id = window.setInterval(() => setLeft((n) => Math.max(1, n - 1)), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div role="status" aria-live="polite" aria-busy="true" data-route-veil="" className="fade-in">
      <span className="sr-only">{t('Đang tải…')}</span>
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[3px] overflow-hidden desk:left-[17.5rem]">
        <div className="veil-bar h-full rounded-r-full bg-gradient-to-r from-brand-400 to-brand2-500" style={{ animationDuration: `${ms}ms` }} />
      </div>
      <div aria-hidden="true" className="space-y-3 opacity-70">
        <div className="sk h-[168px] rounded-[26px]" />
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="sk h-[240px] rounded-[22px]" />
          <div className="sk hidden h-[240px] rounded-[22px] lg:block" />
        </div>
        <div className="sk h-[120px] rounded-[22px]" />
        <div className="sk h-[180px] rounded-[22px]" />
      </div>
      <figure
        data-veil-quote=""
        className="glass-strong pointer-events-none fixed left-1/2 top-[42%] z-[25] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[26px] px-6 pb-5 pt-6 text-center desk:left-[calc(50%+8.75rem)]"
      >
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-brand-600/10 text-brand-700"><Quote size={18} strokeWidth={2.4} aria-hidden="true" /></span>
        <blockquote className="text-pretty font-display text-[17px] font-semibold leading-snug text-ink">
          {t('Trước khi tiêu xài, hãy suy nghĩ trong vòng 5 giây để xem việc ấy có xứng đáng không?')}
        </blockquote>
        <div className="amt mt-3 font-display text-[28px] font-bold leading-none text-brand-700" data-veil-count="">{left}</div>
      </figure>
    </div>
  );
}

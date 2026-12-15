'use client';
import { useEffect, useState } from 'react';
import { Quote } from 'lucide-react';
import { t } from '@/lib/i18n';
import { nextQuote, quoteBy, quoteText } from '@/lib/quotes';

/**
 * Màn hình chờ khi chuyển tab: khung xương giao diện + thanh tiến trình chạy đúng `ms` mili giây,
 * kèm một câu trích dẫn về tiền bạc (lấy lần lượt từ kho, mỗi lần một câu khác) và số giây còn lại.
 * `dir` = chiều đổi tab (1: sang tab bên phải, -1: sang tab bên trái, 0: không rõ) để thẻ câu trượt vào đúng phía.
 */
export function RouteVeil({ ms, dir = 0 }: { ms: number; dir?: -1 | 0 | 1 }) {
  const total = Math.max(1, Math.round(ms / 1000));
  const [left, setLeft] = useState(total);
  const [q] = useState(nextQuote);
  useEffect(() => {
    const id = window.setInterval(() => setLeft((n) => Math.max(1, n - 1)), 1000);
    return () => window.clearInterval(id);
  }, []);
  const text = quoteText(q);
  const by = quoteBy(q);
  // Câu dài thì chữ nhỏ hơn một chút để vẫn gọn trong khung ở màn hình 330px
  const size = text.length <= 60 ? 'text-[19px]' : text.length <= 100 ? 'text-[17px]' : 'text-[15.5px]';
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
        data-veil-quote="" data-quote-id={q.id} data-dir={dir}
        className={`glass-strong pointer-events-none fixed left-1/2 top-[42%] z-[25] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[26px] px-6 pb-5 pt-6 text-center desk:left-[calc(50%+8.75rem)] ${dir > 0 ? 'veil-in-r' : dir < 0 ? 'veil-in-l' : ''}`}
      >
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-brand-600/10 text-brand-700"><Quote size={18} strokeWidth={2.4} aria-hidden="true" /></span>
        <blockquote data-veil-text="" className={`text-pretty font-display ${size} font-semibold leading-snug text-ink`}>{text}</blockquote>
        {by && <figcaption data-veil-by="" className="mt-2 text-[13px] font-medium text-muted">— {by}</figcaption>}
        <div className="amt mt-3 font-display text-[28px] font-bold leading-none text-brand-700" data-veil-count="">{left}</div>
      </figure>
    </div>
  );
}

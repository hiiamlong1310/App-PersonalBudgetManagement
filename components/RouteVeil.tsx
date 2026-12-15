'use client';
import { t } from '@/lib/i18n';

/**
 * Màn hình chờ khi chuyển tab: khung xương giao diện + thanh tiến trình chạy đúng `ms` mili giây,
 * để người dùng thấy cảnh chuyển mượt thay vì trang bật ra đột ngột.
 */
export function RouteVeil({ ms }: { ms: number }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" data-route-veil="" className="fade-in">
      <span className="sr-only">{t('Đang tải…')}</span>
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[3px] overflow-hidden desk:left-[17.5rem]">
        <div className="veil-bar h-full rounded-r-full bg-gradient-to-r from-brand-400 to-brand2-500" style={{ animationDuration: `${ms}ms` }} />
      </div>
      <div aria-hidden="true" className="space-y-3">
        <div className="sk h-[168px] rounded-[26px]" />
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="sk h-[240px] rounded-[22px]" />
          <div className="sk hidden h-[240px] rounded-[22px] lg:block" />
        </div>
        <div className="sk h-[120px] rounded-[22px]" />
        <div className="sk h-[180px] rounded-[22px]" />
      </div>
    </div>
  );
}

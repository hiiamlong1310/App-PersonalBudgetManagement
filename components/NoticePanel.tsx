'use client';
import { useEffect, useMemo } from 'react';
import { Bell, CheckCheck, CircleCheck, TriangleAlert, X } from 'lucide-react';
import { AdviceList } from '@/components/AdviceList';
import { PushSettings } from '@/components/PushSettings';
import { UpcomingEvents, UpcomingPlan } from '@/components/UpcomingCards';
import { Card, IconAction } from '@/components/ui';
import { buildAdvice, type Advice } from '@/lib/domain/advice';
import { fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { adviceReadKey, eventReadKey, noticeKeys, planReadKey, upcomingEvents, upcomingPlan } from '@/lib/domain/notice';
import { buildToday, type TodayReport } from '@/lib/domain/today';
import { t } from '@/lib/i18n';
import { markRead, useRead } from '@/lib/prefs';
import { useApp } from '@/lib/storage/store';

const Count = ({ n }: { n: number }) => (
  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600/12 px-2 text-[12.5px] font-bold text-brand-800">{n}</span>
);

/** Số thông báo chưa đọc (đếm trên chuông). Dùng chung cho Shell và cửa sổ thông báo. */
export function useUnread(d: TodayReport): { keys: string[]; unread: number } {
  const { model } = useApp();
  const read = useRead();
  const keys = useMemo(() => noticeKeys(model, d), [model, d]);
  return { keys, unread: keys.filter((k) => !read.has(k)).length };
}

/**
 * Cửa sổ Thông báo: bật/tắt bằng nút chuông, nổi trên trang đang xem (không chuyển tab).
 * Chạm vào cảnh báo để xem chi tiết = đã đọc; mỗi thông báo có nút đánh dấu đã đọc / chưa đọc.
 */
export function NoticePanel({ onClose, onOpenWhy, escape }: { onClose: () => void; onOpenWhy: (a: Advice) => void; escape: boolean }) {
  const { model, today } = useApp();
  const d = useMemo(() => buildToday(model, today), [model, today]);
  const advice = useMemo(() => buildAdvice(d), [d]);
  const read = useRead();
  const { unread } = useUnread(d);
  const isRead = (k: string) => read.has(k);
  const toggle = (k: string) => markRead([k], !read.has(k));

  useEffect(() => {
    if (!escape) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [escape, onClose]);

  const markAll = () => {
    markRead([
      ...advice.map((a) => adviceReadKey(today, a)),
      ...upcomingPlan(model, d).map((p) => planReadKey(p.date)),
      ...upcomingEvents(model, today).map((e) => eventReadKey(e.date, e.event)),
    ]);
  };

  return (
    <>
      {/* Chạm ra ngoài để ẩn; nằm dưới thanh trên (có nút chuông) và thanh điều hướng */}
      <div className="fixed inset-0 z-[19]" onClick={onClose} aria-hidden="true" data-notice-backdrop="" />
      <section
        role="dialog" aria-label={t('Thông báo')} data-notice-panel=""
        style={{ animation: 'pop-in .22s ease-out both' }}
        className="glass-strong fixed inset-x-3 top-[calc(env(safe-area-inset-top)+62px)] z-[25] flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-164px)] flex-col overflow-hidden rounded-[24px] desk:inset-x-auto desk:right-7 desk:top-[58px] desk:max-h-[calc(100dvh-76px)] desk:w-[29rem] short:left-[calc(env(safe-area-inset-left)+5.5rem)]! short:right-3! short:top-2! short:max-h-[calc(100dvh-16px)]! short:w-auto!"
      >
        <header className="flex items-center gap-2 px-4 pb-2 pt-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600/10 text-brand-700"><Bell size={17} strokeWidth={2.2} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1 leading-tight">
            <h2 className="font-display text-[16px] font-bold text-ink">{t('Thông báo')}</h2>
            <p className="truncate text-[12px] text-muted" data-unread={unread}>
              {t('{wd}, {date}', { wd: t(WEEKDAY_LABEL[weekday(today)]), date: fmtDM(today) })} · {unread > 0 ? t('{n} chưa đọc', { n: unread }) : t('Đã đọc hết')}
            </p>
          </div>
          <IconAction label={t('Đánh dấu tất cả đã đọc')} kind="tint" onClick={markAll} data-mark-all=""><CheckCheck size={19} aria-hidden="true" /></IconAction>
          <IconAction label={t('Ẩn thông báo')} kind="ghost" onClick={onClose} data-notice-close=""><X size={20} aria-hidden="true" /></IconAction>
        </header>

        <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-3">
          <Card title={t('Cảnh báo hôm nay')} icon={TriangleAlert} right={advice.length > 0 ? <Count n={advice.length} /> : undefined}>
            {advice.length > 0 ? (
              <>
                <AdviceList
                  items={advice} max={advice.length} onOpen={onOpenWhy}
                  isRead={(a) => isRead(adviceReadKey(today, a))} onToggleRead={(a) => toggle(adviceReadKey(today, a))}
                />
                <p className="mt-2 text-[12.5px] text-faint">{t('Chạm vào một cảnh báo để xem vì sao.')} {t('Xem chi tiết là đã đọc.')}</p>
              </>
            ) : (
              <p className="flex items-center gap-2 py-2 text-[14px] text-muted">
                <CircleCheck size={18} className="text-[var(--money-in)]" aria-hidden="true" />{t('Hôm nay không có cảnh báo nào.')}
              </p>
            )}
          </Card>
          <UpcomingPlan d={d} today={today} isRead={isRead} onToggleRead={toggle} />
          <UpcomingEvents today={today} isRead={isRead} onToggleRead={toggle} />
          <PushSettings />
        </div>
      </section>
    </>
  );
}

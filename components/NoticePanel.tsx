'use client';
import { useMemo } from 'react';
import { Bell, CheckCheck, CircleCheck, TriangleAlert, X } from 'lucide-react';
import { AdviceList } from '@/components/AdviceList';
import { PopPanel } from '@/components/PopPanel';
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

  const markAll = () => {
    markRead([
      ...advice.map((a) => adviceReadKey(today, a)),
      ...upcomingPlan(model, d).map((p) => planReadKey(p.date)),
      ...upcomingEvents(model, today).map((e) => eventReadKey(e.date, e.event)),
    ]);
  };

  return (
    <PopPanel label="Thông báo" onClose={onClose} escape={escape} data-notice-panel="">
        <header className="flex items-center gap-2 px-3 pb-2 pt-2.5 sm:px-4 sm:pt-3">
          <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600/10 text-brand-700 sm:flex"><Bell size={17} strokeWidth={2.2} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1 leading-tight">
            <h2 className="font-display text-[16px] font-bold text-ink">{t('Thông báo')}</h2>
            <p className="truncate text-[12px] text-muted" data-unread={unread}>
              {t('{wd}, {date}', { wd: t(WEEKDAY_LABEL[weekday(today)]), date: fmtDM(today) })} · {unread > 0 ? t('{n} chưa đọc', { n: unread }) : t('Đã đọc hết')}
            </p>
          </div>
          <IconAction label={t('Đánh dấu tất cả đã đọc')} kind="tint" onClick={markAll} data-mark-all=""><CheckCheck size={19} aria-hidden="true" /></IconAction>
          <IconAction label={t('Ẩn thông báo')} kind="ghost" onClick={onClose} data-notice-close=""><X size={20} aria-hidden="true" /></IconAction>
        </header>

        <div className="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-2 pb-2 sm:space-y-3 sm:px-3 sm:pb-3">
          <Card title={t('Cảnh báo hôm nay')} icon={TriangleAlert} right={advice.length > 0 ? <Count n={advice.length} /> : undefined}>
            {advice.length > 0 ? (
              <>
                <AdviceList
                  items={advice} max={advice.length} onOpen={onOpenWhy}
                  isRead={(a) => isRead(adviceReadKey(today, a))} onToggleRead={(a) => toggle(adviceReadKey(today, a))}
                />
                <p className="mt-2 text-[12px] text-faint sm:text-[12.5px]">{t('Chạm vào một cảnh báo để xem vì sao.')} {t('Xem chi tiết là đã đọc.')}</p>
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
    </PopPanel>
  );
}

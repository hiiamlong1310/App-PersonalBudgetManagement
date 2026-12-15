'use client';
import { useMemo } from 'react';
import { CalendarClock, CalendarDays, CalendarHeart } from 'lucide-react';
import { useQuick } from '@/components/Shell';
import { Card, IconAction } from '@/components/ui';
import { diffDays, fmtDM, WEEKDAY_LABEL, weekday, type ISODate } from '@/lib/domain/dates';
import { eventReadKey, planReadKey, upcomingEvents, upcomingPlan } from '@/lib/domain/notice';
import { ReadBtn } from '@/components/ReadBtn';
import type { TodayReport } from '@/lib/domain/today';
import { fmtK } from '@/lib/format';
import { cn, pick, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function DateChip({ date, today }: { date: ISODate; today: boolean }) {
  const dm = fmtDM(date);
  return (
    <span className={`flex w-12 shrink-0 flex-col items-center rounded-xl py-1 leading-none ${today ? 'bg-brand-600 text-white' : 'bg-brand-600/10 text-brand-800'}`}>
      <span className="font-display text-[16px] font-bold tabular">{dm.slice(0, 2)}</span>
      <span className="mt-0.5 text-[10.5px] font-semibold">{pick(`th ${dm.slice(3)}`, MONTH_EN[Number(dm.slice(3)) - 1], `${Number(dm.slice(3))}월`, `${Number(dm.slice(3))}月`)}</span>
    </span>
  );
}

const Count = ({ n }: { n: number }) => (
  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600/12 px-2 text-[12.5px] font-bold text-brand-800">{n}</span>
);

function useLeft(today: ISODate) {
  return (date: ISODate) => {
    const n = diffDays(date, today);
    return n === 0 ? t('Hôm nay') : n === 1 ? t('Ngày mai') : t('Còn {n} ngày', { n });
  };
}

/** Lịch chi sắp tới: các ngày đã đánh dấu ở Lịch từ hôm nay đến hết kỳ + mức được chi mỗi lần. Dùng ở Hôm nay và Thông báo. */
export function UpcomingPlan({ d, today, isRead, onToggleRead }: { d: TodayReport; today: ISODate; isRead?: (key: string) => boolean; onToggleRead?: (key: string) => void }) {
  const { model } = useApp();
  const { openCalendar } = useQuick();
  const plan = useMemo(() => upcomingPlan(model, d), [model, d]);
  const left = useLeft(today);
  return (
    <Card
      title={t('Lịch chi sắp tới')} icon={CalendarClock} right={plan.length > 0 ? <Count n={plan.length} /> : undefined}
      hint={t('Các ngày đã đánh dấu ở Lịch từ hôm nay đến hết kỳ ({end}). Số tiền = mức được chi mỗi lần nếu từ nay chi đúng mức.', { end: fmtDM(d.end) })}
    >
      {plan.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 py-1">
          <p className="text-[14px] text-faint">{t('Chưa đánh dấu ngày nào đến hết kỳ.')}</p>
          <IconAction label={t('Mở lịch')} onClick={openCalendar}><CalendarDays size={19} aria-hidden="true" /></IconAction>
        </div>
      ) : (
        <ul className="stagger space-y-1.5" aria-label={t('Lịch chi sắp tới')}>
          {plan.map((p) => (
            <li key={p.date} data-read={isRead?.(planReadKey(p.date)) ?? false} data-plan-day={p.date} className={`flex items-center gap-2.5 rounded-2xl bg-white/60 px-2.5 py-1.5 ring-1 sm:gap-3 sm:px-3 sm:py-2 ring-slate-900/[.05] transition-opacity duration-200 ${isRead?.(planReadKey(p.date)) ? 'opacity-60' : ''}`}>
              <DateChip date={p.date} today={p.date === today} />
              <div className="min-w-0 flex-1">
                <div className={`text-[12px] font-semibold ${p.date === today ? 'text-brand-700' : 'text-faint'}`}>{t(WEEKDAY_LABEL[weekday(p.date)])} · {left(p.date)}</div>
                {p.items.map((it) => (
                  <div key={it.order} className="flex items-baseline justify-between gap-2 text-[14px]">
                    <span className="inline-flex min-w-0 items-center gap-2 font-medium text-ink">
                      <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: it.color }} aria-hidden="true" />
                      <span className="truncate">{cn(it.name)}</span>
                    </span>
                    {it.per > 0
                      ? <span className="amt shrink-0 font-semibold text-ink-2">{t('{x}/lần', { x: fmtK(it.per) })}</span>
                      : <span className="shrink-0 text-[13px] font-semibold text-[var(--money-out)]">{t('Hết quỹ')}</span>}
                  </div>
                ))}
              </div>
              {onToggleRead && <ReadBtn read={isRead?.(planReadKey(p.date)) ?? false} onToggle={() => onToggleRead(planReadKey(p.date))} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Nhắc việc 14 ngày tới. */
export function UpcomingEvents({ today, isRead, onToggleRead }: { today: ISODate; isRead?: (key: string) => boolean; onToggleRead?: (key: string) => void }) {
  const { model } = useApp();
  const events = useMemo(() => upcomingEvents(model, today), [model, today]);
  const left = useLeft(today);
  return (
    <Card title={t('Nhắc việc 14 ngày tới')} icon={CalendarHeart} right={events.length > 0 ? <Count n={events.length} /> : undefined}>
      {events.length === 0 ? <p className="py-1 text-[14px] text-faint">{t('Không có sự kiện nào.')}</p> : (
        <ul className="stagger space-y-1.5" aria-label={t('Nhắc việc 14 ngày tới')}>
          {events.map((r) => (
            <li key={r.date + r.event} data-read={isRead?.(eventReadKey(r.date, r.event)) ?? false} data-event-day={r.date} className={`flex items-center gap-2.5 rounded-2xl bg-white/60 px-2.5 py-1.5 ring-1 sm:gap-3 sm:px-3 sm:py-2 ring-slate-900/[.05] transition-opacity duration-200 ${isRead?.(eventReadKey(r.date, r.event)) ? 'opacity-60' : ''}`}>
              <DateChip date={r.date} today={r.date === today} />
              <div className="min-w-0 flex-1">
                <div className={`text-[12px] font-semibold ${r.date === today ? 'text-brand-700' : 'text-faint'}`}>{t(WEEKDAY_LABEL[weekday(r.date)])} · {left(r.date)}</div>
                <div className="text-pretty text-[14px] font-medium leading-snug text-ink">{r.event}</div>
              </div>
              {onToggleRead && <ReadBtn read={isRead?.(eventReadKey(r.date, r.event)) ?? false} onToggle={() => onToggleRead(eventReadKey(r.date, r.event))} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

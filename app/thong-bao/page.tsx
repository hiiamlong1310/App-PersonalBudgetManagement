'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, CalendarDays, CircleCheck, TriangleAlert, CalendarHeart } from 'lucide-react';
import { AdviceDetail } from '@/components/AdviceDetail';
import { AdviceList, adviceKey } from '@/components/AdviceList';
import { PushSettings } from '@/components/PushSettings';
import { Card, PageTitle } from '@/components/ui';
import { buildAdvice, type Advice } from '@/lib/domain/advice';
import { diffDays, fmtDM, WEEKDAY_LABEL, weekday, type ISODate } from '@/lib/domain/dates';
import { upcomingEvents, upcomingPlan } from '@/lib/domain/notice';
import { buildToday } from '@/lib/domain/today';
import { fmtK } from '@/lib/format';
import { pick, t } from '@/lib/i18n';
import { useMedia } from '@/lib/useMedia';
import { useApp } from '@/lib/storage/store';

const WHY_KEY = 'notice.why';
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function DateChip({ date, today }: { date: ISODate; today: boolean }) {
  const dm = fmtDM(date);
  return (
    <span className={`flex w-12 shrink-0 flex-col items-center rounded-xl py-1 leading-none ${today ? 'bg-brand-600 text-white' : 'bg-brand-600/10 text-brand-800'}`}>
      <span className="font-display text-[16px] font-bold tabular">{dm.slice(0, 2)}</span>
      <span className="mt-0.5 text-[10.5px] font-semibold">{pick(`th ${dm.slice(3)}`, MONTH_EN[Number(dm.slice(3)) - 1])}</span>
    </span>
  );
}

const Count = ({ n }: { n: number }) => (
  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600/12 px-2 text-[12.5px] font-bold text-brand-800">{n}</span>
);

/** Tab Thông báo: cảnh báo hôm nay + kế hoạch sắp tới (lịch chi, nhắc việc) + bật thông báo 7 giờ sáng. */
export default function NoticePage() {
  const { model, today } = useApp();
  const d = useMemo(() => buildToday(model, today), [model, today]);
  const advice = useMemo(() => buildAdvice(d), [d]);
  const plan = useMemo(() => upcomingPlan(model, d), [model, d]);
  const events = useMemo(() => upcomingEvents(model, today), [model, today]);
  const [why, setWhy] = useState<Advice | null>(null);
  // Máy tính rộng: khung bật thông báo nằm dưới cảnh báo; điện thoại: cuối trang
  const wide = useMedia('(min-width: 1024px)');

  // Quay lại từ Nhật ký/Lịch (hoặc vuốt back): mở lại đúng báo cáo "vì sao" đang xem
  const pending = useRef<string | null>(null);
  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(WHY_KEY) ?? 'null') as { key: string } | null;
      if (v) pending.current = v.key;
    } catch { /* không có sessionStorage: bỏ qua */ }
  }, []);
  useEffect(() => {
    if (!pending.current) return;
    const a = advice.find((x) => adviceKey(x) === pending.current);
    if (a || advice.length) pending.current = null;
    if (a) setWhy(a);
  }, [advice]);
  const openWhy = useCallback((a: Advice) => {
    setWhy(a);
    try { sessionStorage.setItem(WHY_KEY, JSON.stringify({ key: adviceKey(a) })); } catch { /* bỏ qua */ }
  }, []);
  const leaveWhy = useCallback(() => setWhy(null), []);
  const closeWhy = useCallback(() => {
    setWhy(null);
    try { sessionStorage.removeItem(WHY_KEY); } catch { /* bỏ qua */ }
  }, []);

  const left = (date: ISODate) => {
    const n = diffDays(date, today);
    return n === 0 ? t('Hôm nay') : n === 1 ? t('Ngày mai') : t('Còn {n} ngày', { n });
  };

  return (
    <>
      <PageTitle title={t('Thông báo')} sub={t('{wd}, {date}', { wd: t(WEEKDAY_LABEL[weekday(today)]), date: fmtDM(today) })} />

      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <Card title={t('Cảnh báo hôm nay')} icon={TriangleAlert} right={advice.length > 0 ? <Count n={advice.length} /> : undefined}>
            {advice.length > 0 ? (
              <>
                <AdviceList items={advice} max={advice.length} onOpen={openWhy} />
                <p className="mt-2 text-[12.5px] text-faint">{t('Chạm vào một cảnh báo để xem vì sao.')}</p>
              </>
            ) : (
              <p className="flex items-center gap-2 py-2 text-[14px] text-muted">
                <CircleCheck size={18} className="text-[var(--money-in)]" aria-hidden="true" />{t('Hôm nay không có cảnh báo nào.')}
              </p>
            )}
          </Card>
          {wide && <PushSettings />}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <Card
            title={t('Lịch chi sắp tới')} icon={CalendarClock} right={plan.length > 0 ? <Count n={plan.length} /> : undefined}
            hint={t('Các ngày đã đánh dấu ở Lịch từ hôm nay đến hết kỳ ({end}). Số tiền = mức được chi mỗi lần nếu từ nay chi đúng mức.', { end: fmtDM(d.end) })}
          >
            {plan.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 py-1">
                <p className="text-[14px] text-faint">{t('Chưa đánh dấu ngày nào đến hết kỳ.')}</p>
                <Link href="/ngan-sach/#lich" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13.5px] font-semibold text-ink ring-1 ring-slate-900/10 transition hover:bg-slate-50 active:scale-[.98]">
                  <CalendarDays size={15} aria-hidden="true" />{t('Mở lịch')}
                </Link>
              </div>
            ) : (
              <ul className="stagger space-y-1.5" aria-label={t('Lịch chi sắp tới')}>
                {plan.map((p) => (
                  <li key={p.date} className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2 ring-1 ring-slate-900/[.05]">
                    <DateChip date={p.date} today={p.date === today} />
                    <div className="min-w-0 flex-1">
                      <div className={`text-[12px] font-semibold ${p.date === today ? 'text-brand-700' : 'text-faint'}`}>{t(WEEKDAY_LABEL[weekday(p.date)])} · {left(p.date)}</div>
                      {p.items.map((it) => (
                        <div key={it.order} className="flex items-baseline justify-between gap-2 text-[14px]">
                          <span className="inline-flex min-w-0 items-center gap-2 font-medium text-ink">
                            <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: it.color }} aria-hidden="true" />
                            <span className="truncate">{it.name}</span>
                          </span>
                          {it.per > 0
                            ? <span className="amt shrink-0 font-semibold text-ink-2">{t('{x}/lần', { x: fmtK(it.per) })}</span>
                            : <span className="shrink-0 text-[13px] font-semibold text-[var(--money-out)]">{t('Hết quỹ')}</span>}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t('Nhắc việc 14 ngày tới')} icon={CalendarHeart} right={events.length > 0 ? <Count n={events.length} /> : undefined}>
            {events.length === 0 ? <p className="py-1 text-[14px] text-faint">{t('Không có sự kiện nào.')}</p> : (
              <ul className="stagger space-y-1.5" aria-label={t('Nhắc việc 14 ngày tới')}>
                {events.map((r) => (
                  <li key={r.date + r.event} className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2 ring-1 ring-slate-900/[.05]">
                    <DateChip date={r.date} today={r.date === today} />
                    <div className="min-w-0 flex-1">
                      <div className={`text-[12px] font-semibold ${r.date === today ? 'text-brand-700' : 'text-faint'}`}>{t(WEEKDAY_LABEL[weekday(r.date)])} · {left(r.date)}</div>
                      <div className="text-pretty text-[14px] font-medium leading-snug text-ink">{r.event}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {!wide && <PushSettings />}
        </div>
      </div>

      <AdviceDetail advice={why} report={d} onClose={closeWhy} onLeave={leaveWhy} />
    </>
  );
}

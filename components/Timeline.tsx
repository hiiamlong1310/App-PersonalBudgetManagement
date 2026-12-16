'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, CalendarRange, LocateFixed } from 'lucide-react';
import { Card } from '@/components/ui';
import { diffDays, fmtDM, WEEKDAY_LABEL, weekday, type ISODate } from '@/lib/domain/dates';
import { periodTimeline, type TimelineDay } from '@/lib/domain/notice';
import type { TodayReport } from '@/lib/domain/today';
import { fmtK } from '@/lib/format';
import { cn, pick, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

const SPEND = '#2563eb'; // chấm xanh: ngày có lịch chi
const EVENT = '#f59e0b'; // chấm cam: ngày có nhắc việc
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
const DAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const SHOW = 7; // mặc định thấy 7 ngày kể từ hôm nay

const short = (d: ISODate) => {
  const w = weekday(d);
  return pick(w === 0 ? 'CN' : `T${w + 1}`, ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][w], DAY_KO[w], DAY_ZH[w]);
};

function Dot({ color, className = '' }: { color: string; className?: string }) {
  return <i aria-hidden="true" className={`block h-2.5 w-2.5 rounded-full ring-2 ring-white ${className}`} style={{ background: color }} />;
}

/**
 * Time-Line của kỳ (tab Hôm nay): dải ngày cuộn ngang, mở sẵn từ hôm nay (7 ngày).
 * Chấm xanh = ngày có lịch chi, chấm cam = ngày có nhắc việc (có cả hai thì 2 chấm). Chạm một ngày để xem chi tiết.
 */
export function Timeline({ d, today, onPick }: { d: TodayReport; today: ISODate; onPick?: (order: number) => void }) {
  const { model } = useApp();
  const days = useMemo(() => periodTimeline(model, d), [model, d]);
  const [sel, setSel] = useState<ISODate>(d.date);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const first = useRef(true);
  const todayIdx = Math.max(0, days.findIndex((x) => x.isToday));
  const cell = w > 0 ? Math.min(128, Math.max(48, w / SHOW)) : 52;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setW(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Mở ra là đứng sẵn ở hôm nay (cột đầu tiên); đổi kích thước thì giữ nguyên vị trí hôm nay nếu chưa ai cuộn
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || w === 0) return;
    if (first.current) { el.scrollLeft = todayIdx * cell; first.current = false; }
  }, [w, cell, todayIdx]);
  useEffect(() => { setSel(d.date); }, [d.date, d.period]);

  const toToday = () => {
    setSel(d.date);
    box.current?.scrollTo({ left: todayIdx * cell, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const cur = days.find((x) => x.date === sel) ?? days[todayIdx];
  const rel = (x: TimelineDay) => {
    const n = diffDays(x.date, today);
    return n === 0 ? t('Hôm nay') : n === 1 ? t('Ngày mai') : n < 0 ? t('Đã qua') : t('Còn {n} ngày', { n });
  };
  const label = (x: TimelineDay) => t('{wd}, {date}: {s} lịch chi, {e} nhắc việc', { wd: t(WEEKDAY_LABEL[weekday(x.date)]), date: fmtDM(x.date), s: x.spend.length, e: x.event ? 1 : 0 });

  return (
    <Card
      className="mb-3" title={t('Time-Line')} icon={CalendarRange}
      right={(
        <button
          type="button" onClick={toToday} data-tl-today="" aria-label={t('Về hôm nay')} title={t('Về hôm nay')}
          className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-white text-brand-800 ring-1 ring-slate-900/10 transition hover:bg-slate-50 active:scale-90"
        >
          <LocateFixed size={18} aria-hidden="true" />
        </button>
      )}
      hint={t('Chạm một ngày để xem chi tiết. Cuộn ngang để xem các ngày khác trong kỳ ({a} – {b}). Chấm xanh = có lịch chi, chấm cam = có nhắc việc.', { a: fmtDM(d.start), b: fmtDM(d.end) })}
    >
      <div
        ref={box} role="group" tabIndex={0} aria-label={t('Các ngày trong kỳ, cuộn ngang')} data-tl-scroll=""
        className="scroll-thin -mx-1 snap-x snap-proximity overflow-x-auto overscroll-x-contain rounded-xl px-1 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50"
      >
        <ol className="flex" style={{ width: cell * days.length }}>
          {days.map((x, i) => {
            const on = x.date === sel;
            const wd = weekday(x.date);
            const mon = x.date.slice(8) === '01' || i === 0;
            return (
              <li key={x.date} className="snap-start" style={{ width: cell }}>
                <button
                  type="button" onClick={() => setSel(x.date)} aria-pressed={on} aria-label={label(x)} data-tl-day={x.date}
                  data-dots={`${x.spend.length ? 1 : 0}${x.event ? 1 : 0}`}
                  className={`group relative flex h-full w-full touch-manipulation flex-col items-center rounded-xl px-0.5 pb-2 pt-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-brand-600 ${x.isToday ? 'bg-amber-50' : ''} ${on ? 'bg-brand-600/10 ring-2 ring-inset ring-brand-500/60' : 'hover:bg-slate-900/[.04]'}`}
                >
                  <span className={`h-4 max-w-full whitespace-nowrap text-[10px] font-semibold italic leading-4 tracking-tight ${x.isToday ? 'text-blue-700' : 'text-faint not-italic'}`}>
                    {x.isToday ? t('Hôm nay') : mon ? pick(`th ${Number(x.date.slice(5, 7))}`, MONTH_EN[Number(x.date.slice(5, 7)) - 1], `${Number(x.date.slice(5, 7))}월`, `${Number(x.date.slice(5, 7))}月`) : ''}
                  </span>
                  <span className="relative mt-0.5 inline-flex h-9 items-center justify-center px-2">
                    <span className={`font-display text-[22px] leading-none tabular ${x.isPast ? 'font-medium text-slate-500' : 'font-bold text-ink'}`}>{x.date.slice(8)}</span>
                    <span className="absolute -right-0.5 top-0 flex flex-col gap-0.5">
                      {x.spend.length > 0 && <Dot color={SPEND} />}
                      {x.event && <Dot color={EVENT} />}
                    </span>
                  </span>
                  <span className="relative mt-2 flex h-3 w-full items-center" aria-hidden="true">
                    <span className="block w-full border-t-2 border-dashed border-slate-400" />
                    {i === days.length - 1 && <ChevronRight size={18} strokeWidth={3} className="absolute -right-1 text-slate-500" />}
                  </span>
                  <span className={`mt-1.5 text-[13px] font-semibold leading-none ${wd === 0 || wd === 6 ? 'text-red-600' : 'text-ink-2'}`}>{short(x.date)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5"><Dot color={SPEND} className="ring-0" />{t('Ngày có lịch chi')}</span>
        <span className="inline-flex items-center gap-1.5"><Dot color={EVENT} className="ring-0" />{t('Ngày có nhắc việc')}</span>
      </div>

      <div className="mt-3 rounded-2xl bg-white/70 px-3.5 py-3 ring-1 ring-slate-900/[.05]" aria-live="polite" data-tl-detail={cur.date}>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[14.5px] font-bold text-ink">{t(WEEKDAY_LABEL[weekday(cur.date)])} · {fmtDM(cur.date)}</h3>
          <span className={`text-[12.5px] font-semibold ${cur.isToday ? 'text-brand-700' : 'text-faint'}`}>{rel(cur)}</span>
        </div>
        {cur.spend.length === 0 && !cur.event ? (
          <p className="mt-1.5 text-[14px] text-faint">{t('Không có lịch chi hoặc nhắc việc ngày này.')}</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {cur.spend.map((s) => (
              <li key={s.order} className="flex items-center justify-between gap-2 text-[14px]">
                <span className="inline-flex min-w-0 items-center gap-2 font-medium text-ink">
                  <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                  {onPick
                    ? <button type="button" onClick={() => onPick(s.order)} data-tl-hist={s.order} title={t('Xem lịch sử {n} theo ngày', { n: cn(s.name) })} className="-my-1 inline-flex min-h-9 min-w-0 touch-manipulation items-center gap-0.5 rounded-lg px-1 py-1 transition active:bg-slate-900/[.06]"><span className="truncate">{cn(s.name)}</span><ChevronRight size={14} className="shrink-0 opacity-50" aria-hidden="true" /></button>
                    : <span className="truncate">{cn(s.name)}</span>}
                  <span className="shrink-0 rounded-full bg-blue-600/10 px-2 py-0.5 text-[11.5px] font-semibold text-blue-800">{t('Lịch chi')}</span>
                </span>
                {s.per === undefined ? null : s.per > 0
                  ? <span className="amt shrink-0 font-semibold text-ink-2">{t('{x}/lần', { x: fmtK(s.per) })}</span>
                  : <span className="shrink-0 text-[13px] font-semibold text-[var(--money-out)]">{t('Hết quỹ')}</span>}
              </li>
            ))}
            {cur.event && (
              <li className="flex items-start gap-2 text-[14px] text-ink">
                <i className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: EVENT }} aria-hidden="true" />
                <span className="min-w-0 text-pretty font-medium leading-snug"><span className="mr-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11.5px] font-semibold text-amber-900">{t('Nhắc việc')}</span>{cur.event}</span>
              </li>
            )}
          </ul>
        )}
      </div>
    </Card>
  );
}

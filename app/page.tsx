'use client';
import { useMemo, useRef, useState, type TouchEvent } from 'react';
import Link from 'next/link';
import { CalendarCheck, CalendarDays, ChevronLeft, ChevronRight, Search, Target } from 'lucide-react';
import { TodayBars } from '@/components/charts/TodayBars';
import { UsageBar } from '@/components/charts/UsageBar';
import { Timeline } from '@/components/Timeline';
import { Card, Money, PageTitle, Seg } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { useHoldHeight } from '@/components/useHoldHeight';
import { InOutHistory, type HistKey } from '@/components/InOutHistory';
import { usePhone } from '@/lib/useMedia';
import { addDays, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { mixWhite } from '@/lib/domain/colorScale';
import { buildToday, todayDetail, type DetailGroup, type DetailRow } from '@/lib/domain/today';
import { fmt, fmtPct } from '@/lib/format';
import { cn, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

/** Ô "đã dùng": số đã chi từ đầu kỳ đến hết ngày xem + % ngân sách kỳ, kèm thanh (đỏ khi vượt). */
function UsedCell({ spent, budget, color }: { spent: number; budget: number; color: string }) {
  const pct = budget > 0 ? spent / budget : null;
  return (
    <div className="min-w-[4rem] text-left" data-used={pct === null ? '' : Math.round(pct * 100)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 leading-none">
        <span className={`amt font-semibold ${spent > budget ? 'text-[var(--money-out)]' : 'text-ink'}`}>{fmt(spent, '0')}</span>
        <span className="text-[11px] font-semibold text-muted md:text-[12px]">{pct === null ? '–' : fmtPct(pct)}</span>
      </div>
      <UsageBar spent={spent} budget={budget} color={color} />
    </div>
  );
}

export default function TodayPage() {
  const { model, today } = useApp();
  const [picked, setPicked] = useState('');
  const phone = usePhone();
  const D = picked || today;
  const d = useMemo(() => buildToday(model, D), [model, D]);
  // Lịch sắp tới / nhắc việc luôn tính từ hôm nay thật, kể cả khi đang xem một ngày khác
  const dNow = useMemo(() => (D === today ? d : buildToday(model, today)), [model, D, today, d]);
  const [show, setShow] = useState<'can' | 'all'>('can');
  // Chạm vào danh mục / cột / dòng bảng / số "Đã chi" → popup Lịch sử theo ngày (cả kỳ đang xem)
  const [hist, setHist] = useState<HistKey | null>(null);
  const openCat = (name: string) => { const o = model.byName.get(name)?.order; if (o !== undefined) setHist(`c${o}`); };
  // Chuyển ngày: nút ‹ › hoặc vuốt ngang trên thẻ chính
  const go = (n: number) => { const x = addDays(D, n); setPicked(x === today ? '' : x); };
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: TouchEvent) => {
    const s = touch.current; touch.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };
  // "Có thể chi": hôm nay được chi hoặc đã chi, hoặc khoản chi bất cứ lúc nào còn quỹ
  const canRows = d.rows.filter((r) => (r.kind === 'anytime' ? r.Er > 0 : r.H > 0 || r.I > 0));
  const barRows = show === 'can' ? canRows : d.rows;

  // Bảng máy tính gọn: chỉ danh mục, ngân sách kỳ và thanh đã dùng; xếp theo ngân sách kỳ từ lớn đến nhỏ
  const [grp, setGrp] = useState<'all' | DetailGroup>('all');
  // Thẻ này nằm cuối trang: đổi nhóm làm số dòng đổi → giữ độ cao trang để các nút lọc không nhảy dưới ngón tay
  const [swapped, setSwapped] = useState(false);
  const hold = useHoldHeight<HTMLDivElement>(grp);
  const pickGrp = (v: 'all' | DetailGroup) => { if (v === grp) return; hold.hold(); setSwapped(true); setGrp(v); };
  const detail = useMemo(() => todayDetail(model, d), [model, d]);
  const byBudget = useMemo(() => detail.filter((r) => grp === 'all' || r.group === grp).sort((a, b) => b.C - a.C), [detail, grp]);
  const sumC = byBudget.reduce((x, r) => x + r.C, 0);
  const sumSpent = byBudget.reduce((x, r) => x + r.spent, 0);
  const cols: Col<DetailRow>[] = [
    {
      key: 'n', header: <span className="whitespace-nowrap">{t('Danh mục')}</span>, sticky: true, width: phone ? '35%' : '1%', className: () => 'md:whitespace-nowrap!',
      render: (r) => (
        <div className="leading-tight max-md:whitespace-normal">
          <span className="inline-flex items-start gap-1.5 font-semibold md:gap-2"><i className="mt-[0.3em] h-2 w-2 shrink-0 rounded-full md:mt-[0.4em] md:h-2.5 md:w-2.5" style={{ background: r.color }} />{cn(r.name)}</span>
          <div className="pl-3.5 text-[10.5px] text-muted md:pl-[18px] md:text-[12px]">{t(r.how)}</div>
        </div>
      ),
      style: (r) => ({ background: mixWhite(r.color, 0.86) }),
    },
    { key: 'C', header: <span className="whitespace-normal md:whitespace-nowrap">{t('Ngân sách kỳ')}</span>, num: true, width: phone ? '26%' : '1%', className: () => 'whitespace-nowrap!', render: (r) => fmt(r.C) },
    { key: 'bar', header: t('Đã chi đến {d}', { d: fmtDM(D) }), width: phone ? '39%' : undefined, render: (r) => <UsedCell spent={r.spent} budget={r.C} color={r.color} /> },
  ];

  const over = d.left < 0;
  const ratio = d.allowed > 0 ? Math.min(1, Math.max(0, d.spent / d.allowed)) : d.spent > 0 ? 1 : 0;
  // Thẻ chính pastel: màu thương hiệu khi còn tiền, hồng đỏ khi đã vượt
  const hero = over
    ? { box: 'from-rose-100 via-red-100 to-rose-200 text-red-950 ring-red-300/50 shadow-[0_24px_50px_-26px_rgba(244,63,94,.7)]', label: 'text-red-900', soft: 'text-red-800', bar: 'from-rose-400 to-red-500', icon: 'text-red-700' }
    : { box: 'from-brand-100 via-brand-200 to-brand2-200 text-brand-950 ring-brand-400/30 shadow-[0_24px_50px_-26px_var(--glow)]', label: 'text-brand-900', soft: 'text-brand-800', bar: 'from-brand-400 to-brand2-500', icon: 'text-brand-700' };

  return (
    <>
      <PageTitle title={t('Hôm nay')} />

      <div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-stretch">
        <div className="flex min-w-0 flex-col gap-3 lg:h-full">
          {/* Thẻ chính: còn được chi hôm nay */}
          <section data-no-swipe="" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className={`touch-pan-y relative isolate overflow-hidden rounded-[26px] bg-gradient-to-br p-4 ring-1 ring-inset transition-shadow duration-500 sm:p-6 lg:flex lg:flex-1 lg:flex-col lg:justify-between ${hero.box}`}>
            <div className="pointer-events-none absolute -right-16 -top-20 -z-10 h-64 w-64 rounded-full bg-white/50 blur-2xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-24 -left-10 -z-10 h-56 w-56 rounded-full bg-white/35 blur-2xl" aria-hidden="true" />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className={`text-[13.5px] font-semibold ${hero.label}`}>{t('Còn được chi hôm nay')}</div>
                <div className={`text-[12.5px] font-medium ${hero.soft}`}>{t('{wd}, {date} · còn {n} ngày', { wd: t(WEEKDAY_LABEL[weekday(D)]), date: fmtDM(D), n: d.R })}</div>
                {picked && picked !== today && (
                  <button type="button" onClick={() => setPicked('')} aria-label={t('Về hôm nay')} title={t('Về hôm nay')} data-back-today="" className={`mt-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white/55 ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`}>
                    <CalendarCheck size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                  <Link href="/nhat-ky/" aria-label={t('Nhật ký giao dịch')} title={t('Tìm giao dịch')} className={`flex h-10 w-10 items-center justify-center rounded-xl bg-white/55 ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`}>
                    <Search size={18} aria-hidden="true" />
                  </Link>
                  <label className={`relative cursor-pointer flex h-10 w-10 items-center justify-center rounded-xl bg-white/55 ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`} title={t('Xem ngày khác')}>
                    <CalendarDays size={18} aria-hidden="true" />
                    <input
                      type="date" aria-label={t('Ngày xem')} value={D}
                      onChange={(e) => setPicked(e.target.value)}
                      onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* trình duyệt cũ: tự mở khi chạm */ } }}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </label>
              </div>
            </div>
            {/* Số tiền và nút ‹ › chung một hàng (không thêm hàng nút riêng → thẻ thấp hơn) */}
            <div className="mt-2 flex flex-wrap items-end justify-between gap-x-2 gap-y-1.5">
              <div className="amt font-display text-[40px] font-bold leading-none tracking-[-0.02em] sm:text-[46px]">
                {fmt(d.left)}<span className={`ml-1 text-[20px] font-semibold ${hero.soft}`}>đ</span>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
                <button type="button" onClick={() => go(-1)} aria-label={t('Ngày trước')} data-day-prev="" className={`flex h-10 w-10 items-center justify-center rounded-xl bg-white/55 ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`}><ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" /></button>
                <button type="button" onClick={() => go(1)} aria-label={t('Ngày sau')} data-day-next="" className={`flex h-10 w-10 items-center justify-center rounded-xl bg-white/55 ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`}><ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" /></button>
              </div>
            </div>
            <div className="mt-3 h-2.5 sm:mt-4 overflow-hidden rounded-full bg-white/60" role="progressbar" aria-label={t('Đã chi so với được chi hôm nay')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
              <div className={`grow-x h-full rounded-full bg-gradient-to-r transition-[width] duration-700 ease-out ${hero.bar}`} style={{ width: `${ratio * 100}%` }} />
            </div>
            <div className={`mt-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] font-medium sm:mt-3 ${hero.label}`}>
              <span>{t('Được chi')} <b className="amt font-display text-[15px] text-ink">{fmt(d.allowed, '0')}</b></span>
              <button type="button" onClick={() => setHist('flex')} data-hist-open="flex" title={t('Xem lịch sử {n} theo ngày', { n: t('Chi linh động') })} className="-my-1 inline-flex min-h-9 touch-manipulation items-baseline gap-1 rounded-lg px-1.5 py-1 transition active:bg-white/50">{t('Đã chi')} <b className="font-display text-[15px]"><Money v={d.spent} tone="out" zero="0" /></b><ChevronRight size={14} className="self-center opacity-60" aria-hidden="true" /></button>
            </div>
          </section>
        </div>

        <Card
          title={t('Theo danh mục')} className="lg:h-full"
          right={<Seg label={t('Hạng mục hiển thị')} value={show} onChange={setShow} options={[{ id: 'can', label: t('Có thể chi') }, { id: 'all', label: t('Tất cả') }]} />}
        >
          {barRows.length > 0 ? <TodayBars rows={barRows} slim={phone} onPick={openCat} /> : <p className="py-10 text-center text-[14px] text-faint">{t('Hôm nay chưa có khoản nào có thể chi.')}</p>}
        </Card>
      </div>

      <Timeline d={dNow} today={today} onPick={(o) => setHist(`c${o}`)} />

      <div ref={hold.card} className={swapped ? 'no-grow' : undefined}>
      <Card
          className="mb-3" flush={phone} title={t('Chi tiết từng danh mục')} icon={Target}
          right={<Seg label={t('Nhóm danh mục')} value={grp} onChange={pickGrp} options={[{ id: 'all', label: t('Tất cả') }, { id: 'fixed', label: t('Cố định') }, { id: 'flex', label: t('Linh động') }, { id: 'repay', label: t('Trả nợ') }]} />}
          hint={t('Thanh = đã chi từ đầu kỳ đến hết ngày đang xem so với ngân sách kỳ (đỏ = vượt). Khoản chi trước ngày đầu kỳ thuộc kỳ trước. Dịp đặc biệt tính theo quỹ cộng dồn: số ở cột Ngân sách kỳ là quỹ còn lại đầu kỳ.')}
        >
            <DataTable compact flat={phone} fixed={phone} onRowClick={(r) => openCat(r.name)} swapKey={swapped ? grp : undefined} cols={cols} rows={byBudget} rowKey={(r) => r.name} footer={
              <tr className="total">
                <td className="sticky-col">{t('Tổng')}</td>
                <td className="num">{fmt(sumC)}</td>
                <td><UsedCell spent={sumSpent} budget={sumC} color="#64748b" /></td>
              </tr>
            } />
      </Card>
      </div>
      <InOutHistory open={hist} onClose={() => setHist(null)} model={model} from={d.start} to={d.end} today={today} />
      <div ref={hold.pad} data-hold-pad="" aria-hidden="true" />
    </>
  );
}

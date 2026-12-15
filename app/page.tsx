'use client';
import { useMemo, useRef, useState, type TouchEvent } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Search, Target } from 'lucide-react';
import { TodayBars } from '@/components/charts/TodayBars';
import { UsageBar } from '@/components/charts/UsageBar';
import { UpcomingEvents, UpcomingPlan } from '@/components/UpcomingCards';
import { Card, Fold, Money, PageTitle, Pill, Seg } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { RowList, TotalRow } from '@/components/table/RowList';
import { usePhone } from '@/lib/useMedia';
import { addDays, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { mixWhite } from '@/lib/domain/colorScale';
import { buildToday, type TodayRow, type TodayStatus } from '@/lib/domain/today';
import { fmt, fmtPct } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

const RED: TodayStatus[] = ['Vượt mức hôm nay', 'Ngoài kế hoạch', 'Hết quỹ, tạm dừng', 'Vượt quỹ'];
const YELLOW: TodayStatus[] = ['Chưa lên lịch', 'Không có ngân sách'];
const statusTone = (s: TodayStatus) => (RED.includes(s) ? 'bad' : YELLOW.includes(s) ? 'warn' : undefined);
const nextLabel = (n: TodayRow['next']) => (/^\d{4}-/.test(n) ? fmtDM(n) : t(n));

/** Ô "đã dùng": số đã chi trước hôm nay + % ngân sách kỳ, kèm thanh (đỏ khi vượt). */
function UsedCell({ spent, budget, color }: { spent: number; budget: number; color: string }) {
  const pct = budget > 0 ? spent / budget : null;
  return (
    <div className="min-w-[7.5rem] text-left" data-used={pct === null ? '' : Math.round(pct * 100)}>
      <div className="flex items-baseline justify-between gap-2 leading-none">
        <span className={`amt font-semibold ${spent > budget ? 'text-[var(--money-out)]' : 'text-ink'}`}>{fmt(spent, '0')}</span>
        <span className="text-[12px] font-semibold text-muted">{pct === null ? '–' : fmtPct(pct)}</span>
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

  // Bảng máy tính gọn, không cần cuộn: bỏ các cột "hôm nay" (đã có ở thẻ chính + biểu đồ bên trên); thanh = đã dùng / ngân sách kỳ
  const cols: Col<TodayRow>[] = [
    {
      key: 'n', header: t('Danh mục'), sticky: true,
      render: (r) => (
        <div className="leading-tight">
          <span className="inline-flex items-center gap-2 font-semibold"><i className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />{r.name}</span>
          <div className="pl-[18px] text-[12px] text-muted">{t(r.how)}</div>
        </div>
      ),
      style: (r) => ({ background: mixWhite(r.color, 0.86) }),
    },
    { key: 'C', header: t('Ngân sách kỳ'), num: true, render: (r) => fmt(r.C) },
    { key: 'bar', header: t('Đã chi trước hôm nay'), render: (r) => <UsedCell spent={r.Dt} budget={r.C} color={r.color} /> },
    { key: 'Er', header: t('Còn lại đầu ngày'), num: true, render: (r) => <b><Money v={r.Er} /></b> },
    {
      key: 'G', header: t('Mức mỗi ngày / lần'), num: true,
      render: (r) => (
        <div className="leading-tight">
          <b className="text-ink">{fmt(r.G)}</b>
          {r.kind !== 'anytime' && r.F > 0 && <div className="text-[12px] font-normal text-muted">{r.kind === 'daily' ? t('còn {n} ngày', { n: r.F }) : t('còn {n} lần', { n: r.F })}</div>}
        </div>
      ),
    },
    { key: 'S', header: t('Trạng thái'), render: (r) => <Pill tone={statusTone(r.status)}>{t(r.status)}</Pill> },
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
          <section onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className={`touch-pan-y relative isolate overflow-hidden rounded-[26px] bg-gradient-to-br p-5 ring-1 ring-inset transition-shadow duration-500 sm:p-6 lg:flex lg:flex-1 lg:flex-col lg:justify-between ${hero.box}`}>
            <div className="pointer-events-none absolute -right-16 -top-20 -z-10 h-64 w-64 rounded-full bg-white/50 blur-2xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-24 -left-10 -z-10 h-56 w-56 rounded-full bg-white/35 blur-2xl" aria-hidden="true" />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className={`text-[13.5px] font-semibold ${hero.label}`}>{t('Còn được chi hôm nay')}</div>
                <div className={`text-[12.5px] font-medium ${hero.soft}`}>{t('{wd}, {date} · còn {n} ngày', { wd: t(WEEKDAY_LABEL[weekday(D)]), date: fmtDM(D), n: d.R })}</div>
                {picked && picked !== today && (
                  <button type="button" onClick={() => setPicked('')} className={`mt-2 h-9 rounded-xl bg-white/55 px-3 text-[13px] font-semibold ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`}>
                    {t('Về hôm nay')}
                  </button>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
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
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => go(-1)} aria-label={t('Ngày trước')} className={`flex h-10 w-10 items-center justify-center rounded-xl bg-white/55 ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`}><ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" /></button>
                  <button type="button" onClick={() => go(1)} aria-label={t('Ngày sau')} className={`flex h-10 w-10 items-center justify-center rounded-xl bg-white/55 ring-1 ring-white/70 transition hover:bg-white/75 active:scale-95 ${hero.icon}`}><ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" /></button>
                </div>
              </div>
            </div>
            <div className="amt mt-2 font-display text-[40px] font-bold leading-none tracking-[-0.02em] sm:text-[46px]">
              {fmt(d.left)}<span className={`ml-1 text-[20px] font-semibold ${hero.soft}`}>đ</span>
            </div>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/60" role="progressbar" aria-label={t('Đã chi so với được chi hôm nay')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
              <div className={`grow-x h-full rounded-full bg-gradient-to-r transition-[width] duration-700 ease-out ${hero.bar}`} style={{ width: `${ratio * 100}%` }} />
            </div>
            <div className={`mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] font-medium ${hero.label}`}>
              <span>{t('Được chi')} <b className="amt font-display text-[15px] text-ink">{fmt(d.allowed, '0')}</b></span>
              <span>{t('Đã chi')} <b className="font-display text-[15px]"><Money v={d.spent} tone="out" zero="0" /></b></span>
            </div>
          </section>
        </div>

        <Card
          title={t('Theo danh mục')} className="lg:h-full"
          right={<Seg label={t('Hạng mục hiển thị')} value={show} onChange={setShow} options={[{ id: 'can', label: t('Có thể chi') }, { id: 'all', label: t('Tất cả') }]} />}
        >
          {barRows.length > 0 ? <TodayBars rows={barRows} /> : <p className="py-10 text-center text-[14px] text-faint">{t('Hôm nay chưa có khoản nào có thể chi.')}</p>}
        </Card>
      </div>

      {!phone && (
        <Card
          className="mb-3" title={t('Chi tiết từng danh mục')} icon={Target}
          hint={t('Thanh = đã chi trước hôm nay so với ngân sách kỳ (đỏ = vượt). Dịp đặc biệt không nằm trong bảng này (quỹ cộng dồn, chi khi có dịp).')}
        >
            <DataTable compact cols={cols} rows={d.rows} rowKey={(r) => r.name} footer={
              <tr className="total">
                <td className="sticky-col">{t('Tổng')}</td>
                <td className="num">{fmt(d.total.C)}</td>
                <td><UsedCell spent={d.total.Dt} budget={d.total.C} color="#64748b" /></td>
                <td className="num"><Money v={d.total.Er} /></td><td /><td />
              </tr>
            } />
        </Card>
      )}
      <div className="mb-3 grid gap-3 lg:grid-cols-2 lg:items-start">
        <UpcomingPlan d={dNow} today={today} />
        <UpcomingEvents today={today} />
      </div>

      {phone && (
        <div className="space-y-3">
          <Fold title={t('Chi tiết từng danh mục')} icon={Target} summary={<Money v={d.total.J} />} hint={t('Dịp đặc biệt không nằm trong bảng này (quỹ cộng dồn, chi khi có dịp).')}>
            <RowList
              flat rows={d.rows} rowKey={(r) => r.name} accent={(r) => r.color}
              title={(r) => r.name}
              sub={(r) => <Pill tone={statusTone(r.status)}>{t(r.status)}</Pill>}
              value={(r) => <Money v={r.J} />} valueSub={() => t('Còn được chi')}
              details={(r) => [
                [t('Hôm nay được chi'), fmt(r.H)],
                [t('Đã chi hôm nay'), <Money key="i" v={r.I} tone="out" />],
                [t('Lần chi tới'), nextLabel(r.next)],
                [t('Ngân sách kỳ'), fmt(r.C)],
                [t('Đã chi trước hôm nay'), <Money key="dt" v={r.Dt} tone="out" />],
                [t('Còn lại đầu ngày'), <Money key="er" v={r.Er} />],
                [t('Mức mỗi ngày / lần'), fmt(r.G)],
                [t('Số ngày / lần còn'), r.F],
                [t('Cách tính'), t(r.how)],
              ]}
              footer={<TotalRow label={t('Tổng')} value={<Money v={d.total.J} />} valueSub={`${t('Được chi')} ${fmt(d.total.H)} · ${t('Đã chi')} ${fmt(d.total.I)}`} />}
            />
          </Fold>
        </div>
      )}
    </>
  );
}

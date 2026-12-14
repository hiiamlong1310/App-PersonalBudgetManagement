'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import Link from 'next/link';
import { BellRing, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, Coins, Flame, PiggyBank, Search, Sparkles, Target } from 'lucide-react';
import { AdviceDetail } from '@/components/AdviceDetail';
import { AdviceList, adviceKey } from '@/components/AdviceList';
import { TodayBars } from '@/components/charts/TodayBars';
import { Card, Fold, Money, PageTitle, Pill, Seg, Stat } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { RowList, TotalRow } from '@/components/table/RowList';
import { usePhone } from '@/lib/useMedia';
import { addDays, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { buildAdvice, type Advice } from '@/lib/domain/advice';
import { mixWhite } from '@/lib/domain/colorScale';
import { buildToday, type TodayRow, type TodayStatus } from '@/lib/domain/today';
import { fmt } from '@/lib/format';
import { pick, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

const RED: TodayStatus[] = ['Vượt mức hôm nay', 'Ngoài kế hoạch', 'Hết quỹ, tạm dừng', 'Vượt quỹ'];
const YELLOW: TodayStatus[] = ['Chưa lên lịch', 'Không có ngân sách'];
const statusTone = (s: TodayStatus) => (RED.includes(s) ? 'bad' : YELLOW.includes(s) ? 'warn' : undefined);
const nextLabel = (n: TodayRow['next']) => (/^\d{4}-/.test(n) ? fmtDM(n) : t(n));
const WHY_KEY = 'today.why';
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function TodayPage() {
  const { model, today } = useApp();
  const [picked, setPicked] = useState('');
  const phone = usePhone();
  const D = picked || today;
  const d = useMemo(() => buildToday(model, D), [model, D]);
  const advice = useMemo(() => buildAdvice(d), [d]);
  const [why, setWhy] = useState<Advice | null>(null);
  const [show, setShow] = useState<'can' | 'all'>('can');
  // Quay lại từ Nhật ký/Lịch (hoặc vuốt back): mở lại đúng báo cáo "vì sao" đang xem
  const pending = useRef<string | null>(null);
  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(WHY_KEY) ?? 'null') as { key: string; picked: string } | null;
      if (v) { pending.current = v.key; if (v.picked) setPicked(v.picked); }
    } catch { /* không có sessionStorage: bỏ qua */ }
  }, []);
  useEffect(() => {
    if (!pending.current) return;
    const a = advice.find((x) => adviceKey(x) === pending.current);
    pending.current = null;
    if (a) setWhy(a);
  }, [advice]);
  const openWhy = useCallback((a: Advice) => {
    setWhy(a);
    try { sessionStorage.setItem(WHY_KEY, JSON.stringify({ key: adviceKey(a), picked })); } catch { /* bỏ qua */ }
  }, [picked]);
  const leaveWhy = useCallback(() => setWhy(null), []);
  const closeWhy = useCallback(() => {
    setWhy(null);
    try { sessionStorage.removeItem(WHY_KEY); } catch { /* bỏ qua */ }
  }, []);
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

  const cols: Col<TodayRow>[] = [
    {
      key: 'n', header: t('Danh mục'), sticky: true,
      render: (r) => <span className="inline-flex items-center gap-2 font-semibold"><i className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />{r.name}</span>,
      style: (r) => ({ background: mixWhite(r.color, 0.86) }),
    },
    { key: 'how', header: t('Cách tính'), render: (r) => <span className="text-muted">{t(r.how)}</span> },
    { key: 'C', header: t('Ngân sách kỳ'), num: true, render: (r) => fmt(r.C) },
    { key: 'Dt', header: t('Đã chi trước hôm nay'), num: true, render: (r) => <Money v={r.Dt} tone="out" /> },
    { key: 'Er', header: t('Còn lại đầu ngày'), num: true, render: (r) => <Money v={r.Er} /> },
    { key: 'F', header: t('Số ngày / lần còn'), num: true, render: (r) => r.F },
    { key: 'G', header: t('Mức mỗi ngày / lần'), num: true, render: (r) => fmt(r.G) },
    { key: 'H', header: t('Hôm nay được chi'), num: true, render: (r) => <b className="text-ink">{fmt(r.H)}</b> },
    { key: 'I', header: t('Đã chi hôm nay'), num: true, render: (r) => <Money v={r.I} tone="out" /> },
    { key: 'J', header: t('Còn được chi'), num: true, render: (r) => <b><Money v={r.J} /></b> },
    { key: 'K', header: t('Lần chi tới'), render: (r) => nextLabel(r.next) },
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

      <div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          {/* Thẻ chính: còn được chi hôm nay */}
          <section onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className={`touch-pan-y relative isolate overflow-hidden rounded-[26px] bg-gradient-to-br p-5 ring-1 ring-inset transition-shadow duration-500 sm:p-6 ${hero.box}`}>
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
          <AdviceList items={advice} onOpen={openWhy} />
        </div>

        <Card
          title={t('Theo danh mục')} className="lg:h-full"
          right={<Seg label={t('Hạng mục hiển thị')} value={show} onChange={setShow} options={[{ id: 'can', label: t('Có thể chi') }, { id: 'all', label: t('Tất cả') }]} />}
        >
          {barRows.length > 0 ? <TodayBars rows={barRows} /> : <p className="py-10 text-center text-[14px] text-faint">{t('Hôm nay chưa có khoản nào có thể chi.')}</p>}
        </Card>
      </div>
      <AdviceDetail advice={why} report={d} onClose={closeWhy} onLeave={leaveWhy} />

      <div className="space-y-3">
        <Fold title={t('Chi tiết từng danh mục')} icon={Target} summary={<Money v={d.total.J} />} hint={t('Dịp đặc biệt không nằm trong bảng này (quỹ cộng dồn, chi khi có dịp).')}>
          {phone ? (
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
          ) : (
            <DataTable cols={cols} rows={d.rows} rowKey={(r) => r.name} footer={
              <tr className="total">
                <td className="sticky-col">{t('Tổng')}</td><td />
                <td className="num">{fmt(d.total.C)}</td><td className="num"><Money v={d.total.Dt} tone="out" /></td>
                <td className="num"><Money v={d.total.Er} /></td><td /><td />
                <td className="num">{fmt(d.total.H)}</td><td className="num"><Money v={d.total.I} tone="out" /></td>
                <td className="num"><Money v={d.total.J} /></td><td /><td />
              </tr>
            } />
          )}
        </Fold>

        <Fold
          title={t('Tiết kiệm & quỹ')} icon={PiggyBank} summary={<Money v={d.projectedSaving} tone="signed" />}
          hint={t('Số bên phải = tiết kiệm dự kiến cuối kỳ: tiết kiệm kế hoạch trừ phần đã chi vượt kế hoạch, nếu từ nay chi đúng mức.')}
        >
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat icon={PiggyBank} money="in" label={t('Tiết kiệm kế hoạch kỳ')} value={<Money v={d.planSaving} tone="signed" />} />
            <Stat icon={Flame} label={t('Đã chi vượt kế hoạch')} value={<Money v={d.overPlan} tone="out" />} money="out" tone={d.overPlan > 0 ? 'warn' : undefined} />
            <Stat icon={Target} money="in" label={t('Tiết kiệm dự kiến cuối kỳ')} value={<Money v={d.projectedSaving} tone="signed" />} />
            <Stat icon={Sparkles} label={t('Quỹ Dịp đặc biệt còn')} value={<Money v={d.specialFund} />} tone={d.specialFund < 0 ? 'bad' : undefined} />
            <Stat icon={Coins} className="col-span-2 lg:col-span-1" label={t('Tổng còn lại đầu ngày')} value={<Money v={d.total.Er} />} sub={t('ngân sách {x}', { x: fmt(d.total.C) })} />
          </div>
        </Fold>

        <Fold title={t('Khoản theo lịch')} icon={CalendarClock}>
          {phone ? (
            <RowList
              flat rows={d.schedule} rowKey={(r) => r.name}
              title={(r) => r.name}
              sub={(r) => t('Đã qua {a}/{b} lần · còn {c} lần', { a: r.passed, b: r.total, c: r.left })}
              value={(r) => fmt(r.current)} valueSub={() => t('mỗi lần (hiện tại)')}
              details={(r) => [[t('Ngân sách / lần'), fmt(r.perTime)], [t('Số lần trong kỳ'), r.total]]}
            />
          ) : (
            <DataTable
              rows={d.schedule} rowKey={(r) => r.name}
              cols={[
                { key: 'n', header: t('Khoản'), sticky: true, render: (r) => <b>{r.name}</b> },
                { key: 't', header: t('Số lần trong kỳ'), num: true, render: (r) => r.total },
                { key: 'p', header: t('Đã qua'), num: true, render: (r) => r.passed },
                { key: 'l', header: t('Còn lại'), num: true, render: (r) => r.left },
                { key: 'b', header: t('Ngân sách / lần'), num: true, render: (r) => fmt(r.perTime) },
                { key: 'c', header: t('Mức / lần hiện tại'), num: true, render: (r) => fmt(r.current) },
              ]}
            />
          )}
        </Fold>

        <Fold
          title={t('Nhắc việc 14 ngày tới')} icon={BellRing}
          summary={d.reminders.length > 0 ? <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600/12 px-2 text-[12.5px] font-bold text-brand-800">{d.reminders.length}</span> : undefined}
        >
          {d.reminders.length === 0 ? <p className="py-2 text-[14px] text-faint">{t('Không có sự kiện nào.')}</p> : (
            <ul className="space-y-1.5">
              {d.reminders.map((r) => (
                <li key={r.date + r.event} className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2 ring-1 ring-slate-900/[.05]">
                  <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-brand-600/10 py-1 leading-none text-brand-800">
                    <span className="font-display text-[16px] font-bold tabular">{fmtDM(r.date).slice(0, 2)}</span>
                    <span className="mt-0.5 text-[10.5px] font-semibold">{pick(`th ${fmtDM(r.date).slice(3)}`, MONTH_EN[Number(fmtDM(r.date).slice(3)) - 1])}</span>
                  </span>
                  <span className="min-w-0 text-[14px] text-ink">{r.event}</span>
                </li>
              ))}
            </ul>
          )}
        </Fold>
      </div>
    </>
  );
}

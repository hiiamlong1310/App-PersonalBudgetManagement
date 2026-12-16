'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bell, ChartPie, ChevronLeft, Palette, Plus, Settings, Sun, Wallet } from 'lucide-react';
import type { Tx } from '@/lib/domain/types';
import type { Advice } from '@/lib/domain/advice';
import { adviceReadKey } from '@/lib/domain/notice';
import { periodLabel, periodOf } from '@/lib/domain/period';
import { buildToday } from '@/lib/domain/today';
import { t } from '@/lib/i18n';
import { getVeilOn, getVeilSec, markRead } from '@/lib/prefs';
import { useApp } from '@/lib/storage/store';
import { AdviceDetail } from './AdviceDetail';
import { LookPanel } from './LookPanel';
import { MoneyFxProvider } from './MoneyFx';
import { NoticePanel, useUnread } from './NoticePanel';
import { QuickAdd } from './QuickAdd';
import { RouteVeil } from './RouteVeil';
import { SyncBadge } from './SyncBadge';
import type { IconType } from './ui';
import { useTabSwipe } from './useTabSwipe';
import { TourRoot } from './tour/TourRoot';
import { registerTourControls } from '@/lib/tour/controls';
import { getTour } from '@/lib/tour/store';

/** `open` = cửa sổ Nhập nhanh ở thẻ Nhập giao dịch; `openCalendar` = cùng cửa sổ ở thẻ Lịch chi. */
interface QuickCtx { open: (t?: Tx) => void; openCalendar: () => void; openNotice: () => void }
const QC = createContext<QuickCtx>({ open: () => {}, openCalendar: () => {}, openNotice: () => {} });
export const useQuick = () => useContext(QC);

/** `label`, `group` là câu tiếng Việt, dịch lúc vẽ bằng t(). `tint` = ô biểu tượng pastel. */
interface NavDef { href: string; label: string; icon: IconType; group: string; tint: string }
const NAV: NavDef[] = [
  { href: '/', label: 'Hôm nay', icon: Sun, group: 'Hằng ngày', tint: 'from-amber-100 to-orange-200 text-orange-800' },
  { href: '/bao-cao/', label: 'Báo cáo', icon: ChartPie, group: 'Hằng ngày', tint: 'from-sky-100 to-blue-200 text-blue-800' },
  { href: '/ngan-sach/', label: 'Ngân sách', icon: Wallet, group: 'Kế hoạch', tint: 'from-violet-100 to-indigo-200 text-indigo-800' },
  { href: '/cai-dat/', label: 'Cài đặt', icon: Settings, group: 'Khác', tint: 'from-slate-100 to-slate-200 text-slate-700' },
];
/** Trang con không có trên thanh điều hướng: mở từ trang cha (Nhật ký = nút kính lúp ở Hôm nay; Hướng dẫn nằm trong Cài đặt). */
const SUB: { href: string; label: string; parent: string }[] = [
  { href: '/nhat-ky/', label: 'Nhật ký', parent: '/' },
  { href: '/huong-dan/', label: 'Hướng dẫn', parent: '/cai-dat/' },
];
/** Thông báo là cửa sổ nổi bật/tắt bằng nút chuông (không phải tab). Đường dẫn cũ /thong-bao/ (từ thông báo đẩy) chuyển về Hôm nay và mở cửa sổ này. */
const DOCK_NAV = NAV;
const GROUPS = [...new Set(NAV.map((n) => n.group))];
/** Đường dẫn `path` có thuộc mục `h` không ('/' chỉ khớp đúng trang chủ). */
const onPath = (path: string, h: string) => (h === '/' ? path === '/' : path.startsWith(h.replace(/\/$/, '')));
/** Vị trí tab (theo thứ tự NAV: Hôm nay → Báo cáo → Ngân sách → Cài đặt) của đường dẫn; -1 nếu là trang con. */
const navIdx = (path: string) => NAV.findIndex((n) => onPath(path, n.href));

function Logo({ size = 36 }: { size?: number }) {
  return (
    <span
      className="relative flex shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-brand-200 via-brand-300 to-brand2-300 font-display font-bold text-brand-900 shadow-[0_6px_16px_-6px_var(--glow),inset_0_1px_0_rgba(255,255,255,.6)] ring-1 ring-inset ring-white/60"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
      aria-hidden="true"
    >
      ₫
    </span>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '/';
  const { today, model } = useApp();
  const [quick, setQuick] = useState<{ open: boolean; tx: Tx | null; tab: 'tx' | 'cal' }>({ open: false, tx: null, tab: 'tx' });
  const openCalendar = useCallback(() => setQuick({ open: true, tx: null, tab: 'cal' }), []);
  const open = useCallback((tx?: Tx) => setQuick({ open: true, tx: tx ?? null, tab: 'tx' }), []);
  const closeQuick = useCallback(() => setQuick((q) => ({ ...q, open: false })), []);
  const setTab = useCallback((tab: 'tx' | 'cal') => setQuick((q) => ({ ...q, tab })), []);
  // Cửa sổ Thông báo (nút chuông) + cửa sổ chi tiết cảnh báo (nằm ngoài khung kính để `fixed` không bị nhốt)
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [why, setWhy] = useState<Advice | null>(null);
  // Cửa sổ Giao diện & ngôn ngữ (nút bảng màu): mở cửa sổ này thì cửa sổ Thông báo ẩn và ngược lại
  const [lookOpen, setLookOpen] = useState(false);
  const openNotice = useCallback(() => { setLookOpen(false); setNoticeOpen(true); }, []);
  const closeNotice = useCallback(() => setNoticeOpen(false), []);
  const toggleNotice = useCallback(() => { setLookOpen(false); setNoticeOpen((v) => !v); }, []);
  const toggleLook = useCallback(() => { setNoticeOpen(false); setLookOpen((v) => !v); }, []);
  const closeLook = useCallback(() => setLookOpen(false), []);
  const ctx = useMemo(() => ({ open, openCalendar, openNotice }), [open, openCalendar, openNotice]);
  // Hướng dẫn cần đóng/mở các cửa sổ của Shell để dựng lại bối cảnh một bước
  useEffect(() => {
    registerTourControls({
      closeAll: () => { setQuick((q) => ({ ...q, open: false })); setNoticeOpen(false); setLookOpen(false); setWhy(null); },
      openQuick: (tab = 'tx') => { setNoticeOpen(false); setLookOpen(false); setQuick({ open: true, tx: null, tab }); },
      openLook: () => { setNoticeOpen(false); setLookOpen(true); },
      openNotice: () => { setLookOpen(false); setNoticeOpen(true); },
    });
    return () => registerTourControls(null);
  }, []);
  const is = (h: string) => onPath(path, h);
  const sub = SUB.find((n) => is(n.href));
  // Trang con (Nhật ký) mở từ đâu thì "Quay lại" về đó (Hôm nay hoặc Thông báo); mở thẳng thì về trang cha
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    if (!SUB.some((n) => onPath(path, n.href))) setFrom(NAV.find((n) => onPath(path, n.href))?.href ?? null);
  }, [path]);
  const back = sub ? (from ?? sub.parent) : null;
  // Chuyển tab: giữ màn hình chờ (kèm một câu trích dẫn) theo thời gian đã chọn rồi mới hiện trang (mở app lần đầu thì không chờ)
  const [veil, setVeil] = useState(0);
  const [veilDir, setVeilDir] = useState<-1 | 0 | 1>(0);
  const lastPath = useRef(path);
  useLayoutEffect(() => {
    if (lastPath.current === path) return;
    const from = navIdx(lastPath.current), to = navIdx(path);
    setVeilDir(from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1);
    lastPath.current = path;
    const ms = (window as unknown as { __veilMs?: number }).__veilMs ?? (getVeilOn() && !getTour().run ? getVeilSec() * 1000 : 0);
    if (ms <= 0) { setVeil(0); return; }
    setVeil(ms);
    const id = window.setTimeout(() => setVeil(0), ms);
    return () => window.clearTimeout(id);
  }, [path]);
  /** Mục điều hướng đang sáng: trang hiện tại, hoặc trang đã mở trang con. */
  const lit = (h: string) => is(h) || back === h;
  const current = sub ?? NAV.find((n) => is(n.href));
  const dockIdx = DOCK_NAV.findIndex((n) => lit(n.href));
  // Lướt ngang đổi tab (chỉ ở 4 tab chính, không ở trang con, không khi đang mở cửa sổ nào)
  const router = useRouter();
  const tabIdx = sub ? -1 : navIdx(path);
  useTabSwipe({
    enabled: tabIdx >= 0 && !quick.open && !noticeOpen && !lookOpen && !why,
    prev: tabIdx > 0 ? NAV[tabIdx - 1].href : undefined,
    next: tabIdx >= 0 && tabIdx < NAV.length - 1 ? NAV[tabIdx + 1].href : undefined,
    go: router.push,
  });
  const bellOn = noticeOpen;
  // Số trên chuông: cảnh báo + sự kiện hôm nay CHƯA ĐỌC
  const todayReport = useMemo(() => buildToday(model, today), [model, today]);
  const { unread: notices } = useUnread(todayReport);
  const openWhy = useCallback((a: Advice) => {
    setWhy(a);
    markRead([adviceReadKey(today, a)]); // xem chi tiết = đã đọc
  }, [today]);
  // Đổi tab thì ẩn cửa sổ thông báo (trừ khi vừa được mở từ đường dẫn /thong-bao/)
  const prevPath = useRef(path);
  useEffect(() => {
    if (prevPath.current !== path && prevPath.current !== '/thong-bao/') setNoticeOpen(false);
    if (prevPath.current !== path) setLookOpen(false);
    prevPath.current = path;
  }, [path]);
  const period = t(periodLabel(periodOf(today)));

  // Ô sáng ở thanh dưới: các ô rộng theo độ dài nhãn nên đo vị trí ô đang chọn
  const dockRef = useRef<HTMLDivElement>(null);
  const [dockInd, setDockInd] = useState<{ x: number; w: number; ready: boolean } | null>(null);
  useLayoutEffect(() => {
    const bar = dockRef.current;
    if (!bar) return;
    const place = () => {
      const el = bar.querySelector<HTMLElement>('[data-dock-on="true"]');
      setDockInd((prev) => (el ? { x: el.offsetLeft, w: el.offsetWidth, ready: prev !== null } : null));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [dockIdx]);

  // Thanh chỉ báo trượt theo mục đang chọn ở thanh bên
  const navRef = useRef<HTMLElement>(null);
  const [ind, setInd] = useState<{ top: number; h: number; ready: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('a[data-on="true"]');
    if (!el) { setInd(null); return; }
    setInd((prev) => ({ top: el.offsetTop, h: el.offsetHeight, ready: prev !== null }));
  }, [path]);

  return (
    <QC.Provider value={ctx}>
      <MoneyFxProvider>
        <div className="min-h-dvh desk:pl-[17.5rem] short:pl-[calc(env(safe-area-inset-left)+5.25rem)]!">
          {/* ── Thanh bên (máy tính) ── */}
          <aside data-tour="nav" className="glass-strong fixed bottom-3 left-3 top-3 z-30 hidden w-64 flex-col rounded-[26px] desk:flex short:bottom-2 short:left-[calc(env(safe-area-inset-left)+8px)]! short:top-2 short:w-[4.25rem]! short:rounded-[22px]">
            <div className="flex items-center gap-3 px-5 pb-4 pt-5 short:justify-center short:px-0 short:pb-2 short:pt-3">
              <Logo />
              <div className="min-w-0 leading-tight short:hidden">
                <div className="font-display text-[16px] font-bold tracking-[-0.01em] text-ink">{t('Sổ tài chính')}</div>
                <div className="text-[12px] font-medium text-faint">{period}</div>
              </div>
            </div>
            <div className="px-3 short:px-2">
              <button onClick={() => open()} title={t('Nhập nhanh')} data-quick-side="" className="group flex h-11 w-full items-center justify-center gap-2 rounded-2xl short:gap-0 bg-gradient-to-br from-brand-200 to-brand2-200 font-semibold text-brand-900 shadow-[0_10px_24px_-12px_var(--glow),inset_0_1px_0_rgba(255,255,255,.65)] ring-1 ring-inset ring-brand-500/25 transition duration-200 hover:brightness-[1.04] active:scale-[.98]">
                <Plus size={18} strokeWidth={2.6} className="transition-transform duration-300 group-hover:rotate-90" /><span className="short:sr-only">{t('Nhập nhanh')}</span>
              </button>
            </div>
            <nav ref={navRef} aria-label={t('Trang')} className="scroll-thin relative mt-3 flex-1 overflow-y-auto px-3 pb-2 short:mt-2 short:px-2">
              {ind && (
                <span
                  aria-hidden="true"
                  className={`absolute left-3 right-3 rounded-[14px] bg-white short:left-2 short:right-2 shadow-[0_1px_2px_rgba(15,23,42,.06),0_6px_16px_-8px_rgba(15,23,42,.18)] ring-1 ring-slate-900/[.04] ${ind.ready ? 'transition-[transform,height] duration-500 ease-[cubic-bezier(.34,1.3,.64,1)]' : ''}`}
                  style={{ top: 0, height: ind.h, transform: `translateY(${ind.top}px)` }}
                />
              )}
              {GROUPS.map((g) => (
                <div key={g} className="mb-2 short:mb-1 short:border-b short:border-[var(--hairline)] short:pb-1 short:last:border-b-0">
                  <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.09em] text-faint short:sr-only">{t(g)}</div>
                  {NAV.filter((n) => n.group === g).map((n) => {
                    const on = lit(n.href);
                    const I = n.icon;
                    return (
                      <Link
                        key={n.href} href={n.href} aria-current={is(n.href) ? 'page' : undefined} data-on={on} title={t(n.label)}
                        className={`relative flex h-11 items-center gap-3 rounded-[14px] px-3 text-[14.5px] font-medium short:justify-center short:px-0 transition-colors duration-200 ${on ? 'text-ink' : 'text-muted hover:bg-white/50 hover:text-ink'}`}
                      >
                        <span className={`flex h-7 w-7 items-center justify-center rounded-[9px] transition-all duration-300 ${on ? `bg-gradient-to-br ${n.tint} shadow-[0_4px_10px_-5px_rgba(15,23,42,.35)]` : 'text-faint'}`}>
                          <I size={16} strokeWidth={2.2} />
                        </span>
                        <span className="short:sr-only">{t(n.label)}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}
              {/* Điện thoại nằm ngang: không có thanh trên nên chuông nằm ở thanh bên */}
              <button
                type="button" onClick={toggleNotice} data-notice-bell-rail="" data-on={bellOn} aria-expanded={bellOn} aria-haspopup="dialog"
                title={t('Thông báo')} aria-label={notices > 0 ? t('{label}, {n} mục mới', { label: t('Thông báo'), n: notices }) : t('Thông báo')}
                className={`relative hidden h-11 w-full items-center justify-center rounded-[14px] transition-colors duration-200 short:flex ${bellOn ? 'bg-white text-ink' : 'text-faint hover:bg-white/50'}`}
              >
                <Bell size={18} strokeWidth={2.2} aria-hidden="true" />
                {notices > 0 && <Badge n={notices} rail />}
              </button>
              <button
                type="button" onClick={toggleLook} data-look-btn-rail="" data-on={lookOpen} aria-expanded={lookOpen} aria-haspopup="dialog"
                title={t('Giao diện & ngôn ngữ')} aria-label={t('Giao diện & ngôn ngữ')}
                className={`hidden h-11 w-full items-center justify-center rounded-[14px] transition-colors duration-200 short:flex ${lookOpen ? 'bg-white text-ink' : 'text-faint hover:bg-white/50'}`}
              >
                <Palette size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </nav>
            <div className="flex justify-center border-t border-slate-900/[.06] px-3 py-3 short:px-1 short:py-2"><SyncBadge rail /></div>
          </aside>

          {/* ── Thanh trên (máy tính): chuông Thông báo ở góc phải ── */}
          <div className="sticky top-0 z-20 hidden h-14 items-center justify-end gap-2 px-7 desk:flex short:hidden">
              <button
                type="button" onClick={toggleLook} data-look-btn-desk="" data-on={lookOpen} aria-expanded={lookOpen} aria-haspopup="dialog"
                title={t('Giao diện & ngôn ngữ')} aria-label={t('Giao diện & ngôn ngữ')}
                className={`relative flex h-10 w-10 touch-manipulation items-center justify-center rounded-full ring-1 ring-inset transition duration-200 active:scale-90 ${lookOpen ? 'bg-brand-500/[.14] text-brand-800 ring-brand-600/20' : 'bg-white/60 text-ink-2 ring-slate-900/[.07] hover:bg-white'}`}
              >
                <Palette size={21} strokeWidth={lookOpen ? 2.4 : 2} aria-hidden="true" />
              </button>
              <button
                type="button" onClick={toggleNotice} data-notice-bell-desk="" data-on={bellOn} aria-expanded={bellOn} aria-haspopup="dialog" title={t('Thông báo')}
                aria-label={notices > 0 ? t('{label}, {n} mục mới', { label: t('Thông báo'), n: notices }) : t('Thông báo')}
                className={`relative flex h-10 w-10 touch-manipulation items-center justify-center rounded-full ring-1 ring-inset transition duration-200 active:scale-90 ${bellOn ? 'bg-brand-500/[.14] text-brand-800 ring-brand-600/20' : 'bg-white/60 text-ink-2 ring-slate-900/[.07] hover:bg-white'}`}
              >
                <Bell size={22} strokeWidth={bellOn ? 2.4 : 2} aria-hidden="true" />
                {notices > 0 && <Badge n={notices} />}
              </button>
          </div>

          {/* ── Thanh trên (điện thoại) ── */}
          <header className="glass-strong sticky top-0 z-20 flex h-[calc(env(safe-area-inset-top)+56px)] items-center justify-between gap-2 !rounded-none !border-x-0 !border-t-0 px-4 pt-[env(safe-area-inset-top)] desk:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              {sub ? (
                <Link href={back ?? sub.parent} aria-label={t('Quay lại')} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition hover:bg-white/60 active:scale-90">
                  <ChevronLeft size={24} strokeWidth={2.4} />
                </Link>
              ) : <Logo size={30} />}
              <div className="min-w-0 leading-tight">
                <div className="truncate font-display text-[15px] font-bold text-ink">{t(current?.label ?? 'Sổ tài chính')}</div>
                <div className="text-[11px] font-medium text-faint">{period}</div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <SyncBadge head />
              <button
                type="button" onClick={toggleLook} data-look-btn="" data-on={lookOpen} aria-expanded={lookOpen} aria-haspopup="dialog"
                title={t('Giao diện & ngôn ngữ')} aria-label={t('Giao diện & ngôn ngữ')}
                className={`relative flex h-11 w-11 touch-manipulation items-center justify-center rounded-full ring-1 ring-inset transition duration-200 active:scale-90 ${lookOpen ? 'bg-brand-500/[.14] text-brand-800 ring-brand-600/20' : 'bg-white/60 text-ink-2 ring-slate-900/[.07] hover:bg-white'}`}
              >
                <Palette size={21} strokeWidth={lookOpen ? 2.4 : 2} aria-hidden="true" />
              </button>
              <button
                type="button" onClick={toggleNotice} data-notice-bell="" data-on={bellOn} aria-expanded={bellOn} aria-haspopup="dialog" title={t('Thông báo')}
                aria-label={notices > 0 ? t('{label}, {n} mục mới', { label: t('Thông báo'), n: notices }) : t('Thông báo')}
                className={`relative flex h-11 w-11 touch-manipulation items-center justify-center rounded-full ring-1 ring-inset transition duration-200 active:scale-90 ${bellOn ? 'bg-brand-500/[.14] text-brand-800 ring-brand-600/20' : 'bg-white/60 text-ink-2 ring-slate-900/[.07] hover:bg-white'}`}
              >
                <Bell size={22} strokeWidth={bellOn ? 2.4 : 2} aria-hidden="true" />
                {notices > 0 && <Badge n={notices} />}
              </button>
            </div>
          </header>

          <main className="mx-auto min-w-0 max-w-[1440px] px-3 pb-[calc(env(safe-area-inset-bottom)+84px)] pt-3 sm:px-5 sm:pt-4 desk:px-7 desk:pb-12 desk:pt-1 short:pl-3! short:pr-[calc(env(safe-area-inset-right)+12px)]! short:pt-3! short:pb-[calc(env(safe-area-inset-bottom)+20px)]!">
            {veil > 0 ? <RouteVeil key={path} ms={veil} dir={veilDir} /> : <div key={path} className={`page ${veilDir > 0 ? 'page-r' : veilDir < 0 ? 'page-l' : ''}`}>{children}</div>}
          </main>

          {/* ── Thanh dưới nổi (điện thoại): chỉ biểu tượng, thuôn; nút Nhập nhanh nằm giữa ── */}
          <nav aria-label={t('Điều hướng chính')} data-tour="nav" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-30 desk:hidden">
            <div ref={dockRef} className="glass-strong relative flex h-[56px] items-center gap-0.5 rounded-[22px] px-1.5">
              {dockInd && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-[6px] left-0 top-[6px] rounded-[16px] bg-brand-500/[.12] ring-1 ring-brand-600/10 ${dockInd.ready ? 'transition-[transform,width] duration-500 ease-[cubic-bezier(.34,1.3,.64,1)]' : ''}`}
                  style={{ width: dockInd.w, transform: `translateX(${dockInd.x}px)` }}
                />
              )}
              {DOCK_NAV.slice(0, 2).map((n, i) => (
                <DockItem key={n.href} n={n} active={dockIdx === i} current={is(n.href)} />
              ))}
              <div className="flex h-full min-w-0 flex-1 items-center justify-center">
                <button
                  onClick={() => open()} aria-label={t('Nhập nhanh')} title={t('Nhập nhanh')} data-quick-fab=""
                  className="flex h-12 w-12 shrink-0 touch-manipulation items-center justify-center rounded-full bg-gradient-to-br from-brand-300 via-brand-400 to-brand2-400 text-white shadow-[0_8px_18px_-6px_var(--glow),inset_0_1px_0_rgba(255,255,255,.45)] ring-1 ring-inset ring-white/50 transition duration-200 active:scale-90"
                >
                  <Plus size={26} strokeWidth={2.8} aria-hidden="true" />
                </button>
              </div>
              {DOCK_NAV.slice(2).map((n, i) => (
                <DockItem key={n.href} n={n} active={dockIdx === i + 2} current={is(n.href)} />
              ))}
            </div>
          </nav>

          {noticeOpen && <NoticePanel onClose={closeNotice} onOpenWhy={openWhy} escape={!why} />}
          {lookOpen && <LookPanel onClose={closeLook} />}
          <AdviceDetail advice={why} report={todayReport} onClose={() => setWhy(null)} onLeave={() => { setWhy(null); setNoticeOpen(false); }} />

          <QuickAdd open={quick.open} editing={quick.tx} tab={quick.tab} onTab={setTab} onClose={closeQuick} />
          <TourRoot />
        </div>
      </MoneyFxProvider>
    </QC.Provider>
  );
}

/** Chỉ biểu tượng (nhãn đọc qua aria-label + tooltip). `active` = ô đang sáng (kể cả ở trang con); `current` = đúng trang đang xem. */
function DockItem({ n, active, current }: { n: NavDef; active: boolean; current: boolean }) {
  const I = n.icon;
  return (
    <Link
      href={n.href} aria-current={current ? 'page' : undefined} data-dock-on={active} title={t(n.label)}
      aria-label={t(n.label)}
      className={`relative flex h-full min-w-0 flex-1 touch-manipulation items-center justify-center transition-colors duration-300 ${active ? 'text-brand-800' : 'text-faint'}`}
    >
      <I size={24} strokeWidth={active ? 2.4 : 2} aria-hidden="true" className={`transition-transform duration-300 ${active ? 'scale-110' : ''}`} />
    </Link>
  );
}

/** Số đỏ nhỏ trên biểu tượng (thanh dưới) hoặc bên phải nhãn (thanh bên). */
function Badge({ n, rail }: { n: number; rail?: boolean }) {
  return (
    <span
      aria-hidden="true" data-badge={n}
      className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10.5px] font-bold leading-none text-white ring-2 ring-white ${rail ? 'ml-auto short:absolute short:right-1 short:top-1 short:ml-0' : 'absolute -right-2.5 -top-1.5'}`}
    >
      {n > 9 ? '9+' : n}
    </span>
  );
}

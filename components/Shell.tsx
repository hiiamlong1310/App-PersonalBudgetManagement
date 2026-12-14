'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen, ChartPie, ChevronLeft, LayoutGrid, Plus, Settings, Sun, TrendingUp, Wallet,
} from 'lucide-react';
import type { Tx } from '@/lib/domain/types';
import { periodLabel, periodOf } from '@/lib/domain/period';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import { MoneyFxProvider } from './MoneyFx';
import { QuickAdd } from './QuickAdd';
import { SyncBadge } from './SyncBadge';
import { Modal, type IconType } from './ui';

interface QuickCtx { open: (t?: Tx) => void }
const QC = createContext<QuickCtx>({ open: () => {} });
export const useQuick = () => useContext(QC);

/** `label`, `group` là câu tiếng Việt, dịch lúc vẽ bằng t(). `tint` = ô biểu tượng pastel. */
interface NavDef { href: string; label: string; icon: IconType; group: string; tint: string }
const NAV: NavDef[] = [
  { href: '/', label: 'Hôm nay', icon: Sun, group: 'Hằng ngày', tint: 'from-amber-100 to-orange-200 text-orange-800' },
  { href: '/bao-cao/', label: 'Báo cáo', icon: ChartPie, group: 'Hằng ngày', tint: 'from-sky-100 to-blue-200 text-blue-800' },
  { href: '/ngan-sach/', label: 'Ngân sách', icon: Wallet, group: 'Kế hoạch', tint: 'from-violet-100 to-indigo-200 text-indigo-800' },
  { href: '/tong-hop/', label: 'Tổng hợp năm', icon: TrendingUp, group: 'Kế hoạch', tint: 'from-brand2-100 to-brand-200 text-brand2-800' },
  { href: '/huong-dan/', label: 'Hướng dẫn', icon: BookOpen, group: 'Khác', tint: 'from-lime-100 to-green-200 text-green-800' },
  { href: '/cai-dat/', label: 'Cài đặt', icon: Settings, group: 'Khác', tint: 'from-slate-100 to-slate-200 text-slate-700' },
];
/** Trang con không có trên thanh điều hướng: mở từ trang cha (Nhật ký = nút kính lúp ở Hôm nay). */
const SUB: { href: string; label: string; parent: string }[] = [
  { href: '/nhat-ky/', label: 'Nhật ký', parent: '/' },
];
const DOCK = ['/', '/bao-cao/', '/ngan-sach/'];
const MORE = NAV.filter((n) => !DOCK.includes(n.href));
const GROUPS = [...new Set(NAV.map((n) => n.group))];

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
  const { today } = useApp();
  const [quick, setQuick] = useState<{ open: boolean; tx: Tx | null }>({ open: false, tx: null });
  const [more, setMore] = useState(false);
  const open = useCallback((tx?: Tx) => setQuick({ open: true, tx: tx ?? null }), []);
  const closeQuick = useCallback(() => setQuick((q) => ({ ...q, open: false })), []);
  const closeMore = useCallback(() => setMore(false), []);
  const ctx = useMemo(() => ({ open }), [open]);
  const is = (h: string) => (h === '/' ? path === '/' : path.startsWith(h.replace(/\/$/, '')));
  const sub = SUB.find((n) => is(n.href));
  /** Mục điều hướng đang sáng: trang hiện tại, hoặc trang cha khi đang ở trang con. */
  const lit = (h: string) => is(h) || sub?.parent === h;
  const current = sub ?? NAV.find((n) => is(n.href));
  const moreActive = MORE.some((m) => is(m.href));
  const dockIdx = lit('/') ? 0 : is('/bao-cao/') ? 1 : is('/ngan-sach/') ? 3 : moreActive ? 4 : -1;
  const period = t(periodLabel(periodOf(today)));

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
          <aside className="glass-strong fixed bottom-3 left-3 top-3 z-30 hidden w-64 flex-col rounded-[26px] desk:flex short:bottom-2 short:left-[calc(env(safe-area-inset-left)+8px)]! short:top-2 short:w-[4.25rem]! short:rounded-[22px]">
            <div className="flex items-center gap-3 px-5 pb-4 pt-5 short:justify-center short:px-0 short:pb-2 short:pt-3">
              <Logo />
              <div className="min-w-0 leading-tight short:hidden">
                <div className="font-display text-[16px] font-bold tracking-[-0.01em] text-ink">{t('Sổ tài chính')}</div>
                <div className="text-[12px] font-medium text-faint">{period}</div>
              </div>
            </div>
            <div className="px-3 short:px-2">
              <button onClick={() => open()} title={t('Nhập giao dịch')} className="group flex h-11 w-full items-center justify-center gap-2 rounded-2xl short:gap-0 bg-gradient-to-br from-brand-200 to-brand2-200 font-semibold text-brand-900 shadow-[0_10px_24px_-12px_var(--glow),inset_0_1px_0_rgba(255,255,255,.65)] ring-1 ring-inset ring-brand-500/25 transition duration-200 hover:brightness-[1.04] active:scale-[.98]">
                <Plus size={18} strokeWidth={2.6} className="transition-transform duration-300 group-hover:rotate-90" /><span className="short:sr-only">{t('Nhập giao dịch')}</span>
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
            </nav>
            <div className="flex justify-center border-t border-slate-900/[.06] px-3 py-3 short:px-1 short:py-2"><SyncBadge rail /></div>
          </aside>

          {/* ── Thanh trên (điện thoại) ── */}
          <header className="glass-strong sticky top-0 z-20 flex h-[calc(env(safe-area-inset-top)+56px)] items-center justify-between gap-2 !rounded-none !border-x-0 !border-t-0 px-4 pt-[env(safe-area-inset-top)] desk:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              {sub ? (
                <Link href={sub.parent} aria-label={t('Quay lại')} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition hover:bg-white/60 active:scale-90">
                  <ChevronLeft size={24} strokeWidth={2.4} />
                </Link>
              ) : <Logo size={30} />}
              <div className="min-w-0 leading-tight">
                <div className="truncate font-display text-[15px] font-bold text-ink">{t(current?.label ?? 'Sổ tài chính')}</div>
                <div className="text-[11px] font-medium text-faint">{period}</div>
              </div>
            </div>
            <SyncBadge />
          </header>

          <main className="mx-auto min-w-0 max-w-[1440px] px-3.5 pb-[calc(env(safe-area-inset-bottom)+112px)] pt-4 sm:px-5 desk:px-7 desk:pb-12 desk:pt-7 short:pl-3! short:pr-[calc(env(safe-area-inset-right)+12px)]! short:pt-3! short:pb-[calc(env(safe-area-inset-bottom)+20px)]!">
            <div key={path} className="page">{children}</div>
          </main>

          {/* ── Thanh dưới nổi (điện thoại) ── */}
          <nav aria-label={t('Điều hướng chính')} className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-30 desk:hidden">
            <div className="glass-strong relative grid h-[66px] grid-cols-5 items-center rounded-[26px] px-1">
              {dockIdx >= 0 && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-[7px] left-1 top-[7px] rounded-[20px] bg-brand-500/[.12] ring-1 ring-brand-600/10 transition-transform duration-500 ease-[cubic-bezier(.34,1.3,.64,1)]"
                  style={{ width: 'calc((100% - 8px) / 5)', transform: `translateX(${dockIdx * 100}%)` }}
                />
              )}
              <DockItem n={NAV[0]} active={dockIdx === 0} />
              <DockItem n={NAV[1]} active={dockIdx === 1} />
              <div className="relative flex justify-center">
                <button
                  onClick={() => open()} aria-label={t('Nhập giao dịch')}
                  className="-mt-9 flex h-[58px] w-[58px] items-center justify-center rounded-full bg-gradient-to-br from-brand-200 via-brand-300 to-brand2-300 text-brand-900 shadow-[0_12px_26px_-8px_var(--glow),inset_0_1px_0_rgba(255,255,255,.6)] ring-[5px] ring-white/85 transition duration-200 active:scale-90"
                >
                  <Plus size={28} strokeWidth={2.6} />
                </button>
              </div>
              <DockItem n={NAV[2]} active={dockIdx === 3} />
              <button onClick={() => setMore(true)} className={`relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-300 ${dockIdx === 4 ? 'text-brand-800' : 'text-faint'}`}>
                <LayoutGrid size={22} strokeWidth={dockIdx === 4 ? 2.4 : 2} className={`transition-transform duration-300 ${dockIdx === 4 ? 'scale-110' : ''}`} />{t('Thêm')}
              </button>
            </div>
          </nav>

          <Modal open={more} onClose={closeMore} title={t('Thêm')}>
            <div className="stagger grid grid-cols-2 gap-2.5 pb-2 sm:grid-cols-3">
              {MORE.map((n) => {
                const I = n.icon;
                const on = is(n.href);
                return (
                  <Link
                    key={n.href} href={n.href} onClick={closeMore}
                    className={`flex flex-col gap-3 rounded-[20px] p-3.5 font-semibold transition duration-200 active:scale-[.97] ${on ? 'bg-white shadow-[0_8px_20px_-12px_rgba(15,23,42,.35)] ring-2 ring-brand-500/40' : 'bg-white/60 ring-1 ring-slate-900/[.06] hover:bg-white'}`}
                  >
                    <span className={`flex h-10 w-10 items-center justify-center rounded-[13px] bg-gradient-to-br ${n.tint} shadow-[0_6px_14px_-8px_rgba(15,23,42,.4)]`}>
                      <I size={20} strokeWidth={2.2} />
                    </span>
                    <span className="text-[14.5px] leading-tight text-ink">{t(n.label)}</span>
                  </Link>
                );
              })}
            </div>
          </Modal>

          <QuickAdd open={quick.open} editing={quick.tx} onClose={closeQuick} />
        </div>
      </MoneyFxProvider>
    </QC.Provider>
  );
}

function DockItem({ n, active }: { n: NavDef; active: boolean }) {
  const I = n.icon;
  return (
    <Link href={n.href} aria-current={active ? 'page' : undefined} className={`relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-300 ${active ? 'text-brand-800' : 'text-faint'}`}>
      <I size={22} strokeWidth={active ? 2.4 : 2} className={`transition-transform duration-300 ${active ? 'scale-110' : ''}`} />
      {t(n.label)}
    </Link>
  );
}

'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Tx } from '@/lib/domain/types';
import { QuickAdd } from './QuickAdd';
import { SyncBadge } from './SyncBadge';
import { Modal } from './ui';

interface QuickCtx { open: (t?: Tx) => void }
const QC = createContext<QuickCtx>({ open: () => {} });
export const useQuick = () => useContext(QC);

const MAIN = [
  { href: '/', label: 'Hôm nay', icon: '◎' },
  { href: '/nhat-ky/', label: 'Nhật ký', icon: '≣' },
  { href: '/bao-cao/', label: 'Báo cáo', icon: '▥' },
];
const MORE = [
  { href: '/lich/', label: 'Lịch', icon: '▦' },
  { href: '/ngan-sach/', label: 'Ngân sách', icon: '◫' },
  { href: '/tong-hop/', label: 'Tổng hợp năm', icon: '∑' },
  { href: '/huong-dan/', label: 'Hướng dẫn', icon: '?' },
  { href: '/luu-tru/', label: 'Lưu trữ Kỳ 10', icon: '▤' },
  { href: '/cai-dat/', label: 'Cài đặt', icon: '⚙' },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '/';
  const [quick, setQuick] = useState<{ open: boolean; tx: Tx | null }>({ open: false, tx: null });
  const [more, setMore] = useState(false);
  const open = useCallback((tx?: Tx) => setQuick({ open: true, tx: tx ?? null }), []);
  const ctx = useMemo(() => ({ open }), [open]);
  const is = (h: string) => (h === '/' ? path === '/' : path.startsWith(h.replace(/\/$/, '')));
  const moreActive = MORE.some((m) => is(m.href));

  return (
    <QC.Provider value={ctx}>
      <div className="min-h-dvh md:pl-56">
        {/* Thanh bên cho máy tính */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-[#d4d4d4] bg-[#fafafa] md:flex">
          <div className="flex items-center gap-2 px-4 py-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#404040] text-xl text-white">₫</div>
            <div className="font-bold text-black">Sổ tài chính</div>
          </div>
          <nav className="flex-1 space-y-0.5 px-2">
            {[...MAIN, ...MORE].map((n) => (
              <Link key={n.href} href={n.href} className={`flex items-center gap-3 rounded-md px-3 py-2 text-[15px] font-bold ${is(n.href) ? 'bg-[#404040] text-white' : 'text-[#404040] hover:bg-[#ececec]'}`}>
                <span className="w-5 text-center">{n.icon}</span>{n.label}
              </Link>
            ))}
          </nav>
          <div className="space-y-2 p-3">
            <button onClick={() => open()} className="w-full rounded-md bg-[#2e9c8f] py-2.5 font-bold text-white hover:brightness-95">＋ Nhập giao dịch</button>
            <div className="text-center"><SyncBadge /></div>
          </div>
        </aside>

        {/* Thanh trên cho điện thoại */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#e3e3e3] bg-white/95 px-3 py-2 backdrop-blur md:hidden">
          <span className="font-bold text-black">Sổ tài chính</span>
          <SyncBadge />
        </header>

        <main className="mx-auto min-w-0 max-w-[1400px] px-3 pb-28 pt-3 md:px-6 md:pb-10 md:pt-5">{children}</main>

        {/* Thanh điều hướng dưới (điện thoại) */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t border-[#d4d4d4] bg-white md:hidden">
          {MAIN.slice(0, 2).map((n) => <NavItem key={n.href} {...n} active={is(n.href)} />)}
          <button onClick={() => open()} aria-label="Nhập giao dịch" className="relative -top-3 mx-auto flex h-14 w-14 flex-col items-center justify-center rounded-full bg-[#2e9c8f] text-white shadow-lg active:scale-95">
            <span className="text-2xl leading-none">＋</span><span className="text-[10px] font-bold">Nhập</span>
          </button>
          <NavItem {...MAIN[2]} active={is(MAIN[2].href)} />
          <button onClick={() => setMore(true)} className={`flex flex-col items-center py-2 text-[11px] font-bold ${moreActive ? 'text-black' : 'text-[#7f7f7f]'}`}>
            <span className="text-lg leading-none">⋯</span>Thêm
          </button>
        </nav>

        <Modal open={more} onClose={() => setMore(false)} title="Thêm">
          <div className="grid grid-cols-2 gap-2">
            {MORE.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setMore(false)} className={`flex items-center gap-2 rounded-lg border px-3 py-3 font-bold ${is(n.href) ? 'border-black bg-[#f2f2f2]' : 'border-[#d4d4d4]'}`}>
                <span className="w-5 text-center text-lg">{n.icon}</span>{n.label}
              </Link>
            ))}
          </div>
        </Modal>

        <QuickAdd open={quick.open} editing={quick.tx} onClose={() => setQuick({ open: false, tx: null })} />
      </div>
    </QC.Provider>
  );
}

function NavItem({ href, label, icon, active }: { href: string; label: string; icon: string; active: boolean }) {
  return (
    <Link href={href} className={`flex flex-col items-center py-2 text-[11px] font-bold ${active ? 'text-black' : 'text-[#7f7f7f]'}`}>
      <span className="text-lg leading-none">{icon}</span>{label}
    </Link>
  );
}

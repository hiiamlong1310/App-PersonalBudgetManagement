'use client';
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { fmt } from '@/lib/format';

export function Money({ v, zero, className = '' }: { v: number | null | undefined; zero?: string; className?: string }) {
  return <span className={`${v !== null && v !== undefined && Math.round(v) < 0 ? 'neg' : ''} ${className}`}>{fmt(v, zero)}</span>;
}

export function Card({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-lg border border-[#d4d4d4] bg-white ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-2 border-b border-[#e3e3e3] px-3 py-2">
          <h2 className="text-[15px] font-bold text-black">{title}</h2>
          {right}
        </header>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

export function PageTitle({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h1 className="text-xl font-bold text-black">{title}</h1>
        {sub && <div className="text-sm text-[#595959]">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' | 'subtle'; small?: boolean };
export function Btn({ kind = 'subtle', small, className = '', ...p }: BtnProps) {
  const base = 'inline-flex items-center justify-center gap-1 rounded-md font-bold transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none';
  const size = small ? 'px-2.5 py-1 text-[13px]' : 'px-4 py-2 text-[15px] min-h-[40px]';
  const k = {
    primary: 'bg-[#404040] text-white hover:bg-black',
    danger: 'bg-[#d9534f] text-white hover:bg-[#c0443f]',
    ghost: 'bg-transparent text-[#404040] hover:bg-[#f2f2f2]',
    subtle: 'border border-[#bfbfbf] bg-white text-[#404040] hover:bg-[#f2f2f2]',
  }[kind];
  return <button type="button" className={`${base} ${size} ${k} ${className}`} {...p} />;
}

export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="safe-bottom flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <header className="flex items-center justify-between border-b border-[#e3e3e3] px-4 py-3">
          <h2 className="text-lg font-bold text-black">{title}</h2>
          <button aria-label="Đóng" onClick={onClose} className="h-9 w-9 rounded-full text-2xl leading-none text-[#595959] hover:bg-[#f2f2f2]">×</button>
        </header>
        <div className="overflow-y-auto p-4">{children}</div>
        {footer && <footer className="flex gap-2 border-t border-[#e3e3e3] p-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-[13px] font-bold text-[#404040]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#7f7f7f]">{hint}</span>}
    </label>
  );
}
export const inputCls = 'w-full rounded-md border border-[#bfbfbf] bg-white px-3 py-2 text-[16px] outline-none focus:border-[#404040] focus:ring-2 focus:ring-[#404040]/20';

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-[#bfbfbf] p-6 text-center text-sm text-[#7f7f7f]">{children}</div>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'warn' | 'bad' }) {
  const bg = tone === 'bad' ? 'bg-[#d9534f] text-white' : tone === 'warn' ? 'bg-[#fff1c2]' : 'bg-white';
  return (
    <div className={`rounded-lg border border-[#d4d4d4] px-3 py-2 ${bg}`}>
      <div className={`text-[12px] font-bold ${tone === 'bad' ? 'text-white/90' : 'text-[#595959]'}`}>{label}</div>
      <div className="text-xl font-bold tabular-nums">{value}</div>
      {sub && <div className={`text-[12px] ${tone === 'bad' ? 'text-white/90' : 'text-[#7f7f7f]'}`}>{sub}</div>}
    </div>
  );
}

export function PeriodNav({ label, onPrev, onNext, onToday, sub }: { label: string; onPrev: () => void; onNext: () => void; onToday?: () => void; sub?: string }) {
  return (
    <div className="flex items-center gap-1">
      <Btn small onClick={onPrev} aria-label="Kỳ trước">‹</Btn>
      <div className="min-w-[8.5rem] text-center leading-tight">
        <div className="font-bold text-black">{label}</div>
        {sub && <div className="text-[11px] text-[#7f7f7f]">{sub}</div>}
      </div>
      <Btn small onClick={onNext} aria-label="Kỳ sau">›</Btn>
      {onToday && <Btn small kind="ghost" onClick={onToday}>Kỳ này</Btn>}
    </div>
  );
}

'use client';
import { useEffect, useId, useState, type ButtonHTMLAttributes, type ComponentType, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { toneClass, type Tone } from '@/lib/domain/tone';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

export type IconType = ComponentType<{ className?: string; size?: number; strokeWidth?: number }>;

/** Số tiền. `tone`: 'in' xanh, 'out' đỏ, 'signed' dương xanh / âm đỏ; không có tone thì chỉ số âm đỏ. */
export function Money({ v, zero, tone, className = '' }: { v: number | null | undefined; zero?: string; tone?: Tone | 'signed'; className?: string }) {
  return <span className={`amt ${toneClass(v, tone)} ${className}`}>{fmt(v, zero)}</span>;
}

/** Khối kính. `flush` = bỏ lề trong (cho bảng tràn sát mép). */
export function Card({ title, right, children, className = '', flush, icon: Icon }: {
  title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; flush?: boolean; icon?: IconType;
}) {
  return (
    <section className={`glass min-w-0 overflow-hidden rounded-[22px] ${className}`}>
      {(title || right) && (
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-3.5 sm:px-5">
          <h2 className="flex min-w-0 items-center gap-2 font-display text-[15px] font-semibold tracking-[-0.005em] text-ink">
            {Icon && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600/10 text-brand-700"><Icon size={16} strokeWidth={2.2} /></span>}
            <span className="min-w-0">{title}</span>
          </h2>
          {right}
        </header>
      )}
      <div className={flush ? '' : `px-4 pb-4 sm:px-5 ${title || right ? 'pt-1' : 'pt-4'}`}>{children}</div>
    </section>
  );
}

export function PageTitle({ title, sub, right, eyebrow }: { title: string; sub?: ReactNode; right?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-brand-700">{eyebrow}</div>}
        <h1 className="font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-ink md:text-[30px]">{title}</h1>
        {sub && <div className="mt-1.5 text-pretty text-[13.5px] leading-snug text-muted">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' | 'subtle'; small?: boolean };
export function Btn({ kind = 'subtle', small, className = '', ...p }: BtnProps) {
  const base = 'inline-flex select-none items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition-[transform,background-color,box-shadow,filter,color] duration-200 ease-out active:scale-[.97] disabled:pointer-events-none disabled:opacity-45';
  const size = small ? 'h-9 rounded-[10px] px-3 text-[13px]' : 'h-11 rounded-xl px-4 text-[15px]';
  const k = {
    primary: 'bg-gradient-to-br from-brand-200 to-brand2-200 text-brand-900 ring-1 ring-inset ring-brand-500/25 shadow-[0_10px_22px_-12px_var(--glow),inset_0_1px_0_rgba(255,255,255,.65)] hover:brightness-[1.04]',
    danger: 'bg-gradient-to-br from-red-100 to-rose-200 text-red-800 ring-1 ring-inset ring-red-400/30 shadow-[0_10px_22px_-12px_rgba(244,63,94,.55),inset_0_1px_0_rgba(255,255,255,.65)] hover:brightness-[1.03]',
    ghost: 'bg-transparent text-ink-2 hover:bg-slate-900/[.05]',
    subtle: 'bg-white/75 text-ink-2 shadow-[0_1px_2px_rgba(15,23,42,.06)] ring-1 ring-slate-900/10 hover:bg-white hover:ring-slate-900/15',
  }[kind];
  return <button type="button" className={`${base} ${size} ${k} ${className}`} {...p} />;
}

export function IconBtn({ className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition duration-200 hover:bg-white active:scale-90 ${className}`} {...p}>
      {children}
    </button>
  );
}

/** true sau khi trình duyệt rảnh lần đầu (dựng sẵn khung hay dùng để lần mở đầu không bị khựng). */
function useIdleReady(on: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!on || ready) return;
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => setReady(true), { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const tm = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(tm);
  }, [on, ready]);
  return ready;
}

/** Đang mở khung: tạm dừng nền chuyển động để máy dồn sức cho hiệu ứng của khung. */
let openModals = 0;
const markModal = (d: 1 | -1) => {
  openModals = Math.max(0, openModals + d);
  document.documentElement.classList.toggle('modal-open', openModals > 0);
};

/** Giữ phần tử thêm một chút sau khi đóng để chạy hiệu ứng thoát. */
function usePresence(open: boolean, ms: number) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) { setMounted(true); setClosing(false); return; }
    if (!mounted) return;
    setClosing(true);
    const tm = setTimeout(() => { setMounted(false); setClosing(false); }, ms);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return { mounted, closing };
}

/**
 * Khung nổi (điện thoại: trượt từ dưới lên). Nền khung là trắng đục, không làm mờ phía sau:
 * làm mờ một khối đang trượt buộc máy vẽ lại vùng mờ ở mọi khung hình → giật trên điện thoại.
 * `keepMounted`: dựng sẵn lúc rảnh và giữ lại sau khi đóng (ẩn đi) → mở ra chỉ còn chạy hiệu ứng.
 */
export function Modal({ open, onClose, title, children, footer, wide, keepMounted }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean | 'xl'; keepMounted?: boolean;
}) {
  const { mounted, closing } = usePresence(open, 260);
  const warm = useIdleReady(!!keepMounted);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    markModal(1);
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev; markModal(-1); };
  }, [open, onClose]);
  const hidden = !mounted;
  if (hidden && !(keepMounted && warm)) return null;
  return (
    <div
      inert={hidden} aria-hidden={hidden || undefined}
      className={`fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6 short:p-2 short:pl-[calc(env(safe-area-inset-left)+8px)] short:pr-[calc(env(safe-area-inset-right)+8px)] ${closing || hidden ? 'pointer-events-none' : ''} ${hidden ? 'invisible' : ''}`}
    >
      <div className={`absolute inset-0 bg-slate-900/30 ${hidden ? 'opacity-0' : closing ? 'fade-out' : 'fade-in'}`} onMouseDown={onClose} aria-hidden="true" />
      <div
        role="dialog" aria-modal="true" aria-labelledby={id}
        className={`sheet-panel relative flex max-h-[92dvh] w-full flex-col short:max-h-[calc(100dvh-16px)] rounded-t-[28px] sm:rounded-[28px] ${wide === 'xl' ? 'sm:max-w-2xl md:max-w-3xl' : wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} ${hidden ? 'translate-y-full sm:translate-y-0' : closing ? 'sheet-out' : 'sheet-in'}`}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-slate-900/15 sm:hidden" aria-hidden="true" />
        <header className="flex shrink-0 items-center justify-between gap-2 px-5 pb-2 pt-3 sm:pt-4">
          <h2 id={id} className="font-display text-[19px] font-bold tracking-[-0.01em] text-ink">{title}</h2>
          <button aria-label={t('Đóng')} onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-slate-900/[.06] active:scale-90">
            <X size={20} />
          </button>
        </header>
        <div className="scroll-thin overflow-y-auto overscroll-contain px-5 pb-4 pt-1">{children}</div>
        {footer && <footer className="flex shrink-0 gap-2 border-t border-slate-900/[.06] px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 sm:pb-4">{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[12.5px] text-faint">{hint}</span>}
    </label>
  );
}
export const inputCls =
  'w-full rounded-xl border border-slate-900/10 bg-white/80 px-3.5 py-2.5 text-[16px] text-ink shadow-[inset_0_1px_2px_rgba(15,23,42,.04)] outline-none transition duration-200 placeholder:text-slate-400 hover:border-slate-900/20 focus:border-brand-600/60 focus:bg-white focus:ring-4 focus:ring-brand-500/15';

export function Empty({ children, icon: Icon }: { children: ReactNode; icon?: IconType }) {
  return (
    <div className="glass flex flex-col items-center gap-2 rounded-[22px] px-6 py-10 text-center text-[14px] text-muted">
      {Icon && <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600/10 text-brand-700"><Icon size={22} /></span>}
      {children}
    </div>
  );
}

export function Stat({ label, value, sub, tone, money, icon: Icon, className = '' }: {
  label: string; value: ReactNode; sub?: ReactNode; tone?: 'warn' | 'bad'; icon?: IconType; className?: string;
  /** Số tiền vào (xanh) hay ra (đỏ): tô màu số và biểu tượng. */
  money?: Tone;
}) {
  const c = tone === 'bad'
    ? { box: '!bg-red-50/85 !border-red-200/80', label: 'text-red-800', value: 'text-red-700', sub: 'text-red-800/80', icon: 'bg-red-500/12 text-red-600' }
    : tone === 'warn'
      ? { box: '!bg-amber-50/85 !border-amber-200/80', label: 'text-amber-900', value: 'text-amber-900', sub: 'text-amber-900/75', icon: 'bg-amber-500/15 text-amber-700' }
      : { box: '', label: 'text-muted', value: 'text-ink', sub: 'text-faint', icon: 'bg-brand-600/10 text-brand-700' };
  if (money === 'in') { c.value = 'amt-in'; c.icon = 'bg-emerald-100 text-[var(--money-in)]'; }
  if (money === 'out') { c.value = 'amt-out'; c.icon = 'bg-red-100 text-[var(--money-out)]'; }
  return (
    <div className={`glass group min-w-0 rounded-[20px] px-4 py-3.5 transition duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-16px_rgba(15,23,42,.25)] ${c.box} ${className}`}>
      <div className="flex items-start justify-between gap-2">
        {/* Điện thoại: nhãn luôn chiếm 2 dòng để số tiền các thẻ cùng hàng thẳng nhau */}
        <div className={`text-balance text-[12.5px] font-medium leading-snug ${className.includes('col-span-2') ? '' : 'max-sm:min-h-[2.75em]'} ${c.label}`}>{label}</div>
        {Icon && <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-110 ${c.icon}`}><Icon size={15} strokeWidth={2.2} /></span>}
      </div>
      <div className={`amt mt-1 truncate font-display text-[21px] font-bold leading-tight tracking-[-0.01em] ${c.value}`}>{value}</div>
      {sub && <div className={`mt-0.5 text-pretty text-[12px] leading-snug ${c.sub}`}>{sub}</div>}
    </div>
  );
}

export function Pill({ tone, children }: { tone?: 'bad' | 'warn' | 'plain'; children: ReactNode }) {
  return <span className={`pill ${tone ? `pill-${tone}` : ''}`}>{children}</span>;
}

/** Đổi `k` thì nội dung chạy lại hiệu ứng hiện ra (đổi kỳ, đổi năm…). */
export function Swap({ k, children, className = '' }: { k: string; children: ReactNode; className?: string }) {
  return <div key={k} className={`swap ${className}`}>{children}</div>;
}

export function PeriodNav({ label, onPrev, onNext, onToday, sub }: { label: string; onPrev: () => void; onNext: () => void; onToday?: () => void; sub?: string }) {
  return (
    <div className="glass inline-flex items-center gap-0.5 rounded-full p-1">
      <IconBtn onClick={onPrev} aria-label={t('Kỳ trước')}><ChevronLeft size={19} /></IconBtn>
      <div className="min-w-[8.5rem] px-1 text-center leading-tight">
        <div key={label} className="fade-in font-display text-[15px] font-semibold text-ink">{label}</div>
        {sub && <div key={sub} className="fade-in text-[11px] text-faint">{sub}</div>}
      </div>
      <IconBtn onClick={onNext} aria-label={t('Kỳ sau')}><ChevronRight size={19} /></IconBtn>
      {onToday && (
        <button type="button" onClick={onToday} className="ml-0.5 h-10 rounded-full bg-brand-600/10 px-3.5 text-[13px] font-semibold text-brand-800 transition hover:bg-brand-600/15 active:scale-95">
          {t('Kỳ này')}
        </button>
      )}
    </div>
  );
}

/** Danh sách cặp nhãn – giá trị. */
export function KV({ k, v, strong, tone }: { k: ReactNode; v: ReactNode; strong?: boolean; tone?: 'warn' }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 ${tone === 'warn' ? 'warn' : ''} ${strong ? 'font-semibold' : ''}`}>
      <dt className={`min-w-0 ${tone === 'warn' ? '' : 'text-muted'}`}>{k}</dt>
      <dd className={`amt shrink-0 text-right ${strong ? '' : 'font-semibold'} text-ink`}>{v}</dd>
    </div>
  );
}

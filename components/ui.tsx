'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type ReactNode } from 'react';
import { CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Info, X } from 'lucide-react';
import { useSheetSwipe, useSwipeDismiss } from '@/components/useTabSwipe';
import { toneClass, type Tone } from '@/lib/domain/tone';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

export type IconType = ComponentType<{ className?: string; size?: number; strokeWidth?: number }>;

/** Số tiền. `tone`: 'in' xanh, 'out' đỏ, 'signed' dương xanh / âm đỏ; không có tone thì chỉ số âm đỏ. */
export function Money({ v, zero, tone, className = '' }: { v: number | null | undefined; zero?: string; tone?: Tone | 'signed'; className?: string }) {
  return <span className={`amt ${toneClass(v, tone)} ${className}`}>{fmt(v, zero)}</span>;
}

/** Khối kính. `flush` = bỏ lề trong (cho bảng tràn sát mép). `hint` = chữ giải thích ẩn sau nút ⓘ. */
export function Card({ title, right, children, className = '', flush, icon: Icon, hint }: {
  title?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; flush?: boolean; icon?: IconType; hint?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const head = title || right || hint;
  // Thẻ chỉ có tiêu đề + nút (thân trống): bỏ phần thân để không thừa khoảng trắng phía dưới.
  const bare = head && (children === undefined || children === null || children === false || children === '');
  return (
    <section className={`glass min-w-0 overflow-hidden rounded-[22px] ${className}`}>
      {head && (
        <header className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-3 pt-2.5 sm:px-5 sm:pt-3 ${bare ? 'pb-2.5 sm:pb-3' : 'pb-1.5 sm:pb-2'}`}>
          {/* Tiêu đề: rộng tối thiểu 6.5rem rồi mới đẩy phần bên phải xuống dòng (nút nhỏ, nút chọn 2 mục luôn nằm cùng hàng) */}
          <h2 className="flex min-w-[min(6.5rem,100%)] flex-1 basis-0 items-center gap-1.5 font-display text-[15px] font-semibold leading-snug tracking-[-0.005em] text-ink sm:gap-2">
            {Icon && <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600/10 text-brand-700 sm:flex"><Icon size={16} strokeWidth={2.2} /></span>}
            <span className="min-w-0">{title}</span>
            {hint && <InfoBtn open={open} onClick={() => setOpen((o) => !o)} controls={id} />}
          </h2>
          {right && <div className="ml-auto max-w-full shrink-0">{right}</div>}
        </header>
      )}
      {hint && <Collapse open={open} id={id}><HintText className={`mx-3 sm:mx-5 ${bare ? 'mb-3' : 'mb-2'}`}>{hint}</HintText></Collapse>}
      {!bare && <div className={flush ? '' : `px-3 pb-3 sm:px-5 sm:pb-4 ${head ? 'pt-1' : 'pt-3 sm:pt-4'}`}>{children}</div>}
    </section>
  );
}

/** Mở / đóng mượt (cao từ 0 → đủ nội dung). Đóng thì `inert` để không bấm nhầm vào phần ẩn. */
export function Collapse({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} inert={!open}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

/** Nút ⓘ: bấm để xem chữ giải thích (mặc định ẩn cho gọn). */
export function InfoBtn({ open, onClick, controls }: { open: boolean; onClick: () => void; controls: string }) {
  return (
    <button
      type="button" onClick={onClick} aria-expanded={open} aria-controls={controls} aria-label={t('Giải thích')} title={t('Giải thích')}
      className={`-my-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-slate-900/[.05] active:scale-90 ${open ? 'text-brand-700' : 'text-faint'}`}
    >
      <Info size={17} strokeWidth={2.2} />
    </button>
  );
}

function HintText({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white/60 px-3 py-2 text-pretty text-[12.5px] font-normal leading-normal sm:px-3.5 sm:py-2.5 sm:text-[13px] sm:leading-relaxed text-muted ring-1 ring-slate-900/[.05] ${className}`}>{children}</div>;
}

/** Chữ giải thích đứng riêng: chỉ hiện nút ⓘ, bấm mới mở. */
export function Hint({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id}
        className={`-ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[12.5px] font-medium transition hover:bg-slate-900/[.04] ${open ? 'text-brand-700' : 'text-faint'}`}
      >
        <Info size={15} strokeWidth={2.2} aria-hidden="true" />{label ?? t('Giải thích')}
      </button>
      <Collapse open={open} id={id}><HintText className="mt-1">{children}</HintText></Collapse>
    </div>
  );
}

/**
 * Khối thu gọn: chỉ hiện tiêu đề + một con số tóm tắt; bấm vào mới mở nội dung.
 * Nội dung chỉ được dựng ở lần mở đầu tiên (biểu đồ, bảng dài không làm chậm lúc vào trang).
 */
export function Fold({ title, icon: Icon, summary, children, className = '', hint, defaultOpen = false, anchor }: {
  title: ReactNode; icon?: IconType; summary?: ReactNode; children: ReactNode; className?: string; hint?: ReactNode; defaultOpen?: boolean;
  /** id để mở thẳng bằng liên kết `#anchor` (tự mở và cuộn tới). */
  anchor?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [seen, setSeen] = useState(defaultOpen);
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const toggle = () => { setSeen(true); setOpen((o) => !o); };
  useEffect(() => {
    if (!anchor) return;
    const go = () => {
      if (window.location.hash !== `#${anchor}`) return;
      setSeen(true); setOpen(true);
      window.setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    };
    go();
    const late = window.setTimeout(go, 150); // điều hướng trong app: địa chỉ (#) có thể cập nhật sau khi trang dựng
    window.addEventListener('hashchange', go);
    return () => { window.clearTimeout(late); window.removeEventListener('hashchange', go); };
  }, [anchor]);
  return (
    <section ref={ref} id={anchor} className={`glass min-w-0 scroll-mt-20 overflow-hidden rounded-[22px] ${className}`}>
      <h2 className="font-display text-[15px] font-semibold tracking-[-0.005em] text-ink">
        <button
          type="button" onClick={toggle} aria-expanded={open} aria-controls={id}
          className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-white/40 sm:min-h-[56px] sm:gap-2.5 sm:px-5 sm:py-2.5"
        >
          {Icon && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-600/10 text-brand-700 sm:h-7 sm:w-7"><Icon size={15} strokeWidth={2.2} /></span>}
          <span className="min-w-0 flex-1">{title}</span>
          {summary !== undefined && summary !== null && <span className="amt shrink-0 font-sans text-[14px] font-semibold text-ink-2">{summary}</span>}
          <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-faint transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <Collapse open={open} id={id}>
        {seen && (
          <div className="px-3 pb-3 pt-1 sm:px-5 sm:pb-4">
            {hint && <Hint className="mb-2">{hint}</Hint>}
            {children}
          </div>
        )}
      </Collapse>
    </section>
  );
}

/** Nút chọn 2–3 chế độ (7 ngày / cả kỳ…). */
export function Seg<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Viên trắng trượt tới nút đang chọn (đo vị trí thật nên đúng cả khi chữ xuống dòng / đổi ngôn ngữ)
  const [thumb, setThumb] = useState<{ x: number; w: number; ready: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const b = el.querySelector<HTMLElement>('[aria-checked="true"]');
      if (!b) { setThumb(null); return; }
      setThumb((p) => (p && p.x === b.offsetLeft && p.w === b.offsetWidth ? p : { x: b.offsetLeft, w: b.offsetWidth, ready: p !== null }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, options.length]);
  return (
    <div ref={box} role="radiogroup" aria-label={label} className="relative inline-flex max-w-full rounded-full bg-slate-900/[.05] p-1 ring-1 ring-inset ring-slate-900/[.04]">
      {thumb && <span aria-hidden="true" data-seg-thumb="" className={`seg-thumb ${thumb.ready ? 'ready' : ''}`} style={{ width: thumb.w, transform: `translateX(${thumb.x}px)` }} />}
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
            className={`relative min-h-9 min-w-0 flex-auto rounded-full px-2 text-[12.5px] font-semibold leading-tight sm:whitespace-nowrap sm:px-3 sm:text-[13px] transition-[background-color,color,box-shadow] duration-200 ${on ? `text-ink ${thumb ? '' : 'bg-white shadow-[0_1px_3px_rgba(15,23,42,.12)]'}` : 'text-muted hover:text-ink'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Nút gạt bật / tắt: cả hàng là một nút (vùng chạm ≥44px), viên tròn trượt có độ nảy. */
export function Switch({ checked, onChange, label, children, ...rest }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; children?: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role' | 'children'>) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} {...rest}
      className={`sw flex min-h-11 w-full touch-manipulation select-none items-center gap-3 rounded-2xl bg-white/60 px-3 text-left ring-1 ring-slate-900/10 transition active:scale-[.99] ${rest.className ?? ''}`}
    >
      <span className="min-w-0 flex-1 text-[14px] font-semibold text-ink">{children}</span>
      <span aria-hidden="true" className="sw-track"><span className="sw-thumb" /></span>
    </button>
  );
}

/**
 * Đầu trang. Điện thoại: thanh trên cùng đã có tên trang nên tiêu đề lớn chỉ dành cho trình đọc màn hình.
 * `hint` = chữ giải thích, ẩn sau nút ⓘ.
 */
export function PageTitle({ title, sub, right, hint }: { title: string; sub?: ReactNode; right?: ReactNode; hint?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  // Điện thoại: tiêu đề lớn chỉ dành cho trình đọc màn hình, nên nút ⓘ đứng cùng hàng với phần bên phải (không chiếm một dòng riêng)
  const bare = !sub && !right && !hint;
  return (
    <div className={`${bare ? 'mb-0' : 'mb-3'} desk:mb-5`}>
      <div className={`flex items-center justify-between gap-x-1 gap-y-2 desk:flex-wrap desk:items-end desk:gap-x-4 ${sub ? 'flex-wrap' : ''}`}>
        <div className={`min-w-0 ${sub ? '' : 'shrink-0'}`}>
          <div className="flex items-center gap-1">
            <h1 className="sr-only font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-ink desk:not-sr-only md:text-[30px]">{title}</h1>
            {hint && <InfoBtn open={open} onClick={() => setOpen((o) => !o)} controls={id} />}
          </div>
          {sub && <div className="text-pretty text-[13.5px] font-medium leading-snug text-muted desk:mt-1 desk:font-normal">{sub}</div>}
        </div>
        {right && <div className="min-w-0 flex-1 desk:flex-none">{right}</div>}
      </div>
      {hint && <Collapse open={open} id={id}><HintText className="mt-2">{hint}</HintText></Collapse>}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' | 'subtle'; small?: boolean };
export function Btn({ kind = 'subtle', small, className = '', ...p }: BtnProps) {
  const base = 'inline-flex select-none items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition-[transform,background-color,box-shadow,filter,color] duration-200 ease-out active:scale-[.97] disabled:pointer-events-none disabled:opacity-45';
  const size = small ? 'h-9 rounded-[10px] px-3 text-[13px]' : 'h-11 rounded-xl px-3.5 text-[15px] sm:px-4';
  const k = {
    primary: 'bg-gradient-to-br from-brand-200 to-brand2-200 text-brand-900 ring-1 ring-inset ring-brand-500/25 shadow-[0_10px_22px_-12px_var(--glow),inset_0_1px_0_rgba(255,255,255,.65)] hover:brightness-[1.04]',
    danger: 'bg-gradient-to-br from-red-100 to-rose-200 text-red-800 ring-1 ring-inset ring-red-400/30 shadow-[0_10px_22px_-12px_rgba(244,63,94,.55),inset_0_1px_0_rgba(255,255,255,.65)] hover:brightness-[1.03]',
    ghost: 'bg-transparent text-ink-2 hover:bg-slate-900/[.05]',
    subtle: 'bg-white/75 text-ink-2 shadow-[0_1px_2px_rgba(15,23,42,.06)] ring-1 ring-slate-900/10 hover:bg-white hover:ring-slate-900/15',
  }[kind];
  return <button type="button" className={`${base} ${size} ${k} ${className}`} {...p} />;
}

export type ActionKind = 'primary' | 'danger' | 'subtle' | 'tint' | 'ghost';
/** Lớp CSS của nút tròn chỉ có biểu tượng (dùng cho cả <button> lẫn <Link>). Luôn kèm aria-label + title. */
export const actionCls = (kind: ActionKind = 'subtle', extra = '') => {
  const k = {
    primary: 'bg-gradient-to-br from-brand-200 to-brand2-200 text-brand-900 ring-brand-500/25 shadow-[0_10px_22px_-12px_var(--glow),inset_0_1px_0_rgba(255,255,255,.65)] hover:brightness-[1.04]',
    danger: 'bg-gradient-to-br from-red-100 to-rose-200 text-red-800 ring-red-400/30 hover:brightness-[1.03]',
    tint: 'bg-brand-600/10 text-brand-800 ring-brand-600/15 hover:bg-brand-600/15',
    subtle: 'bg-white/80 text-ink-2 ring-slate-900/10 shadow-[0_1px_2px_rgba(15,23,42,.06)] hover:bg-white',
    ghost: 'bg-transparent text-ink-2 ring-transparent hover:bg-slate-900/[.05]',
  }[kind];
  return `inline-flex h-11 w-11 shrink-0 touch-manipulation select-none items-center justify-center rounded-full ring-1 ring-inset transition-[transform,background-color,filter] duration-200 active:scale-90 disabled:pointer-events-none disabled:opacity-45 ${k} ${extra}`;
};
/** Nút chỉ có biểu tượng: chữ chú thích nằm ở aria-label (đọc cho người dùng trình đọc màn hình) và tooltip khi rê chuột. */
export function IconAction({ label, kind = 'subtle', className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; kind?: ActionKind }) {
  return <button type="button" aria-label={label} title={label} className={actionCls(kind, className)} {...p}>{children}</button>;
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
/** Các cửa sổ đang mở, theo thứ tự mở (cuối = trên cùng). */
const modalStack: symbol[] = [];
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
export function Modal({ open, onClose, title, children, footer, wide, keepMounted, fixedHeight, tabs, onSwipe, compact }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode;
  /** Hàng thẻ chuyển nội dung, nằm dưới tiêu đề và đứng yên khi phần thân cuộn. */
  tabs?: ReactNode; wide?: boolean | 'xl'; keepMounted?: boolean;
  /** Giữ khung cao cố định (không co giãn theo nội dung); phần thân tự cuộn. */
  fixedHeight?: boolean;
  /** Lướt ngang trong cửa sổ trên màn hình cảm ứng: sang trái = 1 (mục kế tiếp), sang phải = -1. Thiếu = không bắt lướt. Trả về `false` khi sang phải mà không còn mục trước → cửa sổ đóng. */
  onSwipe?: (step: 1 | -1) => void | boolean;
  /** Thu gọn: ẩn thanh nắm, tiêu đề/thẻ và chân cửa sổ (đang nhập ghi chú trên điện thoại, nhường chỗ cho bàn phím). */
  compact?: boolean;
}) {
  const { mounted, closing } = usePresence(open, 260);
  const panel = useRef<HTMLDivElement>(null);
  const warm = useIdleReady(!!keepMounted);
  const id = useId();
  // Esc chỉ đóng cửa sổ trên cùng (mở sau cùng); onClose lấy qua ref để đổi hàm không làm cửa sổ đổi thứ tự trong chồng
  const closeRef = useRef(onClose);
  useLayoutEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const me = Symbol();
    modalStack.push(me);
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && modalStack[modalStack.length - 1] === me) closeRef.current(); };
    window.addEventListener('keydown', h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    markModal(1);
    return () => { window.removeEventListener('keydown', h); modalStack.splice(modalStack.indexOf(me), 1); document.body.style.overflow = prev; markModal(-1); };
  }, [open]);
  const hidden = !mounted;
  // Điện thoại: vuốt xuống từ thanh nắm / tiêu đề, hoặc vuốt từ trái sang phải để đóng. Cửa sổ đã dùng lướt ngang
  // (Nhập nhanh) thì vuốt phải chỉ đóng khi không còn mục trước đó để lùi.
  const dismiss = useSwipeDismiss(panel, { enabled: !hidden && !closing, onDismiss: onClose, right: !onSwipe });
  useSheetSwipe(panel, !!onSwipe && !hidden && !closing, (n) => { if (onSwipe?.(n) === false && n === -1) dismiss('x'); });
  if (hidden && !(keepMounted && warm)) return null;
  return (
    <div
      inert={hidden} aria-hidden={hidden || undefined}
      className={`fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6 short:p-2 short:pl-[calc(env(safe-area-inset-left)+8px)] short:pr-[calc(env(safe-area-inset-right)+8px)] ${closing || hidden ? 'pointer-events-none' : ''} ${hidden ? 'invisible' : ''}`}
    >
      <div className={`absolute inset-0 bg-slate-900/30 ${hidden ? 'opacity-0' : closing ? 'fade-out' : 'fade-in'}`} onMouseDown={onClose} aria-hidden="true" />
      <div
        ref={panel} role="dialog" aria-modal="true" aria-labelledby={id}
        className={`sheet-panel relative flex ${fixedHeight ? 'h-[calc(100dvh-12px)] sm:h-[min(720px,calc(100dvh-48px))] short:h-[calc(100dvh-16px)]' : 'max-h-[92dvh]'} w-full flex-col short:max-h-[calc(100dvh-16px)] rounded-t-[28px] sm:rounded-[28px] ${wide === 'xl' ? 'sm:max-w-2xl md:max-w-3xl' : wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} ${hidden ? 'translate-y-full sm:translate-y-0' : closing ? 'sheet-out' : 'sheet-in'}`}
      >
        {/* Thanh nắm: vùng chạm cao 14px (như cũ) nhưng rộng hết chiều ngang; vuốt xuống từ đây (hoặc từ tiêu đề) để đóng */}
        <div data-grab="" className={`relative h-3.5 w-full shrink-0 touch-none sm:hidden ${compact ? '!hidden' : ''}`} aria-hidden="true">
          <span className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-slate-900/15" />
        </div>
        {/* Có hàng thẻ: điện thoại bỏ dòng tiêu đề (vẫn đọc được cho trình đọc màn hình), thẻ nằm cùng hàng nút đóng */}
        <header data-grab="" className={`${compact ? 'hidden' : 'flex'} shrink-0 touch-none flex-wrap items-center justify-between gap-x-2 px-4 sm:px-5 sm:pt-4 ${tabs ? 'gap-y-2 pb-2 pt-2' : 'pb-2 pt-3'}`}>
          <h2 id={id} className={`font-display text-[19px] font-bold tracking-[-0.01em] text-ink ${tabs ? 'max-sm:sr-only sm:flex-1' : 'min-w-0 flex-1'}`}>{title}</h2>
          {tabs && <div className="min-w-0 flex-1 sm:order-last sm:basis-full">{tabs}</div>}
          <button aria-label={t('Đóng')} onClick={onClose} className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-slate-900/[.06] active:scale-90">
            <X size={20} />
          </button>
        </header>
        <div className={`scroll-thin overflow-y-auto overscroll-contain px-4 sm:px-5 ${compact ? 'pb-2 pt-3' : 'pb-3 pt-1 sm:pb-4'} ${fixedHeight ? 'min-h-0 flex-1' : ''}`}>{children}</div>
        {footer && <footer className={`${compact ? 'hidden' : 'flex'} shrink-0 gap-2 border-t border-slate-900/[.06] px-4 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5 sm:pb-4 sm:pt-3`}>{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="mb-3 block sm:mb-4">
      <span className="mb-1 block text-[12.5px] font-semibold text-ink-2 sm:mb-1.5 sm:text-[13px]">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[12.5px] text-faint">{hint}</span>}
    </label>
  );
}
export const inputCls =
  'w-full rounded-xl border border-slate-900/10 bg-white/80 px-3 py-2 text-[16px] sm:px-3.5 sm:py-2.5 text-ink shadow-[inset_0_1px_2px_rgba(15,23,42,.04)] outline-none transition duration-200 placeholder:text-slate-400 hover:border-slate-900/20 focus:border-brand-600/60 focus:bg-white focus:ring-4 focus:ring-brand-500/15';

export function Empty({ children, icon: Icon }: { children: ReactNode; icon?: IconType }) {
  return (
    <div className="glass flex flex-col items-center gap-2 rounded-[22px] px-5 py-7 text-center text-[14px] text-muted sm:px-6 sm:py-10">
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
    <div className={`glass group min-w-0 rounded-[20px] px-3 py-2.5 transition sm:px-4 sm:py-3.5 duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-16px_rgba(15,23,42,.25)] ${c.box} ${className}`}>
      <div className="flex items-start justify-between gap-2">
        {/* Điện thoại: nhãn luôn chiếm 2 dòng để số tiền các thẻ cùng hàng thẳng nhau */}
        <div className={`text-balance text-[12px] font-medium leading-snug sm:text-[12.5px] ${className.includes('col-span-2') ? '' : 'max-sm:min-h-[2.75em]'} ${c.label}`}>{label}</div>
        {Icon && <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-110 ${c.icon}`}><Icon size={15} strokeWidth={2.2} /></span>}
      </div>
      <div className={`amt mt-0.5 truncate font-display text-[21px] font-bold sm:mt-1 leading-tight tracking-[-0.01em] ${c.value}`}>{value}</div>
      {sub && <div className={`mt-0.5 text-pretty text-[11.5px] leading-snug sm:text-[12px] ${c.sub}`}>{sub}</div>}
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
    <div data-period-nav="" className="glass flex w-full items-center gap-0.5 rounded-full p-1 desk:inline-flex desk:w-auto">
      <IconBtn onClick={onPrev} aria-label={t('Kỳ trước')}><ChevronLeft size={19} /></IconBtn>
      <div className="min-w-0 flex-1 px-1 text-center leading-tight">
        <div key={label} className="fade-in font-display text-[15px] font-semibold text-ink">{label}</div>
        {sub && <div key={sub} className="fade-in text-[11px] text-faint">{sub}</div>}
      </div>
      <IconBtn onClick={onNext} aria-label={t('Kỳ sau')}><ChevronRight size={19} /></IconBtn>
      {onToday && (
        <IconAction label={t('Kỳ này')} kind="tint" onClick={onToday} data-period-today="" className="ml-0.5 h-10! w-10!"><CalendarCheck size={19} aria-hidden="true" /></IconAction>
      )}
    </div>
  );
}

/** Danh sách cặp nhãn – giá trị. */
export function KV({ k, v, strong, tone }: { k: ReactNode; v: ReactNode; strong?: boolean; tone?: 'warn' }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 rounded-lg px-2 py-1 sm:py-1.5 ${tone === 'warn' ? 'warn' : ''} ${strong ? 'font-semibold' : ''}`}>
      <dt className={`min-w-0 flex-1 ${tone === 'warn' ? '' : 'text-muted'}`}>{k}</dt>
      <dd className={`max-w-[64%] shrink-0 text-right tabular-nums [overflow-wrap:anywhere] ${strong ? '' : 'font-semibold'} text-ink`}>{v}</dd>
    </div>
  );
}

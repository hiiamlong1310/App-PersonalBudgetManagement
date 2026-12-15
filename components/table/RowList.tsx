'use client';
import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { t } from '@/lib/i18n';

/** Chi tiết khi mở một dòng: các cặp [nhãn, giá trị, chiếm cả dòng?], hoặc nội dung tuỳ ý (ô nhập…). */
export type DetailPair = [ReactNode, ReactNode] | [ReactNode, ReactNode, boolean];
export type Details = DetailPair[] | ReactNode;

/**
 * Danh sách gọn cho điện thoại thay cho bảng nhiều cột: mỗi dòng chỉ hiện tên + số chính,
 * chạm vào thì mở phần chi tiết ngay bên dưới (không phải cuộn ngang).
 */
export function RowList<T>({
  rows, rowKey, title, sub, value, valueSub, accent, details, rowClass, footer, flat, interactiveValue, empty,
}: {
  rows: T[];
  rowKey: (r: T, i: number) => string;
  title: (r: T, i: number) => ReactNode;
  sub?: (r: T, i: number) => ReactNode;
  /** Số chính bên phải. */
  value?: (r: T, i: number) => ReactNode;
  valueSub?: (r: T, i: number) => ReactNode;
  /** Màu vạch bên trái (màu danh mục). */
  accent?: (r: T, i: number) => string | undefined;
  details?: (r: T, i: number) => Details | null | undefined;
  rowClass?: (r: T, i: number) => string | undefined;
  footer?: ReactNode;
  /** Không viền riêng (khi đã nằm trong một Card). */
  flat?: boolean;
  /** `value` là ô nhập/nút: đặt ngoài nút mở chi tiết (cả danh sách hoặc từng dòng). */
  interactiveValue?: boolean | ((r: T, i: number) => boolean);
  empty?: ReactNode;
}) {
  return (
    <ul className={`overflow-hidden ${flat ? 'rounded-2xl bg-white/45 ring-1 ring-slate-900/[.06]' : 'glass rounded-[20px]'}`}>
      {rows.length === 0 && empty && <li className="px-4 py-3 text-[14px] text-faint">{empty}</li>}
      {rows.map((r, i) => (
        <Row
          key={rowKey(r, i)} className={rowClass?.(r, i)} accent={accent?.(r, i)}
          title={title(r, i)} sub={sub?.(r, i)} value={value?.(r, i)} valueSub={valueSub?.(r, i)}
          details={details?.(r, i)} interactiveValue={typeof interactiveValue === 'function' ? interactiveValue(r, i) : interactiveValue}
        />
      ))}
      {footer}
    </ul>
  );
}

function Row({ title, sub, value, valueSub, accent, details, className = '', interactiveValue }: {
  title: ReactNode; sub?: ReactNode; value?: ReactNode; valueSub?: ReactNode; accent?: string;
  details?: Details | null; className?: string; interactiveValue?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const can = details !== undefined && details !== null && !(Array.isArray(details) && details.length === 0);
  const val = value !== undefined && (
    <span className="shrink-0 text-right">
      <span className="amt block font-display text-[15px] font-bold leading-tight text-ink">{value}</span>
      {valueSub !== undefined && <span className="mt-0.5 block text-[11.5px] leading-tight text-faint">{valueSub}</span>}
    </span>
  );
  const head = (
    <>
      {accent && <span className="h-8 w-1.5 shrink-0 self-center rounded-full" style={{ background: accent }} aria-hidden="true" />}
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold leading-snug text-ink">{title}</span>
        {sub !== undefined && sub !== null && sub !== '' && <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{sub}</span>}
      </span>
      {!interactiveValue && val}
      {can && <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-faint transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />}
    </>
  );
  const pad = 'flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-left sm:min-h-[52px] sm:gap-3 sm:px-3.5 sm:py-2.5';
  return (
    <li className={`border-b border-[var(--hairline)] last:border-b-0 ${className}`}>
      <div className="flex items-center">
        {can ? (
          <button
            type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
            className={`${pad} transition-colors hover:bg-white/50 active:bg-white/70`}
            title={open ? t('Thu gọn') : t('Xem chi tiết')}
          >
            {head}
          </button>
        ) : <div className={pad}>{head}</div>}
        {interactiveValue && <span className="shrink-0 pr-3">{val}</span>}
      </div>
      {can && (
        <div id={id} className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} inert={!open}>
          <div className="min-h-0 overflow-hidden">
            <div className="px-3.5 pb-3">
              {Array.isArray(details) ? (
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-2xl bg-white/65 p-3 ring-1 ring-slate-900/[.05]">
                  {(details as DetailPair[]).map(([k, v, wide], j) => (
                    <div key={j} className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
                      <dt className="text-[11.5px] leading-snug text-muted">{k}</dt>
                      <dd className={`mt-0.5 text-[14px] text-ink ${wide ? 'text-pretty break-words font-medium' : 'amt truncate font-semibold'}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
              ) : details}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

/** Dòng tổng cuối danh sách. */
export function TotalRow({ label, value, valueSub, strong = true }: { label: ReactNode; value: ReactNode; valueSub?: ReactNode; strong?: boolean }) {
  return (
    <li className={`flex min-h-[48px] items-center gap-3 border-t border-[var(--hairline)] px-3.5 py-2.5 ${strong ? 'bg-[var(--total-bg)] font-bold' : 'font-semibold'}`}>
      <span className="min-w-0 flex-1 text-[14px] leading-snug text-ink">{label}</span>
      <span className="shrink-0 text-right">
        <span className="amt block font-display text-[15px] leading-tight text-ink">{value}</span>
        {valueSub !== undefined && <span className="mt-0.5 block text-[11.5px] font-medium leading-tight text-faint">{valueSub}</span>}
      </span>
    </li>
  );
}

/** Tiêu đề nhóm giữa các danh sách (Ngân sách, Tổng hợp năm). */
export function GroupHead({ children, bg, color }: { children: ReactNode; bg: string; color: string }) {
  return <h3 className="mb-1.5 mt-4 rounded-xl px-3 py-2 text-[12.5px] font-bold tracking-[0.02em] first:mt-0" style={{ background: bg, color }}>{children}</h3>;
}

/** Điện thoại: ẩn nội dung phụ (biểu đồ dày…) sau một nút; máy tính: hiện luôn. */
export function Reveal({ phone, label, children }: { phone: boolean; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!phone) return <>{children}</>;
  return (
    <div>
      <button
        type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl bg-white/55 px-3.5 py-2.5 text-left text-[14px] font-semibold text-ink ring-1 ring-slate-900/[.06] transition hover:bg-white/75"
      >
        <span className="text-balance">{open ? t('Ẩn {x}', { x: label }) : t('Xem {x}', { x: label })}</span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-faint transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} inert={!open}>
        <div className="min-h-0 overflow-hidden">{open && <div className="pt-3">{children}</div>}</div>
      </div>
    </div>
  );
}

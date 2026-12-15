'use client';
import { Check, CheckCheck } from 'lucide-react';
import { t } from '@/lib/i18n';

/** Nút tròn đánh dấu đã đọc / chưa đọc của một thông báo (chỉ có biểu tượng). */
export function ReadBtn({ read, onToggle, className = '' }: { read: boolean; onToggle: () => void; className?: string }) {
  const label = read ? t('Đánh dấu chưa đọc') : t('Đánh dấu đã đọc');
  return (
    <button
      type="button" onClick={onToggle} aria-label={label} title={label} aria-pressed={read} data-read-btn=""
      className={`flex h-9 w-9 shrink-0 touch-manipulation sm:h-10 sm:w-10 items-center justify-center rounded-full transition duration-200 active:scale-90 ${read ? 'bg-emerald-500/15 text-[var(--money-in)]' : 'bg-white/80 text-ink-2 ring-1 ring-inset ring-slate-900/10 hover:bg-white'} ${className}`}
    >
      {read ? <CheckCheck size={18} strokeWidth={2.4} aria-hidden="true" /> : <Check size={18} strokeWidth={2.2} aria-hidden="true" />}
    </button>
  );
}

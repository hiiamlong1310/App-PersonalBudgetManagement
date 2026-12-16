'use client';
// Trang Hướng dẫn: MỘT nút HƯỚNG DẪN, bấm ra danh sách chương; mỗi chương là một lượt cầm tay chỉ việc.
import { useId, useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { Collapse } from '@/components/ui';
import { t } from '@/lib/i18n';
import { CHAPTER_ORDER, startRun, useDoneChapters } from '@/lib/tour/store';
import { CHAPTERS } from './chapters';

export function TourMenu() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const done = useDoneChapters();
  const left = CHAPTER_ORDER.filter((c) => !done.includes(c));
  return (
    <section data-tour-menu="" className="glass mb-3 min-w-0 overflow-hidden rounded-[22px] p-2.5 sm:mb-4 sm:p-3">
      <button
        type="button" data-tour-main="" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id}
        className="flex min-h-16 w-full touch-manipulation items-center gap-3 rounded-[18px] bg-gradient-to-br from-brand-200 to-brand2-300 px-3.5 py-2.5 text-left text-brand-950 shadow-[0_12px_26px_-14px_var(--glow),inset_0_1px_0_rgba(255,255,255,.65)] ring-1 ring-inset ring-brand-500/25 transition duration-200 active:scale-[.985]"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/60"><BookOpen size={22} strokeWidth={2.2} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-display text-[17px] font-bold uppercase tracking-[.03em]">{t('Hướng dẫn')}</span>
          <span className="block text-[13px] font-medium text-brand-900/80">
            {left.length === 0 ? t('Đã học đủ {n} chương', { n: CHAPTER_ORDER.length }) : t('{n} chương · làm theo từng bước', { n: CHAPTER_ORDER.length })}
          </span>
        </span>
        <ChevronDown size={22} aria-hidden="true" className={`shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <Collapse open={open} id={id}>
        <ul className="mt-2 space-y-1.5" data-tour-list="">
          {CHAPTERS.map((c, i) => {
            const ok = done.includes(c.id);
            const I = c.icon;
            return (
              <li key={c.id}>
                <button
                  type="button" data-tour-chapter={c.id} onClick={() => startRun([c.id], false)}
                  className="flex min-h-14 w-full touch-manipulation items-center gap-2.5 rounded-2xl bg-white/75 px-3 py-2 text-left ring-1 ring-inset ring-slate-900/[.07] transition duration-200 hover:bg-white active:scale-[.985]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600/10 text-brand-700"><I size={18} strokeWidth={2.2} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block font-display text-[14px] font-bold uppercase tracking-[.03em] text-ink"><span className="mr-1.5 text-faint">{i + 1}</span>{t(c.title)}</span>
                    <span className="block truncate text-[12.5px] text-muted">{t(c.blurb)}</span>
                  </span>
                  {ok && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700" title={t('Đã học')}><Check size={14} strokeWidth={3} aria-label={t('Đã học')} /></span>}
                  <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-faint" />
                </button>
              </li>
            );
          })}
        </ul>
        <button
          type="button" data-tour-all="" onClick={() => startRun([...CHAPTER_ORDER], false)}
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-3 text-[13.5px] font-semibold text-brand-800 ring-1 ring-inset ring-brand-600/20 transition hover:bg-white/60 active:scale-[.985]"
        ><RotateCcw size={16} aria-hidden="true" />{t('Học lại từ đầu cả {n} chương', { n: CHAPTER_ORDER.length })}</button>
      </Collapse>
    </section>
  );
}

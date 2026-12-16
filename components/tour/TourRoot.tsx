'use client';
// Gắn trong Shell: lớp hướng dẫn + hộp mời học ở lần đăng nhập đầu tiên trên thiết bị.
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check } from 'lucide-react';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import {
  CHAPTER_ORDER, clearTourPending, doneChapters, getTour, isSnoozed, isTourPending, showIntro, snooze, startRun, useTour,
} from '@/lib/tour/store';
import { chapterOf } from './chapters';
import { Coach } from './Coach';

export function TourRoot() {
  const { run, intro } = useTour();
  const { demo, phase } = useApp();
  // Đăng nhập lần đầu trên thiết bị (hoặc học dở lần trước) → mời học; "Để sau" thì lần mở app tới mới nhắc lại
  useEffect(() => {
    if (demo || phase !== 'ready') return;
    if ((window as unknown as { __noTour?: boolean }).__noTour) return; // chỉ để kiểm thử tự động (như __veilMs)
    if (isTourPending() && !getTour().run && !isSnoozed()) showIntro(true);
  }, [demo, phase]);
  return <>{intro && !run && <Intro />}<Coach /></>;
}

function Intro() {
  const done = doneChapters();
  const resume = done.length > 0;
  const remaining = CHAPTER_ORDER.filter((c) => !done.includes(c));
  return createPortal(
    <div data-tour-intro="" className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="tour-intro-h" className="fade-in w-full max-w-[24rem] rounded-[28px] bg-white p-5 text-ink shadow-[0_30px_70px_-20px_rgba(15,23,42,.6)] ring-1 ring-slate-900/10">
        <div className="mb-3 flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-200 to-brand2-300 text-brand-900"><BookOpen size={24} aria-hidden="true" /></span>
          <h2 id="tour-intro-h" className="font-display text-[19px] font-bold leading-tight">{resume ? t('Bạn còn dở hướng dẫn') : t('Chào mừng đến Sổ tài chính!')}</h2>
        </div>
        <p className="mb-3 text-[14.5px] leading-[1.55] text-ink-2">
          {t('Mình sẽ cầm tay chỉ từng chức năng, mất khoảng 10 phút. Bạn thao tác trên một **sổ tập** (dữ liệu giả, không lưu), nên số liệu thật không bị ảnh hưởng.').split('**').map((s, i) => (i % 2 ? <b key={i} className="font-semibold text-ink">{s}</b> : s))}
        </p>
        <ul className="mb-4 flex flex-wrap gap-1.5" aria-label={t('Các chương')}>
          {CHAPTER_ORDER.map((c) => (
            <li key={c} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ${done.includes(c) ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-900/[.05] text-ink-2'}`}>
              {done.includes(c) && <Check size={12} strokeWidth={3} aria-hidden="true" />}{t(chapterOf(c).title)}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2">
          <button type="button" data-tour-start="" onClick={() => startRun(remaining, true)} className="inline-flex h-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-300 to-brand2-300 px-5 text-[15.5px] font-bold text-brand-950 shadow-[0_10px_22px_-12px_var(--glow)] ring-1 ring-inset ring-white/50 transition active:scale-[.98]">{resume ? t('Học tiếp') : t('Bắt đầu hướng dẫn')}</button>
          <button type="button" data-tour-later="" onClick={snooze} className="inline-flex h-11 items-center justify-center rounded-full px-5 text-[14px] font-semibold text-ink-2 ring-1 ring-inset ring-slate-900/10 transition active:scale-[.98]">{t('Để sau')}</button>
          <button
            type="button" data-tour-skip-all=""
            onClick={() => { if (confirm(t('Bỏ qua hướng dẫn trên thiết bị này? Bạn vẫn xem lại được ở Cài đặt → Hướng dẫn.'))) { clearTourPending(); showIntro(false); } }}
            className="min-h-11 px-3 text-[13px] font-semibold text-faint underline decoration-slate-300 underline-offset-4"
          >{t('Mình đã biết rồi, bỏ qua')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

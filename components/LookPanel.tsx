'use client';
import { Check, Languages, Palette, Tags, X } from 'lucide-react';
import { PopPanel } from '@/components/PopPanel';
import { IconAction } from '@/components/ui';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/i18n';
import { LANG_TAG, setCatLang, setLang, setTheme, useCatLang, useLang, useTheme, type CatLang, type Lang, type Theme } from '@/lib/prefs';

/** Ô xem trước theme: màu cố định của từng theme (không phụ thuộc theme đang bật). */
const THEME_OPTS: { id: Theme; name: string; desc: string; sw: [string, string, string]; bg: string }[] = [
  { id: 'light', name: 'Light', desc: 'Sáng, bạc hà pastel (mặc định)', sw: ['#b3eee0', '#86dfcc', '#b0e6f2'], bg: 'linear-gradient(135deg,#f7fafa,#e6f6f1 55%,#e8f4fa)' },
  { id: 'purple', name: 'Purple', desc: 'Oải hương pastel', sw: ['#e0d5fd', '#cbb8fb', '#f6d2ee'], bg: 'linear-gradient(135deg,#faf7fe,#efe7fd 55%,#fbe9f5)' },
];
const LANG_OPTS: { id: Lang; name: string; flag: string }[] = [
  { id: 'vi', name: 'Tiếng Việt', flag: 'VI' },
  { id: 'en', name: 'English', flag: 'EN' },
  { id: 'ko', name: '한국어', flag: 'KO' },
  { id: 'zh', name: '中文', flag: 'ZH' },
];
/** Ngôn ngữ tên danh mục (ngoài “theo app”): tên gọi bằng chính ngôn ngữ đó. */
const CAT_OPTS = LANG_OPTS.map((o) => ({ id: o.id as CatLang, name: o.name }));
/** Ví dụ xem trước cho phần Tên danh mục. */
const CAT_SAMPLE = 'Sinh hoạt & cá nhân';

/**
 * Cửa sổ nổi “Giao diện & ngôn ngữ”: mở từ nút bảng màu ở thanh trên (mọi tab đều thấy).
 * Chọn là áp dụng ngay (xem trước trực tiếp) và nhớ riêng trên thiết bị này.
 */
export function LookPanel({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const lang = useLang();
  const catLang = useCatLang();
  return (
    <PopPanel label="Giao diện & ngôn ngữ" onClose={onClose} className="desk:w-[25rem]!" data-look-panel="">
      <header data-grab="" className="flex touch-none items-center gap-2 px-4 pb-2 pt-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600/10 text-brand-700"><Palette size={17} strokeWidth={2.2} aria-hidden="true" /></span>
        <h2 className="min-w-0 flex-1 font-display text-[16px] font-bold leading-tight text-ink">{t('Giao diện & ngôn ngữ')}</h2>
        <IconAction label={t('Đóng')} kind="ghost" onClick={onClose} data-look-close=""><X size={20} aria-hidden="true" /></IconAction>
      </header>

      <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4">
        <fieldset>
          <legend className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2"><Palette size={15} aria-hidden="true" />{t('Theme')}</legend>
          <div role="radiogroup" aria-label={t('Theme')} className="grid grid-cols-2 gap-2.5">
            {THEME_OPTS.map((o) => {
              const on = theme === o.id;
              return (
                <button
                  key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setTheme(o.id)}
                  className={`relative min-h-[5.5rem] touch-manipulation overflow-hidden rounded-2xl p-3 text-left transition-[box-shadow,transform] duration-300 active:scale-[.97] ${on ? 'shadow-[0_10px_24px_-14px_var(--glow)] ring-2 ring-brand-500' : 'ring-1 ring-slate-900/10 hover:ring-slate-900/20'}`}
                  style={{ background: o.bg }}
                >
                  <span className="flex gap-1.5" aria-hidden="true">
                    {o.sw.map((c) => <span key={c} className="h-6 w-6 rounded-full ring-2 ring-white" style={{ background: c }} />)}
                  </span>
                  <span className="mt-2 block font-display text-[15px] font-bold text-slate-800">{o.name}</span>
                  <span className="block text-[12px] leading-snug text-slate-600">{t(o.desc)}</span>
                  {on && <span className="pop absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand-700 shadow" aria-hidden="true"><Check size={15} strokeWidth={3} /></span>}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2"><Languages size={15} aria-hidden="true" />{t('Ngôn ngữ')}</legend>
          <div role="radiogroup" aria-label={t('Ngôn ngữ')} data-lang-group="" className="grid grid-cols-2 gap-2.5">
            {LANG_OPTS.map((o) => {
              const on = lang === o.id;
              return (
                <button
                  key={o.id} type="button" role="radio" aria-checked={on} lang={LANG_TAG[o.id]} onClick={() => setLang(o.id)}
                  className={`relative flex min-h-14 touch-manipulation items-center gap-2.5 rounded-2xl bg-white/70 px-2.5 py-2 text-left transition-[box-shadow,transform,background-color] duration-300 active:scale-[.97] ${on ? 'bg-white shadow-[0_10px_24px_-14px_var(--glow)] ring-2 ring-brand-500' : 'ring-1 ring-slate-900/10 hover:bg-white'}`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-[13px] font-bold ${on ? 'bg-gradient-to-br from-brand-200 to-brand2-200 text-brand-900' : 'bg-slate-900/[.05] text-muted'}`}>{o.flag}</span>
                  <span className="min-w-0 font-display text-[14px] font-bold leading-tight text-ink">{o.name}</span>
                  {on && <span className="pop absolute right-1.5 top-1.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-brand-300 text-brand-950 ring-2 ring-white" aria-hidden="true"><Check size={11} strokeWidth={3.2} /></span>}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2"><Tags size={15} aria-hidden="true" />{t('Tên danh mục')}</legend>
          <p className="mb-2 text-[12.5px] leading-snug text-faint">{t('Chọn ngôn ngữ hiển thị tên danh mục; dữ liệu trong sổ không đổi. Sửa tên từng ngôn ngữ ở Cài đặt.')}</p>
          <div role="radiogroup" aria-label={t('Tên danh mục')} data-cat-lang="" className="grid grid-cols-2 gap-2">
            {[{ id: 'auto' as CatLang, name: t('Theo ngôn ngữ app') }, ...CAT_OPTS].map((o) => {
              const on = catLang === o.id;
              return (
                <button
                  key={o.id} type="button" role="radio" aria-checked={on} data-cat-opt={o.id} lang={o.id === 'auto' ? undefined : LANG_TAG[o.id]} onClick={() => setCatLang(o.id)}
                  className={`relative flex min-h-11 touch-manipulation items-center justify-center rounded-xl bg-white/70 px-2 py-1.5 text-center font-display text-[13.5px] font-bold leading-tight text-ink transition-[box-shadow,transform,background-color] duration-300 active:scale-[.97] ${o.id === 'auto' ? 'col-span-2' : ''} ${on ? 'bg-white shadow-[0_10px_24px_-14px_var(--glow)] ring-2 ring-brand-500' : 'ring-1 ring-slate-900/10 hover:bg-white'}`}
                >
                  {o.name}
                  {on && <span className="pop absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-300 text-brand-950 ring-2 ring-white" aria-hidden="true"><Check size={10} strokeWidth={3.2} /></span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 rounded-xl bg-slate-900/[.04] px-3 py-2 text-[13px] text-ink-2">
            <span className="text-faint">{t('Ví dụ')}: </span>{CAT_SAMPLE} → <b data-cat-sample="">{cn(CAT_SAMPLE)}</b>
          </p>
        </fieldset>

        <p className="text-[12.5px] text-faint">{t('Lưu riêng trên thiết bị này. Mở lại app vẫn giữ lựa chọn.')}</p>
      </div>
    </PopPanel>
  );
}

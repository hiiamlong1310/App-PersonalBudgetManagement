'use client';
import { useState } from 'react';
import { RotateCcw, Tags } from 'lucide-react';
import { Btn, Card, inputCls, Seg } from '@/components/ui';
import type { Category } from '@/lib/domain/types';
import { t } from '@/lib/i18n';
import { DEFAULT_BY_ORDER, type NameLang } from '@/lib/i18n-cat';
import { resetCatNames, setCatName, useCatLang, useCatNames, useLang, type Lang } from '@/lib/prefs';
import { useApp } from '@/lib/storage/store';

const LANG_OPTS: { id: Lang; label: string }[] = [
  { id: 'vi', label: 'Tiếng Việt' },
  { id: 'en', label: 'English' },
  { id: 'ko', label: '한국어' },
  { id: 'zh', label: '中文' },
];
/** Nhớ ngôn ngữ đang sửa: đổi tên xong PrefsRoot vẽ lại cả cây nên state cục bộ sẽ mất. */
let lastLang: Lang | null = null;

function NameRow({ c, lang, custom }: { c: Category; lang: Lang; custom: string | undefined }) {
  const { renameCategory } = useApp();
  const def = lang === 'vi' ? c.name : (DEFAULT_BY_ORDER[c.order]?.[lang] ?? c.name);
  const shown = lang === 'vi' ? c.name : (custom || def);
  const [v, setV] = useState(shown);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const next = v.trim();
  const dirty = next !== '' && next !== shown;
  const save = async () => {
    if (!dirty || busy) return;
    if (lang !== 'vi') { setCatName(lang, c.order, next === def ? null : next); return; }
    // Tiếng Việt là tên gốc trong dữ liệu: đổi tên cho mọi giao dịch, ngân sách, ghi chú trong một commit
    if (!confirm(t('Đổi tên "{a}" thành "{b}"?\nTên mới được áp dụng cho mọi giao dịch, ngân sách và ghi chú trong một commit.', { a: c.name, b: next }))) return;
    setBusy(true); setErr('');
    try { await renameCategory(c.order, next); } catch (e) { setErr(e instanceof Error ? e.message : 'Lỗi'); }
    setBusy(false);
  };
  return (
    <li data-catname-row={c.order} className="px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <i className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: c.color }} aria-hidden="true" />
        <input
          className={`${inputCls} min-w-0 flex-1 !py-1.5 !text-[15px]`} value={v} placeholder={def} maxLength={60} data-catname={c.order}
          onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save(); }}
          aria-label={t('Tên danh mục {x}', { x: c.name })}
        />
        {dirty && <Btn small kind="primary" className="fade-in" disabled={busy} onClick={() => void save()} data-catname-save="">{busy ? t('Đang đổi…') : t('Đổi tên')}</Btn>}
        {lang !== 'vi' && custom && !dirty && (
          <button
            type="button" onClick={() => setCatName(lang, c.order, null)} data-catname-reset={c.order}
            aria-label={t('Đặt lại tên mặc định')} title={t('Đặt lại tên mặc định')}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90"
          ><RotateCcw size={17} aria-hidden="true" /></button>
        )}
      </div>
      {err && <p className="mt-1 pl-5 text-xs font-semibold text-red-600">{t(err)}</p>}
    </li>
  );
}

/**
 * Cài đặt → tên danh mục theo từng ngôn ngữ. Tên mặc định cứng trong code (lib/i18n-cat.ts) theo ngôn ngữ của app;
 * người dùng sửa lại cho hợp ý, lưu riêng trên thiết bị. Tiếng Việt là tên gốc trong dữ liệu (đổi tên = đổi cho mọi giao dịch).
 */
export function CategoryNamesCard() {
  const { data } = useApp();
  const appLang = useLang();
  const catLang = useCatLang();
  const names = useCatNames();
  const [lang, setLangState] = useState<Lang>(lastLang ?? (catLang === 'auto' ? appLang : catLang));
  const setLang = (l: Lang) => { lastLang = l; setLangState(l); };
  const mine = lang === 'vi' ? undefined : names[lang as NameLang];
  const has = !!mine && Object.keys(mine).length > 0;
  return (
    <Card
      className="mb-3 sm:mb-4" title={t('Tên danh mục theo ngôn ngữ')} icon={Tags}
      hint={t('Mỗi ngôn ngữ có tên riêng. Tên mặc định có sẵn theo ngôn ngữ; bạn có thể sửa lại cho hợp ý. Lưu riêng trên thiết bị này.')}
      right={lang === 'vi' ? undefined : (
        <button
          type="button" onClick={() => resetCatNames(lang as NameLang)} disabled={!has} data-catname-reset-all=""
          aria-label={t('Đặt lại tất cả')} title={t('Đặt lại tất cả')}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-800 ring-1 ring-slate-900/10 transition hover:bg-slate-50 active:scale-90 disabled:opacity-40"
        ><RotateCcw size={18} aria-hidden="true" /></button>
      )}
    >
      <div data-catnames-card="">
        <Seg label={t('Ngôn ngữ')} value={lang} onChange={setLang} options={LANG_OPTS} />
        {lang === 'vi' && <p className="mt-2 text-[12.5px] text-faint">{t('Tên tiếng Việt là tên gốc trong sổ: đổi tên sẽ áp dụng cho mọi giao dịch, ngân sách và ghi chú.')}</p>}
        <ul className="mt-2.5 divide-y divide-slate-900/[.06] overflow-hidden rounded-2xl bg-white/75 ring-1 ring-slate-900/[.06]">
          {data.categories.map((c) => <NameRow key={`${lang}:${c.order}`} c={c} lang={lang} custom={mine?.[c.order]} />)}
        </ul>
      </div>
    </Card>
  );
}

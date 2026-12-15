'use client';
import { Fragment, useEffect, type ReactNode } from 'react';
import { setCurrentCatLang, setCurrentCatNames, setCurrentLang, t } from '@/lib/i18n';
import { applyTheme, LANG_TAG, useCatLang, useCatNames, useLang, useTheme } from '@/lib/prefs';

/** Áp dụng theme + ngôn ngữ đã lưu. Đổi ngôn ngữ / ngôn ngữ tên danh mục thì vẽ lại toàn bộ giao diện (key = lang|catLang|tên tuỳ chỉnh). */
export function PrefsRoot({ children }: { children: ReactNode }) {
  const lang = useLang();
  const catLang = useCatLang();
  const catNames = useCatNames();
  const theme = useTheme();
  setCurrentLang(lang);
  setCurrentCatLang(catLang);
  setCurrentCatNames(catNames);
  useEffect(() => {
    document.documentElement.lang = LANG_TAG[lang];
    document.title = t('Sổ tài chính');
  }, [lang]);
  useEffect(() => { applyTheme(theme); }, [theme]);
  return <Fragment key={`${lang}|${catLang}|${JSON.stringify(catNames)}`}>{children}</Fragment>;
}

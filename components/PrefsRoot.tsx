'use client';
import { Fragment, useEffect, type ReactNode } from 'react';
import { setCurrentLang, t } from '@/lib/i18n';
import { applyTheme, useLang, useTheme } from '@/lib/prefs';

/** Áp dụng theme + ngôn ngữ đã lưu. Đổi ngôn ngữ thì vẽ lại toàn bộ giao diện (key = lang). */
export function PrefsRoot({ children }: { children: ReactNode }) {
  const lang = useLang();
  const theme = useTheme();
  setCurrentLang(lang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t('Sổ tài chính');
  }, [lang]);
  useEffect(() => { applyTheme(theme); }, [theme]);
  return <Fragment key={lang}>{children}</Fragment>;
}

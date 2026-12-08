import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en } from './en';
import { am } from './am';
import { ppEn, ppAm } from './prepredict';

export type Lang = 'en' | 'am';

const dictionaries: Record<Lang, Record<string, string>> = { en: { ...en, ...ppEn }, am: { ...am, ...ppAm } };

const LS_KEY = 'agrimind.lang';

function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(LS_KEY);
    if (saved === 'am' || saved === 'en') return saved;
  } catch { /* ignore */ }
  if (typeof navigator !== 'undefined' && navigator.language?.startsWith('am')) return 'am';
  return 'en';
}

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  isAm: boolean;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => detectLang());

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(LS_KEY, lang); } catch { /* ignore */ }
  }, [lang]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      let str = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
      if (params) for (const [k, v] of Object.entries(params)) str = str.replace(`{${k}}`, String(v));
      return str;
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t, isAm: lang === 'am' }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}

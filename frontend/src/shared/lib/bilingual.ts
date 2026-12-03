import { useTranslation } from 'react-i18next';

/** Picks the Arabic or English copy to match the current UI language. */
export function useCopy<T>(copy: { en: T; ar: T }): T {
  const { i18n } = useTranslation();
  return (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('ar') ? copy.ar : copy.en;
}

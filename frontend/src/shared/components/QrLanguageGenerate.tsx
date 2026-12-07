import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export type QrLang = 'en' | 'ar';

/**
 * Choose the language the QR code opens in (English or Arabic), then generate it.
 * The choice is sent to the server, which puts it in the link. Hidden when printing.
 */
export function QrLanguageGenerate({
  pending,
  onGenerate,
  label,
}: {
  pending: boolean;
  onGenerate: (lang: QrLang) => void;
  /** Button text. Defaults to the generic "Generate QR code". */
  label?: string;
}) {
  const { t } = useTranslation();
  const [lang, setLang] = useState<QrLang>('en');
  return (
    <div className="flex flex-wrap items-end gap-3 print:hidden">
      <label className="text-sm">
        <span className="block text-xs text-slate-600">{t('qrLanguageLabel')}</span>
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as QrLang)}
          className="mt-1 rounded border px-2 py-1.5 text-sm"
        >
          <option value="en">{t('qrLanguageEnglish')}</option>
          <option value="ar">{t('qrLanguageArabic')}</option>
        </select>
      </label>
      <button
        type="button"
        onClick={() => onGenerate(lang)}
        disabled={pending}
        className="rounded bg-brand-700 px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {label ?? t('generateQr')}
      </button>
    </div>
  );
}

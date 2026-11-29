import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Privacy statement (placeholder text until the client provides the final wording). */
export default function PrivacyStatement() {
  const { t } = useTranslation();
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold text-slate-900">{t('privacyTitle')}</h1>
      <p className="mt-2 text-slate-500">{t('privacyLead')}</p>

      <p role="note" className="mt-6 rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        {t('privacyPlaceholder')}
      </p>

      <div className="mt-6 space-y-4 leading-relaxed text-slate-700">
        <p>{t('privacyBody1')}</p>
        <p>{t('privacyBody2')}</p>
        <p>{t('privacyBody3')}</p>
      </div>

      <label className="mt-8 flex items-start gap-3">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(e) => setAcknowledged(e.target.checked)}
          className="mt-1 h-4 w-4"
        />
        <span>{t('privacyAck')}</span>
      </label>
      {acknowledged && (
        <p role="status" className="mt-3 text-sm text-brand-700">
          {t('privacyAcked')}
        </p>
      )}
    </article>
  );
}

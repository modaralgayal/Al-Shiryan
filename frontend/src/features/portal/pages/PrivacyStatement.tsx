import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../shared/lib/useAuth';
import { needsPrivacyAck } from '../../../shared/lib/landing';

/** Privacy statement. Doctors and pharmacists must accept the undertaking below before using the staff pages. */
export default function PrivacyStatement() {
  const { t } = useTranslation();
  const { user, acknowledgePrivacy } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [acknowledged, setAcknowledged] = useState(false);
  const [copyrightTick, setCopyrightTick] = useState(false);
  const [confidentialityTick, setConfidentialityTick] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Staff who have not yet accepted see the required undertaking instead of the public text.
  if (needsPrivacyAck(user)) {
    const onAccept = async () => {
      setError(null);
      setSaving(true);
      try {
        await acknowledgePrivacy();
        const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
        navigate(from ?? '/', { replace: true });
      } catch {
        setError(t('privacyAcceptFailed'));
      } finally {
        setSaving(false);
      }
    };

    return (
      <article className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold text-slate-900">{t('privacyStaffTitle')}</h1>
        <p className="mt-2 text-slate-500">{t('privacyStaffLead')}</p>

        <div className="mt-8 space-y-6 leading-relaxed text-slate-700">
          <section>
            <h2 className="font-semibold text-slate-900">{t('privacyCopyrightTitle')}</h2>
            <p className="mt-2">{t('privacyCopyrightBody')}</p>
          </section>
          <section>
            <h2 className="font-semibold text-slate-900">{t('privacyConfidentialityTitle')}</h2>
            <p className="mt-2">{t('privacyConfidentialityBody')}</p>
          </section>
        </div>

        <div className="mt-8 space-y-3">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={copyrightTick}
              onChange={(e) => setCopyrightTick(e.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span>{t('privacyTickCopyright')}</span>
          </label>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={confidentialityTick}
              onChange={(e) => setConfidentialityTick(e.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span>{t('privacyTickConfidentiality')}</span>
          </label>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={onAccept}
          disabled={!copyrightTick || !confidentialityTick || saving}
          className="mt-6 rounded bg-brand-700 px-5 py-2 font-semibold text-white disabled:opacity-50"
        >
          {saving ? t('privacyAccepting') : t('privacyAcceptContinue')}
        </button>
      </article>
    );
  }

  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold text-slate-900">{t('privacyTitle')}</h1>
      <p className="mt-2 text-slate-500">{t('privacyLead')}</p>

      <div className="mt-6 space-y-4 leading-relaxed text-slate-700">
        <p>{t('privacyBody1')}</p>
        <p>{t('privacyBody2')}</p>
        <p>{t('privacyBody3')}</p>
        <p>{t('privacyBody4')}</p>
        <p className="font-medium text-slate-900">{t('privacyBody5')}</p>
        <p className="text-sm text-slate-500">{t('privacyCopyright')}</p>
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

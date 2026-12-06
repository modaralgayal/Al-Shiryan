import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../shared/lib/useAuth';
import { api, ApiError } from '../../../shared/lib/api';

const BUTTON =
  'inline-flex items-center rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60';

/**
 * Medbase Portal card. Doctors and pharmacists get a sign-in button. The server signs a short-lived
 * login token for the current user and returns the portal link that carries it. The current tab
 * navigates there, and Medbase logs the user in from the token.
 */
export function MedbaseCard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eligible = user?.role === 'doctor' || user?.role === 'pharmacist';

  async function open() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api.post<{ url: string }>('/api/medbase/sso');
      window.location.assign(url);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      setError(code ?? 'unknown');
    } finally {
      setBusy(false);
    }
  }

  const errorText = (code: string) => {
    if (code === 'medbase_not_configured') return t('medbaseNotConfigured');
    if (code === 'privacy_ack_required') return t('privacy_ack_required');
    return t('medbaseError');
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-semibold text-slate-900">{t('dashMedbaseTitle')}</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-500">{t('portalMedbaseBody')}</p>
        <div className="mt-4 space-y-3">
          {eligible ? (
            <>
              <button type="button" onClick={open} disabled={busy} className={BUTTON}>
                {busy ? t('medbaseOpening') : t('medbaseOpen')}
              </button>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {errorText(error)}
                </p>
              )}
            </>
          ) : (
            <p className="text-sm font-medium text-slate-500">{t('ebmgRestricted')}</p>
          )}
        </div>
      </div>
    </div>
  );
}

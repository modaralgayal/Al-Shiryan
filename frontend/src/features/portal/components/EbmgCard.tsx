import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../shared/lib/useAuth';
import { api, ApiError } from '../../../shared/lib/api';

const BUTTON =
  'inline-flex items-center rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60';

/**
 * Duodecim EBM Guidelines card. Doctors and pharmacists get a single sign-on button. The server
 * exchanges the client credentials for a one-time token and returns the Duodecim SSO URL.
 * We navigate the current tab to it and also show it as a link, in case the navigation is blocked.
 */
export function EbmgCard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ssoUrl, setSsoUrl] = useState<string | null>(null);
  const eligible = user?.role === 'doctor' || user?.role === 'pharmacist';

  async function open() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api.post<{ url: string }>('/api/ebmg/sso');
      setSsoUrl(url);
      window.location.assign(url);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      setError(code ?? 'unknown');
    } finally {
      setBusy(false);
    }
  }

  const errorText = (code: string) => {
    const known = ['ebmg_not_configured', 'privacy_ack_required', 'ebmg_unavailable'];
    return known.includes(code) ? t(code) : t('ebmgError');
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-semibold text-slate-900">{t('portalDuodecimTitle')}</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-500">{t('portalDuodecimBody')}</p>
        <div className="mt-4 space-y-3">
          {eligible ? (
            <>
              <button type="button" onClick={open} disabled={busy} className={BUTTON}>
                {busy ? t('ebmgOpening') : t('ebmgOpen')}
              </button>
              {ssoUrl && (
                <p className="text-sm">
                  <a href={ssoUrl} className="font-semibold text-brand-700 underline">
                    {t('ebmgContinue')}
                  </a>
                </p>
              )}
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

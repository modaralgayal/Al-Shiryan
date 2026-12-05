import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../shared/lib/useAuth';
import { api } from '../../../shared/lib/api';

const BUTTON =
  'inline-flex items-center rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60';

/**
 * Duodecim EBM Guidelines card. Doctors and pharmacists get a single sign-on button; the server
 * performs the token exchange and returns the Duodecim URL, so no credentials reach the browser.
 */
export function EbmgCard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const eligible = user?.role === 'doctor' || user?.role === 'pharmacist';

  async function open() {
    setBusy(true);
    setError(false);
    // Open the tab inside the click handler so browsers don't block it; navigate once the URL arrives.
    const win = window.open('', '_blank');
    if (win) win.opener = null;
    try {
      const { url } = await api.post<{ url: string }>('/api/ebmg/sso');
      if (win) win.location.href = url;
      else window.location.assign(url);
    } catch {
      win?.close();
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-semibold text-slate-900">{t('portalDuodecimTitle')}</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-500">{t('portalDuodecimBody')}</p>
        <div className="mt-4">
          {eligible ? (
            <>
              <button type="button" onClick={open} disabled={busy} className={BUTTON}>
                {busy ? t('ebmgOpening') : t('ebmgOpen')}
              </button>
              {error && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {t('ebmgError')}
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

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Prescription } from '@aorta-iq/shared';
import { API_BASE } from '../../../shared/lib/config';
import { PrescriptionPrint } from '../../../shared/components/PrescriptionPrint';

/** When printing or saving to PDF, only the prescription is printed (not the site chrome). */
const PRINT_CSS = `
@media print {
  body * { visibility: hidden; }
  .prescription-print, .prescription-print * { visibility: visible; }
  .prescription-print { position: absolute; inset: 0; }
}`;

/**
 * Public page opened by the QR code on a printed prescription. Read-only, no login. The token
 * expires; an unknown or expired link shows one message for both cases.
 */
export default function SharedPrescriptionPage() {
  const { token = '' } = useParams();
  const { t, i18n } = useTranslation();
  // The QR code carries ?lang=en or ?lang=ar (chosen by the doctor). Show the page in that language.
  const [searchParams] = useSearchParams();
  const qrLanguage = searchParams.get('lang');
  useEffect(() => {
    if (qrLanguage === 'en' || qrLanguage === 'ar') void i18n.changeLanguage(qrLanguage);
  }, [qrLanguage, i18n]);
  const q = useQuery({
    queryKey: ['rx-public', token],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/rx/${encodeURIComponent(token)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('unavailable');
      return (await res.json()) as { prescription: Prescription };
    },
    retry: false,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <style>{PRINT_CSS}</style>
      {q.isPending && <p className="text-sm text-slate-500">{t('loading')}</p>}
      {q.isError && (
        <p role="alert" className="rounded bg-slate-100 p-4 text-sm">
          {t('rxShareUnavailable')}
        </p>
      )}
      {q.data && (
        <>
          <div className="flex justify-end print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded border px-4 py-2 text-sm font-medium hover:bg-slate-50"
            >
              {t('rxShareSavePdf')}
            </button>
          </div>
          <PrescriptionPrint prescription={q.data.prescription} />
        </>
      )}
    </div>
  );
}

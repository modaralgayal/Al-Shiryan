import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { API_BASE } from '../../../shared/lib/config';

type Summary = {
  name: string;
  patientId: string;
  dateOfBirth: string;
  gender: string;
  age: number | null;
  allergies: { type: string; substance: string; reaction?: string; severity?: string }[];
  currentMedications: { name: string; dose?: string; frequency?: string }[];
  recentPrescriptions: { prescriptionCode: string | null; issuedAt: string; status: string; items: { drugName: string | null }[] }[];
};

type Rx = {
  prescriptionCode: string | null;
  issuedAt: string;
  status: string;
  doctorFullName: string;
  hospitalName: string;
  patientCode: string | null;
  drugAllergies: string | null;
  notes: string | null;
  items: { drugName: string; molecule: string | null; instructions: string | null; amount: number }[];
};

type Body = { kind: 'patient'; summary: Summary } | { kind: 'prescription'; prescription: Rx };
type Result = ({ ok: true } & Body) | { ok: false; code: 'expired' | 'locked' | 'invalid' };

async function fetchSummary(token: string): Promise<Result> {
  const res = await fetch(`${API_BASE}/api/qr/${encodeURIComponent(token)}/summary`, { cache: 'no-store' });
  if (res.ok) return { ok: true, ...((await res.json()) as Body) };
  return { ok: false, code: res.status === 410 ? 'expired' : res.status === 423 ? 'locked' : 'invalid' };
}

/** Shows only the printable area when the browser prints or saves to PDF. */
const PRINT_CSS = `
@media print {
  body * { visibility: hidden; }
  #qr-print-area, #qr-print-area * { visibility: visible; }
  #qr-print-area { position: absolute; inset: 0; border: 0; }
}`;

function Row({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd dir={ltr ? 'ltr' : undefined} className="font-medium">{value}</dd>
    </div>
  );
}

function PatientArticle({ summary }: { summary: Summary }) {
  const { t } = useTranslation();
  return (
    <article id="qr-print-area" className="space-y-4 rounded-lg border bg-white p-4 text-sm">
      <p className="text-xs text-slate-500">{t('qrSummaryNote')}</p>
      <h2 className="text-lg font-semibold">{summary.name}</h2>
      <p>
        <span dir="ltr">{summary.patientId}</span> · {summary.age ?? '—'} {t('yearsShort')} · <span dir="ltr">{summary.dateOfBirth}</span>
      </p>
      <section>
        <h3 className="font-semibold">{t('allergies')}</h3>
        {summary.allergies.length === 0 ? <p>{t('noEntries')}</p> : (
          <ul className="list-disc ps-5">
            {summary.allergies.map((a, i) => (
              <li key={i}>{a.substance}{a.reaction ? ` — ${a.reaction}` : ''}</li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="font-semibold">{t('currentMedications')}</h3>
        {summary.currentMedications.length === 0 ? <p>{t('noEntries')}</p> : (
          <ul className="list-disc ps-5">
            {summary.currentMedications.map((m, i) => (
              <li key={i}>{[m.name, m.dose, m.frequency].filter(Boolean).join(' · ')}</li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="font-semibold">{t('electronicPrescriptions')}</h3>
        {summary.recentPrescriptions.length === 0 ? <p>{t('noEntries')}</p> : (
          <ul className="space-y-2">
            {summary.recentPrescriptions.map((r, i) => (
              <li key={i}>
                <span dir="ltr">{r.prescriptionCode ?? '—'}</span> · {new Date(r.issuedAt).toLocaleDateString()} · {t(`rxStatus_${r.status}`)}
                <div className="text-slate-600">{r.items.map((x) => x.drugName ?? '—').join(', ')}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}

function PrescriptionArticle({ rx }: { rx: Rx }) {
  const { t } = useTranslation();
  return (
    <article id="qr-print-area" className="space-y-4 rounded-lg border bg-white p-4 text-sm">
      <p className="text-xs text-slate-500">{t('qrRxNote')}</p>
      <div>
        <h2 className="text-lg font-semibold" dir="ltr">{rx.prescriptionCode ?? '—'}</h2>
        <p className="text-slate-600">{new Date(rx.issuedAt).toLocaleDateString()} · {t(`rxStatus_${rx.status}`)}</p>
      </div>
      <dl className="grid gap-3">
        {rx.hospitalName && <Row label={t('hospitalName')} value={rx.hospitalName} />}
        {rx.doctorFullName && <Row label={t('rxForm.doctorName')} value={rx.doctorFullName} />}
        {rx.patientCode && <Row label={t('patientIdNumber')} value={rx.patientCode} ltr />}
        {rx.drugAllergies && <Row label={t('drugAllergies')} value={rx.drugAllergies} />}
        {rx.notes && <Row label={t('notes')} value={rx.notes} />}
      </dl>
      <section>
        <h3 className="font-semibold">{t('drug')}</h3>
        <ul className="divide-y">
          {rx.items.map((it, i) => (
            <li key={i} className="py-2">
              <p className="font-medium">
                {it.drugName}
                {it.molecule && <span className="font-normal text-slate-500"> · {it.molecule}</span>}
              </p>
              <p className="text-slate-600">{t('amount')} {it.amount}</p>
              {it.instructions && <p className="whitespace-pre-line text-slate-700">{it.instructions}</p>}
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

/**
 * Public page opened after scanning a QR code. The QR token is the only credential. It shows either
 * the patient summary or one prescription, loads straight away, and opens the print dialog so it can
 * be saved as PDF.
 */
export default function QrVerifyPage() {
  const { token = '' } = useParams();
  const { t, i18n } = useTranslation();
  // The QR code carries ?lang=en or ?lang=ar (chosen by the doctor). Show the page in that language.
  const [searchParams] = useSearchParams();
  const qrLanguage = searchParams.get('lang');
  useEffect(() => {
    if (qrLanguage === 'en' || qrLanguage === 'ar') void i18n.changeLanguage(qrLanguage);
  }, [qrLanguage, i18n]);

  const query = useQuery({
    queryKey: ['qr-summary', token],
    queryFn: () => fetchSummary(token),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  const result = query.data;
  const open = result?.ok ? result : null;
  const blocked = result && !result.ok ? result.code : query.isError ? 'invalid' : null;

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, [open]);

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 py-8">
      <style>{PRINT_CSS}</style>
      <h1 className="text-2xl font-semibold print:hidden">
        {t(open?.kind === 'prescription' ? 'qrRxTitle' : 'qrVerifyTitle')}
      </h1>

      {query.isLoading && <p className="text-sm text-slate-500 print:hidden">{t('loading')}</p>}
      {blocked && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm print:hidden">
          {t(`qrState_${blocked}`)}
        </p>
      )}

      {open && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <p className="text-sm text-slate-600">{t('qrPrintHint')}</p>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded bg-brand-700 px-3 py-2 text-sm text-white"
            >
              {t('qrSavePdf')}
            </button>
          </div>
          {open.kind === 'patient'
            ? <PatientArticle summary={open.summary} />
            : <PrescriptionArticle rx={open.prescription} />}
        </>
      )}
    </div>
  );
}

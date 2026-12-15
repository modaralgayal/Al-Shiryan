import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { Prescription } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';
import { Detail } from '../../../shared/components/Detail';
import { useAuth } from '../../../shared/lib/useAuth';
import { QrLanguageGenerate, type QrLang } from '../../../shared/components/QrLanguageGenerate';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-700',
  partial: 'bg-amber-100 text-amber-700',
  completed: 'bg-brand-100 text-brand-700',
  cancelled: 'bg-red-100 text-red-700',
};

/** Prescriber shows the patient a QR code for this one prescription (15 minutes). */
function PrescriptionQr({ id }: { id: string }) {
  const { t } = useTranslation();
  const gen = useMutation({
    mutationFn: (lang: QrLang) => api.post<{ qrDataUrl: string; expiresAt: string }>(`/api/qr/prescriptions/${id}`, { lang }),
  });
  return (
    <div className="mt-4 space-y-2" onClick={(e) => e.stopPropagation()}>
      <QrLanguageGenerate pending={gen.isPending} onGenerate={(lang) => gen.mutate(lang)} />
      {gen.isError && <p className="text-sm text-red-600">{(gen.error as Error).message}</p>}
      {gen.data && (
        <div className="flex flex-wrap items-start gap-4">
          <img src={gen.data.qrDataUrl} alt={t('qrRxAlt')} className="h-40 w-40 rounded border bg-white p-2" />
          <div className="text-sm">
            <p>{t('qrRxHelp')}</p>
            <p className="mt-1">
              {t('qrExpires')}: {new Date(gen.data.expiresAt).toLocaleTimeString()}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PrescriptionList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState<string | null>(null);

  // Every prescription carries its own patient snapshot and drug names, so no lookups are needed.
  const rxs = useQuery({
    queryKey: ['prescriptions'],
    queryFn: () => api.get<{ prescriptions: Prescription[] }>('/api/prescriptions'),
  });

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold">{t('prescriptions')}</h2>
      <div className="space-y-3">
        {(rxs.data?.prescriptions ?? []).map((rx) => {
          const isOpen = open === rx.id;
          return (
            <div
              key={rx.id}
              role="button"
              tabIndex={0}
              onClick={() => setOpen(isOpen ? null : rx.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setOpen(isOpen ? null : rx.id);
                }
              }}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{rx.prescriptionCode ?? rx.id}</p>
                  <p className="text-sm text-slate-500">
                    {rx.patientName ?? t('unknownPatient')} · {rx.doctorFullName ?? '—'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      STATUS_STYLES[rx.status] ?? 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {rx.status}
                  </span>
                  <span className="text-sm text-slate-400">{new Date(rx.issuedAt).toLocaleDateString()}</span>
                  <span className="text-slate-400">{isOpen ? '▲' : '▼'}</span>
                </div>
              </div>

              {isOpen && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    {rx.patientCode && <Detail label={t('rxForm.patientIdNumber')} value={rx.patientCode} />}
                    {rx.hospitalName && <Detail label={t('hospitalName')} value={rx.hospitalName} />}
                    {rx.doctorContactNumber && <Detail label={t('doctorContact')} value={rx.doctorContactNumber} />}
                    {rx.drugAllergies && <Detail label={t('drugAllergies')} value={rx.drugAllergies} />}
                    {rx.notes && <Detail label={t('notes')} value={rx.notes} />}
                    <Detail
                      label={t('signature')}
                      value={rx.electronicSignature ? `✓ ${t('signed')}` : t('notSigned')}
                    />
                  </dl>

                  <h4 className="mb-2 mt-4 text-sm font-semibold">{t('drug')}</h4>
                  <ul className="divide-y divide-slate-100 rounded border border-slate-100">
                    {rx.items.map((it) => (
                      <li key={it.id} className="px-3 py-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span>
                            <span className="font-medium">{it.drugDisplayName ?? it.drugName ?? ''}</span>
                            {it.drugMolecule && <span className="text-slate-500"> · {it.drugMolecule}</span>}
                            {' · '}
                            {t('rxQtyPrescribed')} <bdi dir="ltr">{it.amount}</bdi> · {t('rxQtyDispensed')}{' '}
                            <bdi dir="ltr">{it.quantityDispensed}</bdi> · {t('rxQtyRemaining')} <bdi dir="ltr">{it.quantityRemaining}</bdi>
                          </span>
                          <span className="text-slate-500">{it.status}</span>
                        </div>
                        {it.instructions && <p className="mt-1 whitespace-pre-line text-slate-600">{it.instructions}</p>}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const patient = rx.patientId ? `patient=${rx.patientId}&` : '';
                        navigate(`/prescriptions/new?${patient}copy=${rx.id}`);
                      }}
                      className="rounded border px-3 py-1 text-sm"
                    >
                      {t('renew')}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/prescriptions/new?revise=${rx.id}`);
                      }}
                      className="rounded border px-3 py-1 text-sm"
                    >
                      {t('updateRx')}
                    </button>
                  </div>
                  {user?.id === rx.doctorId && <PrescriptionQr id={rx.id} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {rxs.isError && <p className="text-sm text-red-600">{(rxs.error as Error).message}</p>}
    </div>
  );
}

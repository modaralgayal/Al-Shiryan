import { useState, useEffect, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Prescription } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';
import { PrescriptionPrint } from '../../../shared/components/PrescriptionPrint';

/** Read-only label/value pair. The pharmacist sees the full prescription but edits nothing here. */
function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="text-sm text-slate-700">{value || '—'}</dd>
    </div>
  );
}

type Signature = { pharmacistName: string; pharmacistLicenseId: string; pharmacyName: string };
const EMPTY_SIG: Signature = { pharmacistName: '', pharmacistLicenseId: '', pharmacyName: '' };

const sigInputClass = 'w-full rounded border px-2 py-1 text-sm';

export default function PharmacistFulfillment() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  // Quantity to give now, per line (text while typing). Empty means the whole remainder.
  const [qtyInput, setQtyInput] = useState<Record<string, string>>({});
  // Prescription whose printable copy is open (shows the dispensing signature).
  const [printId, setPrintId] = useState<string | null>(null);
  // Language of the printed copy. Defaults to the UI language until the pharmacist picks one.
  const [printLang, setPrintLang] = useState<'en' | 'ar' | null>(null);
  const uiLang = (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('ar') ? 'ar' : 'en';
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');

  // Debounce the search box so we don't refetch on every keystroke.
  useEffect(() => {
    const id = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  // Search is by Prescription ID or Patient ID Number only (the server enforces this too).
  const list = useQuery({
    queryKey: ['fulfill', debounced],
    enabled: debounced.length > 0,
    queryFn: () =>
      api.get<{ prescriptions: Prescription[] }>(
        `/api/pharmacist/prescriptions${debounced ? `?q=${encodeURIComponent(debounced)}` : ''}`,
      ),
  });

  // Dispensing signature, entered per prescription. Required before any item can be dispensed.
  const [signature, setSignature] = useState<Record<string, Signature>>({});
  const setSig = (rxId: string, field: keyof Signature, value: string) =>
    setSignature((s) => ({ ...s, [rxId]: { ...EMPTY_SIG, ...s[rxId], [field]: value } }));

  // The server enforces the same minimum lengths (dispenseInputSchema).
  const sigValid = (sig: Signature | undefined) =>
    !!sig &&
    sig.pharmacistName.trim().length >= 2 &&
    sig.pharmacistLicenseId.trim().length >= 3 &&
    sig.pharmacyName.trim().length >= 2;

  const dispense = useMutation({
    mutationFn: (vars: { id: string; items: { itemId: string; quantity: number }[]; signature: Signature }) =>
      api.post(`/api/pharmacist/prescriptions/${vars.id}/dispense`, {
        items: vars.items,
        pharmacistName: vars.signature.pharmacistName.trim(),
        pharmacistLicenseId: vars.signature.pharmacistLicenseId.trim(),
        pharmacyName: vars.signature.pharmacyName.trim(),
      }),
    onSuccess: () => {
      setSelected({});
      setQtyInput({});
      qc.invalidateQueries({ queryKey: ['fulfill'] });
    },
  });

  const rxs = list.data?.prescriptions ?? [];

  return (
    <div>
      <h2 className="mb-4 text-xl font-semibold">{t('fulfill')}</h2>
      <div className="mb-4 rounded bg-slate-100 p-3 text-sm">
        {t('signedInAs')}: <span className="font-semibold">{user?.fullName}</span>
        {user?.pharmacistId && (
          <>
            {' · '}
            {t('pharmacistId')}: <span className="font-semibold">{user.pharmacistId}</span>
          </>
        )}
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('searchRxOrPatientId')}
        className="mb-4 w-full rounded border p-2"
      />

      {rxs.length === 0 && (
        <p className="text-slate-500">{debounced ? t('noResults') : t('portalSubtitle')}</p>
      )}
      <div className="space-y-4">
        {rxs.map((rx) => {
          const pending = rx.items.filter((it) => it.status === 'pending' && it.quantityRemaining > 0);
          const chosen = pending.filter((it) => selected[it.id]);
          // The quantity to give for a line: what the pharmacist typed, or the whole remainder.
          const quantityFor = (it: Prescription['items'][number]) =>
            qtyInput[it.id] === undefined || qtyInput[it.id] === '' ? it.quantityRemaining : Number(qtyInput[it.id]);
          const quantityValid = (it: Prescription['items'][number]) => {
            const q = quantityFor(it);
            return Number.isInteger(q) && q >= 1 && q <= it.quantityRemaining;
          };
          const allChosenValid = chosen.every(quantityValid);
          return (
            <div key={rx.id} className="space-y-4 rounded border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{rx.patientName ?? t('unknownPatient')}</span>
                <span className="text-sm text-slate-500">
                  {t('prescriptionCode')}: {rx.prescriptionCode ?? rx.id} · {t('status')}: {t(`rxStatus_${rx.status}`)}
                </span>
              </div>

              <dl className="grid gap-3 sm:grid-cols-3">
                <Info label={t('rxForm.patientIdNumber')} value={rx.patientCode} />
                <Info label={t('dateOfBirth')} value={rx.patientDateOfBirth} />
                <Info label={t('phone')} value={rx.patientContactNumber} />
                <Info label={t('age')} value={rx.patientAge} />
                <Info label={t('gender')} value={rx.patientGender ? t(`gender_${rx.patientGender}`) : null} />
                <Info label={t('rxForm.weight')} value={rx.patientWeightKg} />
              </dl>

              <dl className="grid gap-3 sm:grid-cols-3">
                <Info label={t('rxForm.doctorName')} value={rx.doctorFullName} />
                <Info label={t('rxForm.doctorId')} value={rx.doctorLicenseId} />
                <Info label={t('hospitalName')} value={rx.hospitalName} />
                <Info label={t('doctorContact')} value={rx.doctorContactNumber} />
                <Info label={t('rxForm.rxDate')} value={rx.prescriptionDate ?? rx.issuedAt.slice(0, 10)} />
                <Info label={t('drugAllergies')} value={rx.drugAllergies} />
                <Info label={t('notes')} value={rx.notes} />
              </dl>

              <ul className="space-y-2 text-sm">
                {rx.items.map((it) => {
                  const open = it.status === 'pending' && it.quantityRemaining > 0;
                  return (
                    <li key={it.id} className="flex flex-wrap items-start gap-2 rounded bg-slate-50 p-2">
                      {open ? (
                        <input
                          type="checkbox"
                          className="mt-1"
                          aria-label={it.drugName ?? it.drugId}
                          checked={!!selected[it.id]}
                          onChange={(e) => setSelected((s) => ({ ...s, [it.id]: e.target.checked }))}
                        />
                      ) : (
                        <span className="mt-1 text-xs text-slate-500">✓</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="font-medium">{it.drugName ?? it.drugId}</span>
                        {it.drugMolecule && <span className="text-slate-500"> · {it.drugMolecule}</span>}
                        <span className="text-slate-500">
                          {' '}· {t('rxQtyPrescribed')} <bdi dir="ltr">{it.amount}</bdi> · {t('rxQtyDispensed')}{' '}
                          <bdi dir="ltr">{it.quantityDispensed}</bdi> · {t('rxQtyRemaining')} <bdi dir="ltr">{it.quantityRemaining}</bdi>
                        </span>
                        <span className="ms-2 text-xs text-slate-500">
                          {t(it.status === 'given' ? 'rxItemGiven' : it.quantityDispensed > 0 ? 'rxItemPartly' : 'rxItemPending')}
                        </span>
                        {it.instructions && <p className="whitespace-pre-line text-slate-600">{it.instructions}</p>}
                        {it.dispenses && it.dispenses.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                            {it.dispenses.map((d, di) => (
                              <li key={di}>
                                {[
                                  `${t('dispensedQty')}: ${d.quantity}`,
                                  d.pharmacistName && `${t('dispensedBy')}: ${d.pharmacistName}`,
                                  d.pharmacyName && `${t('pharmacyName')}: ${d.pharmacyName}`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </li>
                            ))}
                          </ul>
                        )}
                        {open && selected[it.id] && (
                          <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-700">
                            <span>
                              {t('dispenseQtyLabel')} ({t('dispenseQtyMax', { max: it.quantityRemaining })})
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={it.quantityRemaining}
                              step={1}
                              dir="ltr"
                              value={qtyInput[it.id] ?? String(it.quantityRemaining)}
                              onChange={(e) => setQtyInput((q) => ({ ...q, [it.id]: e.target.value }))}
                              aria-invalid={!quantityValid(it)}
                              className="w-24 rounded border px-2 py-1 text-sm"
                            />
                            {!quantityValid(it) && (
                              <span className="w-full text-red-600">
                                {t('dispenseQtyInvalid', { max: it.quantityRemaining })}
                              </span>
                            )}
                          </label>
                        )}
                        {it.status === 'given' && it.dispensedByName && (
                          <p className="mt-1 text-xs text-slate-600">
                            {t('dispensedBy')}: {it.dispensedByName}
                            {it.dispensedByPharmacistId ? ` · ${t('pharmacistId')}: ${it.dispensedByPharmacistId}` : ''}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <fieldset className="grid gap-3 rounded border border-dashed p-3 sm:grid-cols-3">
                <legend className="px-1 text-xs text-slate-500">{t('dispenseSignatureTitle')}</legend>
                <label className="block text-sm">
                  <span className="mb-1 block text-slate-600">{t('pharmacistFullName')} *</span>
                  <input
                    className={sigInputClass}
                    value={signature[rx.id]?.pharmacistName ?? ''}
                    onChange={(e) => setSig(rx.id, 'pharmacistName', e.target.value)}
                    autoComplete="off"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-slate-600">{t('pharmacistIdEntry')} *</span>
                  <input
                    dir="ltr"
                    className={sigInputClass}
                    value={signature[rx.id]?.pharmacistLicenseId ?? ''}
                    onChange={(e) => setSig(rx.id, 'pharmacistLicenseId', e.target.value)}
                    autoComplete="off"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-slate-600">{t('pharmacyName')} *</span>
                  <input
                    className={sigInputClass}
                    value={signature[rx.id]?.pharmacyName ?? ''}
                    onChange={(e) => setSig(rx.id, 'pharmacyName', e.target.value)}
                    autoComplete="off"
                  />
                </label>
                {!sigValid(signature[rx.id]) && chosen.length > 0 && (
                  <p className="text-xs text-amber-700 sm:col-span-3">{t('dispenseSignatureRequired')}</p>
                )}
              </fieldset>
              <button
                disabled={chosen.length === 0 || !allChosenValid || !sigValid(signature[rx.id]) || dispense.isPending}
                onClick={() =>
                  dispense.mutate({
                    id: rx.id,
                    items: chosen.map((c) => ({ itemId: c.id, quantity: quantityFor(c) })),
                    signature: signature[rx.id] ?? EMPTY_SIG,
                  })
                }
                className="rounded bg-brand-700 px-3 py-1 text-sm text-white disabled:opacity-50"
              >
                {t('dispenseSelected')} ({chosen.length})
              </button>
              <button
                type="button"
                onClick={() => setPrintId(printId === rx.id ? null : rx.id)}
                className="ms-2 rounded border px-3 py-1 text-sm"
              >
                {t('print')}
              </button>
              {printId === rx.id && (
                <div className="mt-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => window.print()} className="rounded border px-3 py-1 text-sm">
                      {t('print')}
                    </button>
                    <div className="inline-flex overflow-hidden rounded border text-sm" role="group" aria-label="Print language">
                      {(['en', 'ar'] as const).map((l) => {
                        const active = (printLang ?? uiLang) === l;
                        return (
                          <button
                            key={l}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setPrintLang(l)}
                            className={`px-3 py-1 ${active ? 'bg-brand-700 text-white' : 'bg-white text-slate-700'}`}
                          >
                            {l === 'en' ? 'English' : 'العربية'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <PrescriptionPrint prescription={rx} lang={printLang ?? uiLang} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {dispense.isError && <p className="mt-3 text-sm text-red-600">{(dispense.error as Error).message}</p>}
    </div>
  );
}

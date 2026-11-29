import { useState, useEffect, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { prescriptionCreateSchema, type Drug, type Prescription } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';
import { DrugAutocomplete } from '../../../shared/components/DrugAutocomplete';
import { PatientAutocomplete } from '../../../shared/components/PatientAutocomplete';
import { PrescriptionPrint } from '../../../shared/components/PrescriptionPrint';
import { usePersistedState, clearDrafts } from '../../../shared/lib/usePersistedState';

interface Item {
  drug: Drug | null;
  dose: string;
  amount: number;
}

interface PatientDetail {
  id: string;
  patientId: string;
  name: string;
  age: number;
  gender: string;
  idNumber: string | null;
  weightKg: string | number | null;
}

type Gender = 'male' | 'female';
const GENDERS: Gender[] = ['male', 'female'];

const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

const inputCls =
  'mt-1 block w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-[#2b6ff0] focus:outline-none';

function Field({
  label,
  error,
  errorText,
  className = '',
  children,
}: {
  label: string;
  error?: boolean;
  errorText: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label className="block text-sm font-medium text-slate-700">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{errorText}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h3 className="border-b pb-3 text-base font-semibold text-[#1e3a8a]">{title}</h3>
      <div className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

export default function PrescriptionWriter() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const patientParam = params.get('patient');
  const copyParam = params.get('copy');
  const reviseParam = params.get('revise');
  const isRevise = !!reviseParam;
  const sourceRxId = copyParam ?? reviseParam;

  // Draft persistence: the form is saved to sessionStorage under a key that identifies this
  // prescription (new / renew / update + patient), so leaving the page and coming back keeps it.
  const draftKey = `rx|${patientParam ?? ''}|${copyParam ?? ''}|${reviseParam ?? ''}`;
  const [patientId, setPatientId] = usePersistedState(`${draftKey}/patientId`, patientParam ?? '');
  const [rxDate, setRxDate] = usePersistedState(`${draftKey}/rxDate`, '');
  const [hospitalName, setHospitalName] = usePersistedState(`${draftKey}/hospitalName`, '');
  const [doctorContactNumber, setDoctorContactNumber] = usePersistedState(`${draftKey}/doctorContact`, '');
  const [drugAllergies, setDrugAllergies] = usePersistedState(`${draftKey}/allergies`, '');
  const [medicationInstructions, setMedicationInstructions] = usePersistedState(`${draftKey}/instructions`, '');
  const [electronicSignature, setElectronicSignature] = usePersistedState(`${draftKey}/signature`, '');
  const [items, setItems] = usePersistedState<Item[]>(`${draftKey}/items`, [{ drug: null, dose: '', amount: 1 }]);
  // Set once the renew/update source has been copied into the draft, so a returning visit
  // doesn't overwrite what the doctor already changed.
  const [prefilled, setPrefilled] = usePersistedState(`${draftKey}/prefilled`, false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Prescription | null>(null);

  const drugs = useQuery({
    queryKey: ['drugs', ''],
    queryFn: () => api.get<{ drugs: Drug[] }>('/api/drugs?q='),
  });
  const drugById = (id: string) => drugs.data?.drugs.find((d) => d.id === id);

  // Full record of the selected patient (locked from the patient workspace, or picked here).
  const patient = useQuery({
    queryKey: ['patient', patientId],
    enabled: !!patientId,
    queryFn: () => api.get<{ patient: PatientDetail }>(`/api/patients/${patientId}`),
  });
  const p = patient.data?.patient;

  // Gender lives on the patient record, so changing it here saves to that record.
  const setGender = useMutation({
    mutationFn: (gender: Gender) => api.patch(`/api/patients/${patientId}`, { gender }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      qc.invalidateQueries({ queryKey: ['patients'] });
    },
  });

  // Source prescription for Renew (copy) / Update (revise) — prefill fields + items.
  const source = useQuery({
    queryKey: ['prescription', sourceRxId],
    enabled: !!sourceRxId,
    queryFn: () => api.get<{ prescription: Prescription }>(`/api/prescriptions/${sourceRxId}`),
  });

  useEffect(() => {
    if (patientParam) setPatientId(patientParam);
  }, [patientParam]);

  useEffect(() => {
    if (!prefilled && source.data && drugs.data) {
      setPrefilled(true);
      const rx = source.data.prescription;
      // doctorFullName + doctorLicenseId are intentionally NOT copied from the
      // source — they are re-bound to the current (logged-in) doctor on submit.
      setHospitalName(rx.hospitalName ?? '');
      setDoctorContactNumber(rx.doctorContactNumber ?? '');
      setDrugAllergies(rx.drugAllergies ?? '');
      setMedicationInstructions(rx.medicationInstructions ?? '');
      setElectronicSignature(rx.electronicSignature ?? '');
      setItems(
        rx.items.length
          ? rx.items.map((it) => ({
              // Fall back to the name the server returned when the drug isn't in the
              // (limited) search list, so renew/revise never silently drops a line.
              drug:
                drugById(it.drugId) ??
                ({ id: it.drugId, name: it.drugName ?? '', form: '', strength: '', createdAt: '' } as Drug),
              dose: it.dose,
              amount: it.amount,
            }))
          : [{ drug: null, dose: '', amount: 1 }],
      );
    }
  }, [source.data, drugs.data, prefilled]);

  const create = useMutation({
    mutationFn: (body: unknown) => {
      if (isRevise && reviseParam) {
        return api.post<{ prescription: Prescription }>(`/api/prescriptions/${reviseParam}/revise`, body);
      }
      return api.post<{ prescription: Prescription }>('/api/prescriptions', body);
    },
    onSuccess: (res) => {
      // Sent — the saved draft is no longer needed.
      clearDrafts(draftKey);
      setCreated(res.prescription);
    },
  });

  const updateItem = (i: number, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));

  const onSubmit = () => {
    setAttempted(true);
    setError(null);
    const base = {
      // Prescriber identity is forced from the authenticated doctor (also re-derived
      // server-side), so it cannot be edited or spoofed from the client.
      doctorFullName: user?.fullName ?? '',
      doctorLicenseId: user?.doctorId ?? undefined,
      hospitalName,
      doctorContactNumber: doctorContactNumber || undefined,
      drugAllergies: drugAllergies || undefined,
      medicationInstructions: medicationInstructions || undefined,
      electronicSignature: electronicSignature || undefined,
      items: items
        .filter((it) => it.drug)
        .map((it) => ({ drugId: it.drug!.id, dose: it.dose, amount: it.amount })),
    };
    // patientId is included for create; the revise endpoint ignores it (keeps original patient).
    const payload = { ...base, patientId };
    const parsed = prescriptionCreateSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'validation_failed');
      return;
    }
    create.mutate(parsed.data);
  };

  // Inline "required" markers are shown only after a submit attempt.
  const miss = (v: unknown) => attempted && isEmpty(v);
  const medicinesMissing = attempted && !items.some((it) => it.drug);
  const req = t('rxForm.required');
  const gender = (GENDERS as string[]).includes(p?.gender ?? '') ? (p!.gender as Gender) : '';

  return (
    <div className="w-full rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-bold">{t('rxForm.title')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('rxForm.subtitle')}</p>
      {sourceRxId && (
        <p className="mt-3 text-sm text-slate-500">
          {isRevise ? t('updating') : t('renewing')}: {source.data?.prescription.prescriptionCode ?? sourceRxId}
        </p>
      )}

      <Section title={t('rxForm.sectionPatient')}>
        <Field label={t('rxForm.rxDate')} errorText={req}>
          <input type="date" value={rxDate} onChange={(e) => setRxDate(e.target.value)} className={inputCls} />
        </Field>

        <Field label={t('rxForm.patientName')} error={!patientId} errorText={req}>
          {patientParam ? (
            <input value={p?.name ?? ''} readOnly className={inputCls} />
          ) : patientId ? (
            <div className="mt-1 flex items-center justify-between rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm">
              <span>{p?.name ?? '…'}</span>
              <button type="button" className="text-xs text-brand-700 underline" onClick={() => setPatientId('')}>
                {t('rxForm.change')}
              </button>
            </div>
          ) : (
            <PatientAutocomplete onSelect={(sel) => setPatientId(sel.id)} placeholder={t('searchPatientPlaceholder')} />
          )}
        </Field>

        <Field
          label={t('rxForm.clinic', { name: user?.fullName ?? '[Name]' })}
          error={miss(hospitalName.trim())}
          errorText={req}
        >
          <input value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} className={inputCls} />
        </Field>

        {/* Autofilled from the patient record (system-assigned); never typed and never required. */}
        <Field label={t('rxForm.patientCode')} errorText={req}>
          <input value={p?.patientId ?? ''} readOnly className={inputCls} />
        </Field>

        <Field label={t('rxForm.age')} error={miss(p?.age)} errorText={req}>
          <input value={p?.age ?? ''} readOnly className={inputCls} />
        </Field>

        <Field label={t('gender')} error={miss(gender)} errorText={req}>
          <select
            value={gender}
            disabled={!patientId || setGender.isPending}
            onChange={(e) => e.target.value && setGender.mutate(e.target.value as Gender)}
            className={inputCls}
          >
            <option value="">—</option>
            <option value="male">{t('rxForm.male')}</option>
            <option value="female">{t('rxForm.female')}</option>
          </select>
          {setGender.isError && <p className="mt-1 text-xs text-red-600">{(setGender.error as Error).message}</p>}
        </Field>

        <Field label={t('rxForm.weight')} error={miss(p?.weightKg)} errorText={req}>
          <input value={p?.weightKg ?? ''} readOnly className={inputCls} />
        </Field>
      </Section>

      <Section title={t('rxForm.sectionPrescription')}>
        <Field label={t('rxForm.allergies')} errorText={req} className="col-span-full">
          <textarea
            value={drugAllergies}
            onChange={(e) => setDrugAllergies(e.target.value)}
            placeholder={t('rxForm.allergiesPlaceholder')}
            rows={6}
            className={inputCls}
          />
        </Field>

        <Field label={t('rxForm.medicines')} error={medicinesMissing} errorText={req} className="col-span-full">
          <div className="mt-1 space-y-3 rounded-md border border-slate-300 bg-slate-50 p-3">
            {items.map((it, i) => (
              <div key={i} className="space-y-2 rounded border bg-white p-3">
                <DrugAutocomplete onSelect={(d) => updateItem(i, { drug: d })} />
                <div className="flex gap-2">
                  <input
                    placeholder={t('dose')}
                    value={it.dose}
                    onChange={(e) => updateItem(i, { dose: e.target.value })}
                    className="w-1/2 rounded border px-2 py-1 text-sm"
                  />
                  <input
                    type="number"
                    placeholder={t('amount')}
                    value={it.amount}
                    onChange={(e) => updateItem(i, { amount: Number(e.target.value) })}
                    className="w-1/2 rounded border px-2 py-1 text-sm"
                  />
                </div>
                {items.length > 1 && (
                  <button
                    type="button"
                    className="text-xs text-red-600"
                    onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}
                  >
                    ✕ {t('rxForm.remove')}
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="text-sm text-brand-700 underline"
              onClick={() => setItems((prev) => [...prev, { drug: null, dose: '', amount: 1 }])}
            >
              + {t('rxForm.addMedicine')}
            </button>
          </div>
        </Field>
      </Section>

      <Section title={t('rxForm.sectionDoctor')}>
        <Field label={t('rxForm.doctorId')} error={miss(user?.doctorId)} errorText={req}>
          <input value={user?.doctorId ?? ''} readOnly className={inputCls} />
        </Field>

        <Field label={t('rxForm.doctorName')} error={miss(user?.fullName)} errorText={req}>
          <input value={user?.fullName ?? ''} readOnly className={inputCls} />
        </Field>

        <Field label={t('rxForm.doctorContact')} errorText={req}>
          <input value={doctorContactNumber} onChange={(e) => setDoctorContactNumber(e.target.value)} className={inputCls} />
        </Field>
      </Section>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onSubmit}
          disabled={create.isPending}
          className="rounded-md bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
        >
          {t('rxForm.send')}
        </button>
        {/* Discards this renew/update draft only; the original prescription is not changed. */}
        {sourceRxId && (
          <button
            type="button"
            onClick={() => {
              clearDrafts(draftKey);
              if (window.history.length > 1) navigate(-1);
              else navigate('/patient-prescriptions');
            }}
            className="rounded-md border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('cancel')}
          </button>
        )}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        {create.isError && <p className="mt-3 text-sm text-red-600">{(create.error as Error).message}</p>}
      </div>

      {created && (
        <div className="mt-8">
          <button onClick={() => window.print()} className="mb-2 rounded border px-3 py-1 text-sm">
            {t('print')}
          </button>
          <PrescriptionPrint prescription={created} />
        </div>
      )}
    </div>
  );
}

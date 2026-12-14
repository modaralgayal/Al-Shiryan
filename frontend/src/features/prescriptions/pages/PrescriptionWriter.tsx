import { useState, useEffect, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ageFromDateOfBirth,
  prescriptionCreateSchema,
  prescriptionReviseSchema,
  type Drug,
  type Prescription,
} from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';
import { DrugAutocomplete } from '../../../shared/components/DrugAutocomplete';
import { PatientAutocomplete } from '../../../shared/components/PatientAutocomplete';
import { PrescriptionPrint } from '../../../shared/components/PrescriptionPrint';
import { usePersistedState, clearDrafts } from '../../../shared/lib/usePersistedState';

/**
 * One medication line: a drug, its quantity, and its own instructions (dose is written inside them).
 * `amount` is a string while typing so the input stays controlled; it is converted on submit.
 */
interface Item {
  drug: Drug | null;
  instructions: string;
  amount: string;
}

/** A quantity is a whole number of 1 or more. Digits only; no decimals, signs or letters. */
const isValidQuantity = (v: string | number) => /^[1-9]\d*$/.test(String(v));

/** Patient fields. Strings so the inputs stay controlled. Filled by hand, or copied from a linked record. */
interface PatientFields {
  patientCode: string;
  patientName: string;
  patientDateOfBirth: string;
  patientContactNumber: string;
  patientAge: string;
  patientGender: string;
  patientWeightKg: string;
}

const EMPTY_PATIENT: PatientFields = {
  patientCode: '',
  patientName: '',
  patientDateOfBirth: '',
  patientContactNumber: '',
  patientAge: '',
  patientGender: '',
  patientWeightKg: '',
};

const EMPTY_ITEM: Item = { drug: null, instructions: '', amount: '1' };

/** Patient record as returned by GET /api/patients/:id (EHR). Only the fields the writer uses. */
interface PatientRecord {
  id: string;
  patientId: string;
  name: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  contactNumber?: string | null;
}

const GENDERS = ['male', 'female', 'other', 'unknown'] as const;

const isEmpty = (v: unknown) => v === null || v === undefined || v === '';
const strOrUndef = (s: string) => (s.trim() === '' ? undefined : s.trim());
const numOrUndef = (s: string) => {
  if (s.trim() === '') return undefined;
  const n = Number(s);
  return Number.isNaN(n) ? undefined : n;
};

/** Age in whole years from a date of birth, as a string ('' when there is no usable date). */
const ageText = (dob: string | null | undefined) => {
  const age = ageFromDateOfBirth(dob);
  return age == null ? '' : String(age);
};

/** Estimated date of birth for an age typed by hand: same day and month, `age` years ago. */
function estimateDob(ageValue: string): string {
  const n = Number(ageValue);
  if (ageValue.trim() === '' || !Number.isInteger(n) || n < 0 || n > 150) return '';
  const now = new Date();
  const pad = (x: number) => String(x).padStart(2, '0');
  const year = now.getFullYear() - n;
  const month = now.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  return `${year}-${pad(month + 1)}-${pad(Math.min(now.getDate(), lastDay))}`;
}

/** Today's date as YYYY-MM-DD in the doctor's local time. The prescription date is never chosen by hand. */
function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const inputCls =
  'mt-1 block w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-[#1434A4] focus:outline-none read-only:bg-slate-100';

function Field({
  label,
  required,
  error,
  errorText,
  className = '',
  children,
}: {
  label: string;
  required?: boolean;
  error?: boolean;
  errorText?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label className="block text-sm font-medium text-slate-700">
        {label}
        {required && ' *'}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{errorText}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h3 className="border-b pb-3 text-base font-semibold text-[#1434A4]">{title}</h3>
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

  // Draft persistence: saved to sessionStorage under a key that identifies this prescription
  // (new / renew / update + patient), so leaving the page and coming back keeps it.
  const draftKey = `rx|${patientParam ?? ''}|${copyParam ?? ''}|${reviseParam ?? ''}`;
  const [patientId, setPatientId] = usePersistedState(`${draftKey}/patientId`, patientParam ?? '');
  const [patient, setPatient] = usePersistedState<PatientFields>(`${draftKey}/patient`, EMPTY_PATIENT);
  // Always today. Not persisted, so a draft opened on a later day gets the new date.
  const rxDate = todayIso();
  const [hospitalName, setHospitalName] = usePersistedState(`${draftKey}/hospitalName`, '');
  const [doctorContactNumber, setDoctorContactNumber] = usePersistedState(`${draftKey}/doctorContact`, '');
  const [drugAllergies, setDrugAllergies] = usePersistedState(`${draftKey}/allergies`, '');
  const [items, setItems] = usePersistedState<Item[]>(`${draftKey}/items`, [EMPTY_ITEM]);
  // Set once the renew/update source has been copied into the draft, so a returning visit
  // doesn't overwrite what the doctor already changed.
  const [prefilled, setPrefilled] = usePersistedState(`${draftKey}/prefilled`, false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Prescription | null>(null);

  const linked = !!patientId;

  // The linked EHR record fills the patient fields (the server re-derives them on submit anyway).
  const patientQuery = useQuery({
    queryKey: ['patient', patientId],
    enabled: linked,
    queryFn: () => api.get<{ patient: PatientRecord }>(`/api/patients/${patientId}`),
  });
  const record = patientQuery.data?.patient;
  useEffect(() => {
    if (!record) return;
    setPatient((prev) => ({
      ...prev,
      patientCode: record.patientId,
      patientName: record.name,
      patientDateOfBirth: record.dateOfBirth ?? '',
      patientContactNumber: record.contactNumber ?? '',
      patientAge: record.dateOfBirth ? ageText(record.dateOfBirth) : prev.patientAge,
      patientGender: (GENDERS as readonly string[]).includes(record.gender ?? '') ? record.gender! : '',
    }));
  }, [record]);

  // Source prescription for Renew (copy) / Update (revise): prefill header, patient, and lines.
  const source = useQuery({
    queryKey: ['prescription', sourceRxId],
    enabled: !!sourceRxId,
    queryFn: () => api.get<{ prescription: Prescription }>(`/api/prescriptions/${sourceRxId}`),
  });

  useEffect(() => {
    if (patientParam) setPatientId(patientParam);
  }, [patientParam]);

  useEffect(() => {
    if (prefilled || !source.data) return;
    setPrefilled(true);
    const rx = source.data.prescription;
    // Prescriber identity is never copied: it is bound to the logged-in doctor on submit.
    setHospitalName(rx.hospitalName ?? '');
    setDoctorContactNumber(rx.doctorContactNumber ?? '');
    setDrugAllergies(rx.drugAllergies ?? '');
    if (rx.patientId) {
      setPatientId(rx.patientId);
    } else {
      setPatient({
        patientCode: rx.patientCode ?? '',
        patientName: rx.patientName ?? '',
        patientDateOfBirth: rx.patientDateOfBirth ?? '',
        patientContactNumber: rx.patientContactNumber ?? '',
        patientAge: rx.patientAge != null ? String(rx.patientAge) : '',
        patientGender: rx.patientGender ?? '',
        patientWeightKg: rx.patientWeightKg != null ? String(rx.patientWeightKg) : '',
      });
    }
    setItems(
      rx.items.length
        ? rx.items.map((it) => ({
            // Name only; the chosen drug is shown as-is. Renew/revise never drops a line.
            drug: {
              id: it.drugId,
              name: it.drugName ?? '',
              displayName: it.drugDisplayName ?? undefined,
              form: '',
              strength: '',
              molecule: it.drugMolecule ?? null,
              createdAt: '',
            } as Drug,
            instructions: it.instructions ?? '',
            amount: String(it.amount),
          }))
        : [EMPTY_ITEM],
    );
  }, [source.data, prefilled]);

  // Date of birth changed on a linked record: saved to the patient record (doctor's decision: age
  // edits overwrite the date of birth with the estimate).
  const dobSave = useMutation({
    mutationFn: (dob: string) => api.patch(`/api/patients/${patientId}`, { dateOfBirth: dob }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['patient', patientId] }),
  });

  // Gender changed on a linked record: saved to the patient record, like date of birth.
  const genderSave = useMutation({
    mutationFn: (gender: string) => api.patch(`/api/patients/${patientId}`, { gender }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['patient', patientId] }),
  });

  const create = useMutation({
    mutationFn: (body: unknown) => {
      if (isRevise && reviseParam) {
        return api.post<{ prescription: Prescription }>(`/api/prescriptions/${reviseParam}/revise`, body);
      }
      return api.post<{ prescription: Prescription }>('/api/prescriptions', body);
    },
    onSuccess: (res) => {
      // Sent: the saved draft is no longer needed.
      clearDrafts(draftKey);
      setCreated(res.prescription);
    },
  });

  const updateItem = (i: number, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));

  const updatePatient = (patch: Partial<PatientFields>) => setPatient((prev) => ({ ...prev, ...patch }));

  // Age and date of birth stay in step: typing an age stores an estimated date of birth,
  // and entering a date of birth recalculates the age.
  const setAge = (value: string) =>
    setPatient((prev) => ({ ...prev, patientAge: value, patientDateOfBirth: estimateDob(value) }));
  const setDob = (value: string) =>
    setPatient((prev) => ({ ...prev, patientDateOfBirth: value, patientAge: value ? ageText(value) : prev.patientAge }));
  const saveDobToRecord = () => {
    const dob = patient.patientDateOfBirth;
    if (linked && dob && dob !== record?.dateOfBirth) dobSave.mutate(dob);
  };

  const unlinkPatient = () => {
    setPatientId('');
    setPatient(EMPTY_PATIENT);
  };

  const onSubmit = () => {
    setAttempted(true);
    setError(null);
    const common = {
      prescriptionDate: strOrUndef(rxDate),
      // The prescriber's name and ID are bound to the authenticated doctor (also re-derived server-side).
      doctorFullName: user?.fullName ?? '',
      hospitalName: hospitalName.trim(),
      doctorContactNumber: strOrUndef(doctorContactNumber),
      drugAllergies: strOrUndef(drugAllergies),
      items: items
        .filter((it) => it.drug)
        .map((it) => ({
          drugId: it.drug!.id,
          instructions: strOrUndef(it.instructions),
          // An invalid quantity becomes NaN and fails the schema, so the form shows the error.
          amount: isValidQuantity(it.amount) ? Number(it.amount) : NaN,
        })),
    };
    // Revise keeps the original patient snapshot on the server, so no patient fields are sent.
    const parsed = isRevise
      ? prescriptionReviseSchema.safeParse(common)
      : prescriptionCreateSchema.safeParse({
          ...common,
          patientId: patientId || undefined,
          patientCode: strOrUndef(patient.patientCode),
          patientName: strOrUndef(patient.patientName),
          patientDateOfBirth: strOrUndef(patient.patientDateOfBirth),
          patientContactNumber: strOrUndef(patient.patientContactNumber),
          patientAge: numOrUndef(patient.patientAge),
          patientGender: (GENDERS as readonly string[]).includes(patient.patientGender) ? patient.patientGender : undefined,
          patientWeightKg: numOrUndef(patient.patientWeightKg),
        });
    if (!parsed.success) {
      // Field-level markers already show what is missing; this line says so once at the top.
      setError(t('rxForm.fillRequired'));
      return;
    }
    create.mutate(parsed.data);
  };

  // Inline "required" markers are shown only after a submit attempt.
  const miss = (v: unknown) => attempted && isEmpty(v);
  const medicinesMissing = attempted && !items.some((it) => it.drug);
  const req = t('rxForm.required');

  return (
    <div className="w-full rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-bold">{t('rxForm.title')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('rxForm.subtitle')}</p>
      {sourceRxId && (
        <p className="mt-3 text-sm text-slate-500">
          {isRevise ? t('updating') : t('renewing')}: {source.data?.prescription.prescriptionCode ?? sourceRxId}
        </p>
      )}

      <Section title={t('rxForm.sectionHeader')}>
        <Field label={t('rxForm.rxDate')}>
          <input type="date" value={rxDate} readOnly className={inputCls} />
        </Field>

        <Field label={t('rxForm.doctorName')} required error={miss(user?.fullName)} errorText={req}>
          <input value={user?.fullName ?? ''} readOnly className={inputCls} />
        </Field>

        <Field label={t('hospitalName')} required error={miss(hospitalName.trim())} errorText={req}>
          <input value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} className={inputCls} />
        </Field>

        <Field label={t('rxForm.doctorContact')} required error={miss(doctorContactNumber.trim())} errorText={req}>
          <input
            value={doctorContactNumber}
            onChange={(e) => setDoctorContactNumber(e.target.value)}
            className={inputCls}
          />
        </Field>
      </Section>

      <Section title={t('rxForm.sectionPrescription')}>
        <Field label={t('rxForm.allergies')} required error={miss(drugAllergies.trim())} errorText={req} className="col-span-full">
          <textarea
            value={drugAllergies}
            onChange={(e) => setDrugAllergies(e.target.value)}
            placeholder={t('rxForm.allergiesPlaceholder')}
            rows={3}
            className={inputCls}
          />
        </Field>

        <Field label={t('rxForm.medicines')} required error={medicinesMissing} errorText={req} className="col-span-full">
          <div className="mt-1 space-y-3 rounded-md border border-slate-300 bg-slate-50 p-3">
            {items.map((it, i) => (
              <div key={i} className="space-y-2 rounded border bg-white p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="mb-1 block text-xs leading-4 text-slate-600">{t('rxForm.drugLabel')}</span>
                    <DrugAutocomplete
                      key={it.drug?.id ?? `new-${i}`}
                      value={it.drug}
                      onSelect={(d) => updateItem(i, { drug: d })}
                    />
                  </div>
                  <div className="w-24 shrink-0">
                    <label htmlFor={`rx-qty-${i}`} className="mb-1 block text-xs leading-4 text-slate-600">
                      {t('rxForm.quantity')}
                    </label>
                    <input
                      id={`rx-qty-${i}`}
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      dir="ltr"
                      value={it.amount}
                      onChange={(e) => updateItem(i, { amount: e.target.value.replace(/\D/g, '') })}
                      aria-invalid={attempted && !isValidQuantity(it.amount)}
                      className="w-full rounded border px-3 py-2 text-slate-900"
                    />
                    {attempted && !isValidQuantity(it.amount) && (
                      <span className="mt-1 block text-xs text-red-600">{t('rxForm.quantityInvalid')}</span>
                    )}
                  </div>
                </div>
                <textarea
                  value={it.instructions}
                  onChange={(e) => updateItem(i, { instructions: e.target.value })}
                  placeholder={t('rxForm.instructionsPlaceholder')}
                  aria-label={t('rxForm.instructions')}
                  rows={2}
                  className="w-full rounded border px-2 py-1 text-sm"
                />
                <div className="flex flex-wrap items-center gap-3">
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
              </div>
            ))}
            <button
              type="button"
              className="text-sm text-brand-700 underline"
              onClick={() => setItems((prev) => [...prev, { ...EMPTY_ITEM }])}
            >
              + {t('rxForm.addMedicine')}
            </button>
          </div>
        </Field>
      </Section>

      <Section title={t('rxForm.sectionDoctor')}>
        <Field label={t('rxForm.doctorId')} required error={miss(user?.doctorId)} errorText={req}>
          <input value={user?.doctorId ?? ''} readOnly className={inputCls} />
        </Field>

      </Section>

      {/* Optional. A prescription can be issued without a patient record. */}
      <Section title={t('rxForm.sectionPatientOptional')}>
        <Field label={t('rxForm.patientIdNumber')} className="col-span-full">
          {linked ? (
            <div className="mt-1 flex items-center justify-between rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm">
              <span>
                {patient.patientCode || '…'}
                {patient.patientName ? ` · ${patient.patientName}` : ''}
              </span>
              <button type="button" className="text-xs text-brand-700 underline" onClick={unlinkPatient}>
                {t('rxForm.change')}
              </button>
            </div>
          ) : (
            <>
              <PatientAutocomplete
                onSelect={(sel) => setPatientId(sel.id)}
                placeholder={t('searchPatientPlaceholder')}
              />
              <input
                value={patient.patientCode}
                onChange={(e) => updatePatient({ patientCode: e.target.value })}
                placeholder={t('rxForm.patientIdManual')}
                className={inputCls}
              />
            </>
          )}
        </Field>

        <Field label={t('rxForm.patientName')} required error={miss(patient.patientName.trim())} errorText={req}>
          <input
            value={patient.patientName}
            readOnly={linked}
            onChange={(e) => updatePatient({ patientName: e.target.value })}
            className={inputCls}
          />
        </Field>

        <Field label={t('dateOfBirth')} required error={miss(patient.patientDateOfBirth)} errorText={req}>
          <input
            type="date"
            value={patient.patientDateOfBirth}
            onChange={(e) => setDob(e.target.value)}
            onBlur={saveDobToRecord}
            className={inputCls}
          />
        </Field>

        <Field label={t('phone')} required error={miss(patient.patientContactNumber.trim())} errorText={req}>
          <input
            value={patient.patientContactNumber}
            readOnly={linked}
            onChange={(e) => updatePatient({ patientContactNumber: e.target.value })}
            className={inputCls}
          />
        </Field>

        <Field label={t('rxForm.age')} required error={miss(patient.patientAge.trim())} errorText={req}>
          <input
            type="number"
            min={0}
            max={150}
            value={patient.patientAge}
            onChange={(e) => setAge(e.target.value)}
            onBlur={saveDobToRecord}
            className={inputCls}
          />
          <p className="mt-1 text-xs text-slate-500">{t('rxForm.ageHint')}</p>
        </Field>

        <Field label={t('gender')} required error={miss(patient.patientGender)} errorText={req}>
          <select
            value={patient.patientGender}
            onChange={(e) => {
              const gender = e.target.value;
              updatePatient({ patientGender: gender });
              if (linked && gender && gender !== record?.gender) genderSave.mutate(gender);
            }}
            className={inputCls}
          >
            <option value="">—</option>
            <option value="male">{t('rxForm.male')}</option>
            <option value="female">{t('rxForm.female')}</option>
            <option value="other">{t('rxForm.other')}</option>
            <option value="unknown">{t('rxForm.unknown')}</option>
          </select>
        </Field>

        <Field label={t('rxForm.weight')} required error={miss(patient.patientWeightKg.trim())} errorText={req}>
          <input
            type="number"
            min={0}
            step="0.1"
            value={patient.patientWeightKg}
            onChange={(e) => updatePatient({ patientWeightKg: e.target.value })}
            className={inputCls}
          />
        </Field>
      </Section>

      {linked && dobSave.isSuccess && <p className="mt-4 text-sm text-green-700">{t('rxForm.dobSaved')}</p>}
      {linked && dobSave.isError && <p className="mt-4 text-sm text-red-600">{t('saveFailed')}</p>}
      {linked && genderSave.isSuccess && <p className="mt-4 text-sm text-green-700">{t('rxForm.genderSaved')}</p>}
      {linked && genderSave.isError && <p className="mt-4 text-sm text-red-600">{t('saveFailed')}</p>}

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
              else navigate(patientId ? `/patients/${patientId}` : '/patients');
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
          <PrescriptionPrint prescription={created} shareQr />
        </div>
      )}
    </div>
  );
}

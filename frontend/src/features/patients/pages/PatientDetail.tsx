import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';

type Row = Record<string, unknown>;

type PatientRecord = {
  id: string;
  patientId: string;
  name: string;
  gender: string;
  dateOfBirth: string;
  contactNumber: string;
  age: number | null;
  medicalHistory?: { chronicDiseases?: string; previousDiseases?: string; surgeries?: string };
  encounters?: Row[];
  allergies?: Row[];
  currentMedications?: Row[];
  labTests?: Row[];
  radiology?: Row[];
  documents?: Row[];
};

type Prescription = {
  id: string;
  prescriptionCode: string | null;
  status: string;
  issuedAt: string;
  doctorFullName: string | null;
  items: { drugName: string | null; amount: number; status: string }[];
};

type LabSeries = { key: string; label: string; unit: string | null; points: { date: string; value: number }[] };

const TABS = ['info', 'encounters', 'allergies', 'medications', 'reports', 'labs', 'qr'] as const;
type Tab = (typeof TABS)[number];

const ENCOUNTER_FIELDS: FieldSpec[] = [
                { name: 'visitDate', label: 'visitDate', type: 'date', required: true },
                { name: 'symptoms', label: 'symptoms', multiline: true, wide: true },
                { name: 'diagnosis', label: 'diagnosis', multiline: true, wide: true },
                { name: 'treatment', label: 'treatment', multiline: true, wide: true },
                { name: 'clinicalNotes', label: 'clinicalNotes', multiline: true, wide: true },
                { name: 'followUp', label: 'followUp', multiline: true, wide: true },
              ];

const ALLERGY_FIELDS: FieldSpec[] = [
                { name: 'type', label: 'allergyType', type: 'select', options: ['drug', 'other'], required: true },
                { name: 'substance', label: 'substance', required: true },
                { name: 'reaction', label: 'reaction', multiline: true, wide: true },
                { name: 'severity', label: 'severity', type: 'select', options: ['mild', 'moderate', 'severe'] },
              ];

const MEDICATION_FIELDS: FieldSpec[] = [
                { name: 'name', label: 'medicationName', required: true },
                { name: 'dose', label: 'dose' },
                { name: 'frequency', label: 'frequency' },
                { name: 'startDate', label: 'startDate', type: 'date' },
                { name: 'notes', label: 'notes', multiline: true, wide: true },
              ];

const LAB_FIELDS: FieldSpec[] = [
                { name: 'testName', label: 'testName', required: true },
                { name: 'value', label: 'value', type: 'number' },
                { name: 'unit', label: 'unit' },
                { name: 'result', label: 'resultText' },
                { name: 'reportedAt', label: 'reportedAt', type: 'date', required: true },
              ];

const RADIOLOGY_FIELDS: FieldSpec[] = [
                { name: 'modality', label: 'modality', type: 'select', options: ['xray', 'ct', 'mri', 'ultrasound', 'other'], required: true },
                { name: 'bodyPart', label: 'bodyPart' },
                { name: 'report', label: 'report', multiline: true, wide: true },
                { name: 'reportedAt', label: 'reportedAt', type: 'date', required: true },
              ];

export default function PatientDetail() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canWrite = user?.role === 'doctor';
  const [tab, setTab] = useState<Tab>('info');

  const detail = useQuery({
    queryKey: ['patient', id],
    queryFn: () =>
      api.get<{ patient: PatientRecord; electronicPrescriptions: Prescription[] }>(`/api/patients/${id}`),
  });

  const patch = useMutation({
    mutationFn: (body: Row) => api.patch<{ patient: PatientRecord }>(`/api/patients/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patient', id] });
      qc.invalidateQueries({ queryKey: ['labs', id] });
    },
  });

  if (detail.isLoading) return <p className="text-sm text-slate-500">{t('loading')}</p>;
  if (detail.isError || !detail.data) return <p className="text-sm text-red-600">{t('notFound')}</p>;

  const p = detail.data.patient;
  const rx = detail.data.electronicPrescriptions;

  // Add a new entry to one array section. The backend merges sections, so we send the full array.
  const addTo = (section: string, entry: Row) => {
    const current = (p as unknown as Record<string, Row[] | undefined>)[section] ?? [];
    patch.mutate({ [section]: [...current, entry] });
  };

  // Edit one existing entry in place. Entries can be changed but never removed (the server enforces this).
  const updateAt = (section: string, index: number, entry: Row) => {
    const current = [...((p as unknown as Record<string, Row[] | undefined>)[section] ?? [])];
    current[index] = entry;
    patch.mutate({ [section]: current });
  };

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold">{p.name}</h2>
        <p className="text-sm text-slate-600">
          <span dir="ltr">{p.patientId}</span> · {p.age ?? '—'} {t('yearsShort')} · {t(`gender_${p.gender}`)} ·{' '}
          <span dir="ltr">{p.dateOfBirth}</span>
        </p>
        {!canWrite && <p className="mt-2 rounded bg-slate-100 px-3 py-2 text-sm">{t('readOnlyRecord')}</p>}
      </header>

      <nav className="flex flex-wrap gap-2" role="tablist">
        {TABS.filter((k) => k !== 'qr' || canWrite).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`rounded-full border px-3 py-1 text-sm ${tab === k ? 'bg-brand-700 text-white' : 'bg-white'}`}
          >
            {t(`ehrTab_${k}`)}
          </button>
        ))}
      </nav>

      {tab === 'info' && (
        <Panel title={t('ehrTab_info')}>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Field label={t('name')} value={p.name} />
            <Field label={t('patientId')} value={<span dir="ltr">{p.patientId}</span>} />
            <Field label={t('age')} value={p.age ?? null} />
            <Field label={t('gender')} value={p.gender ? t(`gender_${p.gender}`) : null} />
            <Field label={t('dateOfBirth')} value={<span dir="ltr">{p.dateOfBirth}</span>} />
            <Field label={t('contactNumber')} value={<span dir="ltr">{p.contactNumber}</span>} />
          </dl>
          <h4 className="mt-6 font-semibold">{t('editPatientDetails')}</h4>
          <DemographicsForm
            initial={{ name: p.name, gender: p.gender, dateOfBirth: p.dateOfBirth, contactNumber: p.contactNumber }}
            disabled={!canWrite}
            pending={patch.isPending}
            onSave={(v) => patch.mutate(v)}
          />
          <h4 className="mt-6 font-semibold">{t('medicalHistory')}</h4>
          <MedicalHistoryForm
            initial={p.medicalHistory ?? {}}
            disabled={!canWrite}
            onSave={(v) => patch.mutate({ medicalHistory: v })}
          />
        </Panel>
      )}

      {tab === 'encounters' && (
        <Panel title={t('ehrTab_encounters')}>
          {canWrite && (
            <AddEntry
              fields={ENCOUNTER_FIELDS}
              pending={patch.isPending}
              onAdd={(v) => addTo('encounters', v)}
            />
          )}
          <EditableItems canEdit={canWrite} items={p.encounters ?? []} fields={ENCOUNTER_FIELDS} empty={t('noEntries')} render={(e) => [e.visitDate, e.diagnosis, e.symptoms]} pending={patch.isPending} onSave={(i, v) => updateAt('encounters', i, v)} />
        </Panel>
      )}

      {tab === 'allergies' && (
        <Panel title={t('ehrTab_allergies')}>
          {canWrite && (
            <AddEntry
              fields={ALLERGY_FIELDS}
              pending={patch.isPending}
              onAdd={(v) => addTo('allergies', v)}
            />
          )}
          <EditableItems canEdit={canWrite} items={p.allergies ?? []} fields={ALLERGY_FIELDS} empty={t('noEntries')} render={(a) => [a.substance, a.type, a.reaction, a.severity]} pending={patch.isPending} onSave={(i, v) => updateAt('allergies', i, v)} />
        </Panel>
      )}

      {tab === 'medications' && (
        <Panel title={t('ehrTab_medications')}>
          {canWrite && (
            <AddEntry
              fields={MEDICATION_FIELDS}
              pending={patch.isPending}
              onAdd={(v) => addTo('currentMedications', v)}
            />
          )}
          <EditableItems canEdit={canWrite} items={p.currentMedications ?? []} fields={MEDICATION_FIELDS} empty={t('noEntries')} render={(m) => [m.name, m.dose, m.frequency]} pending={patch.isPending} onSave={(i, v) => updateAt('currentMedications', i, v)} />

          <h4 className="mt-6 font-semibold">{t('electronicPrescriptions')}</h4>
          <PrescriptionHistory prescriptions={rx} />
        </Panel>
      )}

      {tab === 'reports' && (
        <Panel title={t('ehrTab_reports')}>
          <h4 className="font-semibold">{t('labResults')}</h4>
          {canWrite && (
            <AddEntry
              fields={LAB_FIELDS}
              numeric={['value']}
              pending={patch.isPending}
              onAdd={(v) => addTo('labTests', v)}
            />
          )}
          <EditableItems canEdit={canWrite} items={p.labTests ?? []} fields={LAB_FIELDS} numeric={['value']} empty={t('noEntries')} render={(l) => [l.testName, l.value ?? l.result, l.unit, l.reportedAt]} pending={patch.isPending} onSave={(i, v) => updateAt('labTests', i, v)} />

          <h4 className="mt-6 font-semibold">{t('radiology')}</h4>
          {canWrite && (
            <AddEntry
              fields={RADIOLOGY_FIELDS}
              pending={patch.isPending}
              onAdd={(v) => addTo('radiology', v)}
            />
          )}
          <EditableItems canEdit={canWrite} items={p.radiology ?? []} fields={RADIOLOGY_FIELDS} empty={t('noEntries')} render={(r) => [r.modality, r.bodyPart, r.reportedAt]} pending={patch.isPending} onSave={(i, v) => updateAt('radiology', i, v)} />

          <h4 className="mt-6 font-semibold">{t('documents')}</h4>
          <DocumentsSection
            documents={p.documents ?? []}
            canWrite={canWrite}
            pending={patch.isPending}
            onAdd={(entry) => addTo('documents', entry)}
          />
        </Panel>
      )}

      {tab === 'labs' && <LabTrendsPanel id={id} />}
      {tab === 'qr' && canWrite && <QrPanel id={id} />}

      {patch.isError && (
        <p role="alert" className="text-sm text-red-600">
          {t(saveErrorKey(patch.error))}
        </p>
      )}
    </div>
  );
}

/**
 * Lab PDFs, radiology images and other medical documents. Files go straight to Cloudflare R2
 * through a presigned PUT URL; only the object key is saved on the patient record.
 * Download uses a short-lived presigned GET URL, so files are never public.
 */
function DocumentsSection({
  documents,
  canWrite,
  pending,
  onAdd,
}: {
  documents: Row[];
  canWrite: boolean;
  pending: boolean;
  onAdd: (entry: Row) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setError(null);
    if (!title.trim()) {
      setError(t('documentTitleRequired'));
      return;
    }
    setBusy(true);
    try {
      const { key, putUrl } = await api.post<{ key: string; putUrl: string }>('/api/files/presign-upload', {
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        size: file.size,
      });
      const put = await fetch(putUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
      });
      if (!put.ok) throw new Error(t('uploadFailed'));
      onAdd({ title: title.trim(), r2Key: key, kind: file.type || undefined });
      setTitle('');
    } catch (e) {
      setError((e as Error).message || t('uploadFailed'));
    } finally {
      setBusy(false);
    }
  };

  const download = async (key: string) => {
    try {
      const { getUrl } = await api.get<{ getUrl: string }>(`/api/files/presign-download?key=${encodeURIComponent(key)}`);
      window.open(getUrl, '_blank', 'noopener');
    } catch (e) {
      setError((e as Error).message || t('downloadFailed'));
    }
  };

  return (
    <div className="space-y-3">
      {canWrite && (
        <div className="grid gap-3 rounded border bg-slate-50 p-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm" htmlFor="doc-title">
              {t('documentTitle')}
            </label>
            <input
              id="doc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded border px-2 py-1.5"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm" htmlFor="doc-file">
              {t('uploadFile')}
            </label>
            <input
              id="doc-file"
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              disabled={busy || pending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void upload(f);
              }}
              className="mt-1 block w-full text-sm"
            />
            {busy && <p className="mt-1 text-xs text-slate-500">{t('uploading')}</p>}
          </div>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {documents.length === 0 ? (
        <p className="text-sm text-slate-500">{t('noEntries')}</p>
      ) : (
        <ul className="divide-y text-sm">
          {documents.map((d, i) => (
            <li key={i} className="flex items-center justify-between gap-3 py-2">
              <span>{String(d.title ?? '')}</span>
              {typeof d.r2Key === 'string' && (
                <button type="button" onClick={() => void download(d.r2Key as string)} className="text-brand-700 underline">
                  {t('download')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const RX_BADGE: Record<string, string> = {
  active: 'bg-green-100 text-green-700',
  partial: 'bg-amber-100 text-amber-700',
  completed: 'bg-brand-100 text-brand-700',
  cancelled: 'bg-slate-200 text-slate-600',
};

/**
 * The patient's full electronic prescription history, newest first. Each prescription is badged
 * Active (nothing dispensed yet), Partly dispensed, Dispensed or Cancelled, with per-item progress.
 */
function PrescriptionHistory({ prescriptions }: { prescriptions: Prescription[] }) {
  const { t } = useTranslation();
  if (prescriptions.length === 0) return <p className="text-sm text-slate-500">{t('noEntries')}</p>;

  const counts: Record<string, number> = {};
  for (const r of prescriptions) counts[r.status] = (counts[r.status] ?? 0) + 1;

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-2 text-xs">
        {Object.keys(RX_BADGE)
          .filter((s) => counts[s])
          .map((s) => (
            <li key={s} className={`rounded-full px-2.5 py-1 font-medium ${RX_BADGE[s]}`}>
              {t(`rxStatus_${s}`)}: {counts[s]}
            </li>
          ))}
      </ul>

      <ul className="divide-y text-sm">
        {prescriptions.map((r) => {
          const given = r.items.filter((i) => i.status === 'given').length;
          return (
            <li key={r.id} className={`py-3 ${r.status === 'cancelled' ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span dir="ltr" className="font-medium">{r.prescriptionCode ?? r.id.slice(0, 8)}</span>
                <span className="text-slate-500">· {new Date(r.issuedAt).toLocaleDateString()}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${RX_BADGE[r.status] ?? 'bg-slate-100 text-slate-600'}`}>
                  {t(`rxStatus_${r.status}`)}
                </span>
                {r.status !== 'cancelled' && r.items.length > 0 && (
                  <span className="text-xs text-slate-500">{t('rxGivenCount', { given, total: r.items.length })}</span>
                )}
              </div>
              {r.doctorFullName && <div className="text-xs text-slate-500">{r.doctorFullName}</div>}
              <ul className="mt-2 space-y-1">
                {r.items.map((i, idx) => (
                  <li key={idx} className="flex flex-wrap items-center gap-2 text-slate-700">
                    <span>{i.drugName ?? '—'}</span>
                    <span className="text-slate-500">× {i.amount}</span>
                    <span className={`text-xs ${i.status === 'given' ? 'font-medium text-brand-700' : 'text-slate-400'}`}>
                      {i.status === 'given' ? t('rxItemGiven') : t('rxItemPending')}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border bg-white p-4">
      <h3 className="text-lg font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

/**
 * A list of clinical entries. Each row is expandable and shows every stored field, labelled.
 * Entries can be edited in place; there is deliberately no delete control.
 */
function EditableItems({
  items,
  render,
  empty,
  canEdit,
  fields,
  numeric,
  pending,
  onSave,
}: {
  items: Row[];
  render: (r: Row) => unknown[];
  empty: string;
  canEdit: boolean;
  fields: FieldSpec[];
  numeric?: string[];
  pending: boolean;
  onSave: (index: number, entry: Row) => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<number | null>(null);
  if (items.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;

  // Known fields first, in form order; any other stored field afterwards so nothing is hidden.
  const labelFor = (key: string) => {
    const spec = fields.find((f) => f.name === key);
    return spec ? t(spec.label) : key;
  };
  const orderedKeys = (r: Row) => {
    const known = fields.map((f) => f.name).filter((k) => r[k] !== undefined && r[k] !== null && r[k] !== '');
    const extra = Object.keys(r).filter(
      (k) => !fields.some((f) => f.name === k) && r[k] !== undefined && r[k] !== null && r[k] !== '',
    );
    return [...known, ...extra];
  };
  const valueText = (v: unknown) => (typeof v === 'object' ? JSON.stringify(v) : String(v));

  return (
    <ul className="divide-y text-sm">
      {items.map((r, i) => {
        const summary = render(r)
          .filter((x) => x !== undefined && x !== null && x !== '')
          .map(String)
          .join(' · ');
        return (
          <li key={i} className="py-2">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded px-1 py-1 hover:bg-slate-50">
                <span className="min-w-0 break-words">{summary || t('noEntries')}</span>
                <span className="shrink-0 text-xs text-brand-700 group-open:hidden">{t('showDetails')}</span>
                <span className="hidden shrink-0 text-xs text-brand-700 group-open:inline">{t('hideDetails')}</span>
              </summary>

              <div className="mt-3 space-y-3 rounded border bg-slate-50 p-3">
                {canEdit && editing === i ? (
                  <AddEntry
                    fields={fields}
                    numeric={numeric}
                    initial={r}
                    submitLabel={t('save')}
                    pending={pending}
                    onCancel={() => setEditing(null)}
                    onAdd={(entry) => {
                      onSave(i, entry);
                      setEditing(null);
                    }}
                  />
                ) : (
                  <>
                    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      {orderedKeys(r).map((k) => (
                        <div key={k} className={typeof r[k] === 'string' && String(r[k]).length > 80 ? 'sm:col-span-2' : ''}>
                          <dt className="text-xs text-slate-500">{labelFor(k)}</dt>
                          <dd className="whitespace-pre-wrap break-words text-slate-900">{valueText(r[k])}</dd>
                        </div>
                      ))}
                    </dl>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditing(i)}
                        className="rounded border px-3 py-1 text-sm text-brand-700 hover:bg-white"
                      >
                        {t('edit')}
                      </button>
                    )}
                  </>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

/** Maps an API error to a translation key, so the user sees a sentence instead of a code. */
function saveErrorKey(err: unknown): string {
  const code = err instanceof ApiError ? err.code : '';
  return ['validation_failed', 'entries_cannot_be_removed'].includes(code) ? code : 'saveFailed';
}

/** Patient demographics (name, gender, date of birth, contact). Saved through the same PATCH route. */
function DemographicsForm({
  initial,
  disabled,
  pending,
  onSave,
}: {
  initial: { name: string; gender: string; dateOfBirth: string; contactNumber: string };
  disabled: boolean;
  pending: boolean;
  onSave: (v: Row) => void;
}) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ defaultValues: initial });
  const input = 'mt-1 w-full rounded border px-2 py-1.5 disabled:bg-slate-50';
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={handleSubmit((v) =>
        // Send trimmed values; the server requires a date of birth and a contact number.
        onSave({
          name: v.name.trim(),
          gender: v.gender,
          dateOfBirth: v.dateOfBirth,
          contactNumber: v.contactNumber.trim(),
        }),
      )}
    >
      <div>
        <label className="block text-sm" htmlFor="pd-name">{t('name')}</label>
        <input id="pd-name" disabled={disabled} {...register('name', { required: true })} className={input} />
      </div>
      <div>
        <label className="block text-sm" htmlFor="pd-gender">{t('gender')}</label>
        <select id="pd-gender" disabled={disabled} {...register('gender')} className={input}>
          {['male', 'female', 'other', 'unknown'].map((g) => (
            <option key={g} value={g}>{t(`gender_${g}`)}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-sm" htmlFor="pd-dob">{t('dateOfBirth')}</label>
        <input
          id="pd-dob"
          type="date"
          disabled={disabled}
          {...register('dateOfBirth', { required: true, pattern: /^\d{4}-\d{2}-\d{2}$/ })}
          className={input}
        />
        {errors.dateOfBirth && <p className="mt-1 text-xs text-red-600">{t('requiredField')}</p>}
      </div>
      <div>
        <label className="block text-sm" htmlFor="pd-contact">{t('contactNumber')}</label>
        <input
          id="pd-contact"
          type="tel"
          dir="ltr"
          disabled={disabled}
          {...register('contactNumber', { required: true, validate: (v) => v.trim().length > 0 })}
          className={input}
        />
        {errors.contactNumber && <p className="mt-1 text-xs text-red-600">{t('requiredField')}</p>}
      </div>
      {!disabled && (
        <div className="sm:col-span-2">
          <button disabled={pending} className="rounded bg-brand-700 px-4 py-2 text-sm text-white disabled:opacity-50">
            {t('save')}
          </button>
        </div>
      )}
    </form>
  );
}

function Items({ items, render, empty }: { items: Row[]; render: (r: Row) => unknown[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="divide-y text-sm">
      {items.map((r, i) => (
        <li key={i} className="py-2">
          {render(r)
            .filter((x) => x !== undefined && x !== null && x !== '')
            .map(String)
            .join(' · ')}
        </li>
      ))}
    </ul>
  );
}

type FieldSpec = {
  name: string;
  label: string;
  type?: 'text' | 'date' | 'number' | 'select';
  options?: string[];
  required?: boolean;
  wide?: boolean;
  /** Worded descriptions get a multi-line box instead of a single-line input. */
  multiline?: boolean;
};

/** Generic "add one entry" form. Empty optional fields are dropped so the schema defaults apply. */
function AddEntry({
  fields,
  onAdd,
  pending,
  numeric = [],
  initial,
  submitLabel,
  onCancel,
}: {
  fields: FieldSpec[];
  onAdd: (entry: Row) => void;
  pending: boolean;
  numeric?: string[];
  /** Edit mode: pre-fill from an existing entry. The form is kept open after submit. */
  initial?: Row;
  submitLabel?: string;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const defaults = Object.fromEntries(
    fields.map((f) => {
      const raw = initial?.[f.name];
      // Date inputs need YYYY-MM-DD; stored dates may be full ISO timestamps.
      const text = raw === undefined || raw === null ? '' : String(raw);
      return [f.name, f.type === 'date' ? text.slice(0, 10) : text];
    }),
  );
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Record<string, string>>({ defaultValues: defaults });
  return (
    <form
      className="grid gap-3 rounded border bg-slate-50 p-3 sm:grid-cols-2"
      onSubmit={handleSubmit((v) => {
        const entry: Row = {};
        for (const [k, x] of Object.entries(v)) {
          if (x === '' || x === undefined) continue;
          entry[k] = numeric.includes(k) ? Number(x) : x;
        }
        onAdd(entry);
        if (!initial) reset();
      })}
    >
      {fields.map((f) => (
        <div key={f.name} className={f.wide ? 'sm:col-span-2' : ''}>
          <label className="block text-sm" htmlFor={`add-${f.name}`}>
            {t(f.label)}
            {f.required && ' *'}
          </label>
          {f.type === 'select' ? (
            <select id={`add-${f.name}`} {...register(f.name, { required: !!f.required })} className="mt-1 w-full rounded border px-2 py-1.5">
              <option value="">—</option>
              {f.options?.map((o) => (
                <option key={o} value={o}>{t(`opt_${o}`)}</option>
              ))}
            </select>
          ) : f.multiline ? (
            <textarea
              id={`add-${f.name}`}
              rows={5}
              {...register(f.name, { required: !!f.required })}
              className="mt-1 w-full rounded border px-2 py-1.5"
            />
          ) : (
            <input
              id={`add-${f.name}`}
              type={f.type ?? 'text'}
              step={f.type === 'number' ? 'any' : undefined}
              {...register(f.name, { required: !!f.required })}
              className="mt-1 w-full rounded border px-2 py-1.5"
            />
          )}
          {errors[f.name] && <p className="text-xs text-red-600">{t('requiredField')}</p>}
        </div>
      ))}
      <div className="sm:col-span-2">
        <div className="flex gap-2">
          <button disabled={pending} className="rounded bg-brand-700 px-4 py-2 text-sm text-white disabled:opacity-50">
            {submitLabel ?? t('add')}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className="rounded border px-4 py-2 text-sm">
              {t('cancel')}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

function MedicalHistoryForm({
  initial,
  disabled,
  onSave,
}: {
  initial: { chronicDiseases?: string; previousDiseases?: string; surgeries?: string };
  disabled: boolean;
  onSave: (v: { chronicDiseases?: string; previousDiseases?: string; surgeries?: string }) => void;
}) {
  const { t } = useTranslation();
  const { register, handleSubmit } = useForm({ defaultValues: initial });
  const area = (name: 'chronicDiseases' | 'previousDiseases' | 'surgeries', label: string) => (
    <div>
      <label className="block text-sm" htmlFor={`mh-${name}`}>{t(label)}</label>
      <textarea id={`mh-${name}`} rows={5} disabled={disabled} {...register(name)} className="mt-1 w-full rounded border px-2 py-1.5 disabled:bg-slate-50" />
    </div>
  );
  return (
    <form className="space-y-3" onSubmit={handleSubmit((v) => onSave(v))}>
      {area('chronicDiseases', 'chronicDiseases')}
      {area('previousDiseases', 'previousDiseases')}
      {area('surgeries', 'surgeries')}
      {!disabled && (
        <button className="rounded bg-brand-700 px-4 py-2 text-sm text-white">{t('save')}</button>
      )}
    </form>
  );
}

function LabTrendsPanel({ id }: { id: string }) {
  const { t } = useTranslation();
  const q = useQuery({
    queryKey: ['labs', id],
    queryFn: () => api.get<{ series: LabSeries[] }>(`/api/patients/${id}/lab-trends`),
  });
  return (
    <Panel title={t('ehrTab_labs')}>
      <div className="grid gap-6 md:grid-cols-3">
        {(q.data?.series ?? []).map((s) => (
          <div key={s.key}>
            <h4 className="font-semibold">{s.label} {s.unit && <span className="text-sm text-slate-500">({s.unit})</span>}</h4>
            <Sparkline points={s.points} />
            {s.points.length === 0 && <p className="text-sm text-slate-500">{t('noEntries')}</p>}
          </div>
        ))}
      </div>
    </Panel>
  );
}

/** Minimal dependency-free line chart. Points are already sorted oldest first. */
function Sparkline({ points }: { points: { date: string; value: number }[] }) {
  if (points.length === 0) return <div className="h-24 rounded bg-slate-50" />;
  const W = 240;
  const H = 96;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * (W - 8) + 4);
  const y = (v: number) => H - 8 - ((v - min) / span) * (H - 16);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" role="img">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} className="text-brand-700" />
      {points.map((p, i) => (
        <circle key={p.date + i} cx={x(i)} cy={y(p.value)} r={3} className="fill-brand-700">
          <title>{`${p.date}: ${p.value}`}</title>
        </circle>
      ))}
    </svg>
  );
}

function QrPanel({ id }: { id: string }) {
  const { t } = useTranslation();
  const gen = useMutation({
    mutationFn: () =>
      api.post<{ url: string; qrDataUrl: string; expiresAt: string }>(`/api/qr/patients/${id}`),
  });
  return (
    <Panel title={t('ehrTab_qr')}>
      <p className="text-sm text-slate-600">{t('qrHelp')}</p>
      <button
        onClick={() => gen.mutate()}
        disabled={gen.isPending}
        className="rounded bg-brand-700 px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {t('generateQr')}
      </button>
      {gen.isError && <p className="text-sm text-red-600">{(gen.error as Error).message}</p>}
      {gen.data && (
        <div className="flex flex-wrap items-start gap-6">
          <img src={gen.data.qrDataUrl} alt={t('patientQr')} className="h-48 w-48 rounded border bg-white p-2" />
          <div className="text-sm">
            <p>
              {t('qrExpires')}: {new Date(gen.data.expiresAt).toLocaleTimeString()}
            </p>
            <p className="mt-2 break-all text-slate-600" dir="ltr">{gen.data.url}</p>
          </div>
        </div>
      )}
    </Panel>
  );
}

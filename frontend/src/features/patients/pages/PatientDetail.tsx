import { useState, type ComponentProps, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';
import { ENCOUNTER_EDIT_WINDOW_MS, ageFromDateOfBirth } from '@aorta-iq/shared';
import { QrLanguageGenerate, type QrLang } from '../../../shared/components/QrLanguageGenerate';
import { PrescriptionShareQr } from '../../../shared/components/PrescriptionPrint';

type Row = Record<string, unknown>;

type PatientRecord = {
  id: string;
  patientId: string;
  name: string;
  gender: string;
  dateOfBirth: string;
  contactNumber: string;
  age: number | null;
  medicalHistory?: MedicalHistory;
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
  hospitalName?: string | null;
  doctorContactNumber?: string | null;
  drugAllergies?: string | null;
  notes?: string | null;
  /** Whether the prescription carries an electronic signature. */
  signed?: boolean;
  /** The viewing doctor wrote this prescription and nothing is dispensed yet. Set by the server. */
  canDelete?: boolean;
  /** The viewing doctor wrote this prescription: they may show its QR code. Set by the server. */
  canShare?: boolean;
  items: {
    drugName: string | null;
    /** Quantity prescribed. */
    amount: number;
    status: string;
    quantityDispensed: number;
    quantityRemaining: number;
    dispensedByName?: string | null;
    dispensedByPharmacistId?: string | null;
    dispensedByPharmacy?: string | null;
    dispenses?: { quantity: number; pharmacistName: string | null; pharmacistLicenseId: string | null; pharmacyName: string | null; ts: string }[];
  }[];
};

type MedicalHistory = {
  chronicDiseases?: string;
  previousDiseases?: string;
  surgeries?: string;
  savedAt?: string;
  recordedAt?: string;
};

type LabSeries = { key: string; label: string; unit: string | null; points: { date: string; value: number }[] };

// Seven flat tabs reduced to six. Summary is the landing view; allergies sit with medications,
// and lab trends sit with results, so each fact has one home.
const TABS = ['summary', 'visits', 'medications', 'results', 'profile', 'qr'] as const;
type Tab = (typeof TABS)[number];

const ENCOUNTER_FIELDS: FieldSpec[] = [
  { name: 'facilityName', label: 'hospitalName', required: true },
  { name: 'visitDate', label: 'visitDate', type: 'date', required: true },
  { name: 'symptoms', label: 'symptoms', multiline: true, wide: true },
  { name: 'diagnosis', label: 'diagnosis', multiline: true, wide: true },
  { name: 'treatment', label: 'treatment', multiline: true, wide: true },
  { name: 'clinicalNotes', label: 'clinicalNotes', multiline: true, wide: true },
  { name: 'followUp', label: 'followUp', multiline: true, wide: true },
];

export const ALLERGY_FIELDS: FieldSpec[] = [
  { name: 'type', label: 'allergyType', type: 'checkboxes', options: ['drug', 'other'], required: true },
  { name: 'substance', label: 'substance', required: true },
  { name: 'reaction', label: 'reaction', multiline: true, wide: true },
  { name: 'severity', label: 'severity', type: 'select', options: ['mild', 'moderate', 'severe'] },
];

// Name is optional, and every box is large: doctors may need room for full context.
const MEDICATION_FIELDS: FieldSpec[] = [
  { name: 'name', label: 'medicationName', multiline: true, wide: true },
  { name: 'dose', label: 'dose', multiline: true, wide: true },
  { name: 'frequency', label: 'frequency', multiline: true, wide: true },
  { name: 'startDate', label: 'startDate', type: 'date', wide: true },
  { name: 'notes', label: 'notes', multiline: true, wide: true },
];

const LAB_FIELDS: FieldSpec[] = [
  { name: 'facilityName', label: 'hospitalName', required: true },
  { name: 'testName', label: 'testName', required: true },
  { name: 'value', label: 'value', type: 'number' },
  { name: 'unit', label: 'unit' },
  { name: 'result', label: 'resultText' },
  { name: 'reportedAt', label: 'reportedAt', type: 'date', required: true },
];

const RADIOLOGY_FIELDS: FieldSpec[] = [
  { name: 'facilityName', label: 'hospitalName', required: true },
  { name: 'modality', label: 'modality', type: 'select', options: ['xray', 'ct', 'mri', 'ultrasound', 'other'], required: true },
  { name: 'bodyPart', label: 'bodyPart' },
  { name: 'report', label: 'report', multiline: true, wide: true },
  { name: 'reportedAt', label: 'reportedAt', type: 'date', required: true },
];

export default function PatientDetail() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const canWrite = user?.role === 'doctor';
  const [tab, setTab] = useState<Tab>('summary');

  const detail = useQuery({
    queryKey: ['patient', id],
    queryFn: () =>
      api.get<{ patient: PatientRecord; electronicPrescriptions: Prescription[] }>(`/api/patients/${id}`),
  });

  // Separate mutations: each form's Save and feedback is independent of the others.
  const patch = useSaveMutation(id); // clinical lists (encounters, allergies, medications, reports)
  const demoSave = useSaveMutation(id);
  const mhSave = useSaveMutation(id);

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
      <header className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{p.name}</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-4">
              <HeaderStat label={t('patientId')} value={<span dir="ltr">{p.patientId}</span>} />
              <HeaderStat label={t('age')} value={`${p.age ?? '—'} ${t('yearsShort')}`} />
              <HeaderStat label={t('gender')} value={p.gender ? t(`gender_${p.gender}`) : '—'} />
              <HeaderStat label={t('dateOfBirth')} value={<span dir="ltr">{p.dateOfBirth}</span>} />
            </dl>
          </div>
          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/prescriptions/new?patient=${p.id}`}
                className="rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                {t('writePrescription')}
              </Link>
              <button
                type="button"
                onClick={() => setTab('visits')}
                className="rounded-md border border-brand-700 px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                {t('addVisit')}
              </button>
            </div>
          ) : (
            <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{t('readOnlyRecord')}</p>
          )}
        </div>
      </header>

      <nav className="-mb-px flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
        {TABS.filter((k) => k !== 'qr' || canWrite).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition ${
              tab === k ? 'border-brand-700 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t(`ehrTab_${k}`)}
          </button>
        ))}
      </nav>

      {tab === 'summary' && <SummaryPanel p={p} rx={rx} onOpen={setTab} />}

      {tab === 'profile' && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title={t('editPatientDetails')}>
            <DemographicsForm
              initial={{ name: p.name, gender: p.gender, dateOfBirth: p.dateOfBirth, contactNumber: p.contactNumber }}
              disabled={!canWrite}
              save={demoSave}
            />
          </Panel>
          <Panel title={t('medicalHistory')}>
            <MedicalHistoryCard initial={p.medicalHistory ?? {}} canEdit={canWrite} save={mhSave} />
          </Panel>
        </div>
      )}

      {tab === 'visits' && (
        <div className="space-y-6">
          <SaveStatus mutation={patch} />
          <Panel title={t('ehrTab_visits')}>
            {canWrite && <AddEntryDisclosure fields={ENCOUNTER_FIELDS} pending={patch.isPending} onAdd={(v) => addTo('encounters', v)} />}
            <EditableItems
              canEdit={canWrite}
              items={p.encounters ?? []}
              fields={ENCOUNTER_FIELDS}
              empty={t('noEntries')}
              render={(e) => [e.facilityName, e.visitDate, e.diagnosis, e.symptoms]}
              lockReason={(e) => entryLockReason(e, { authorOnly: true, userId: user?.id })}
              pending={patch.isPending}
              onSave={(i, v) => updateAt('encounters', i, v)}
            />
          </Panel>
        </div>
      )}

      {tab === 'medications' && (
        <div className="space-y-6">
          <SaveStatus mutation={patch} />

          <Panel title={t('ehrTab_allergies')}>
            {canWrite && <AddEntryDisclosure fields={ALLERGY_FIELDS} pending={patch.isPending} onAdd={(v) => addTo('allergies', v)} />}
            <EditableItems canEdit={canWrite} items={p.allergies ?? []} fields={ALLERGY_FIELDS} empty={t('noEntries')} render={(a) => [a.substance, allergyKinds(a.type).map((k) => t(`opt_${k}`)).join(' + '), a.reaction, a.severity]} lockReason={(a) => entryLockReason(a)} pending={patch.isPending} onSave={(i, v) => updateAt('allergies', i, v)} />
          </Panel>

          <Panel title={t('currentMedications')}>
            {canWrite && <AddEntryDisclosure fields={MEDICATION_FIELDS} pending={patch.isPending} onAdd={(v) => addTo('currentMedications', v)} />}
            <EditableItems canEdit={canWrite} items={p.currentMedications ?? []} fields={MEDICATION_FIELDS} empty={t('noEntries')} render={(m) => [m.name, m.dose, m.frequency]} lockReason={(m) => entryLockReason(m)} pending={patch.isPending} onSave={(i, v) => updateAt('currentMedications', i, v)} />
          </Panel>

          <Panel title={t('electronicPrescriptions')}>
            <PrescriptionHistory prescriptions={rx} patientId={id} canWrite={canWrite} />
          </Panel>
        </div>
      )}

      {tab === 'results' && (
        <div className="space-y-6">
          <SaveStatus mutation={patch} />

          <Panel title={t('ehrTab_labs')}>
            <LabTrends id={id} />
          </Panel>

          <Panel title={t('labResults')}>
            {canWrite && <AddEntryDisclosure fields={LAB_FIELDS} numeric={['value']} pending={patch.isPending} onAdd={(v) => addTo('labTests', v)} />}
            <EditableItems canEdit={canWrite} items={p.labTests ?? []} fields={LAB_FIELDS} numeric={['value']} empty={t('noEntries')} render={(l) => [l.facilityName, l.testName, l.value ?? l.result, l.unit, l.reportedAt]} lockReason={(l) => entryLockReason(l)} pending={patch.isPending} onSave={(i, v) => updateAt('labTests', i, v)} />
          </Panel>

          <Panel title={t('radiology')}>
            {canWrite && <AddEntryDisclosure fields={RADIOLOGY_FIELDS} pending={patch.isPending} onAdd={(v) => addTo('radiology', v)} />}
            <EditableItems canEdit={canWrite} items={p.radiology ?? []} fields={RADIOLOGY_FIELDS} empty={t('noEntries')} render={(r) => [r.facilityName, r.modality, r.bodyPart, r.reportedAt]} lockReason={(r) => entryLockReason(r)} pending={patch.isPending} onSave={(i, v) => updateAt('radiology', i, v)} />
          </Panel>

          <Panel title={t('documents')}>
            <DocumentsSection
              documents={p.documents ?? []}
              canWrite={canWrite}
              pending={patch.isPending}
              onAdd={(entry) => addTo('documents', entry)}
            />
          </Panel>
        </div>
      )}

      {tab === 'qr' && canWrite && <QrPanel id={id} />}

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
        <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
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

/** Why a prescription delete was refused, as a sentence. Anything unexpected gets the generic save error. */
function deleteErrorKey(err: unknown): string {
  const code = err instanceof ApiError ? err.code : '';
  if (code === 'window_closed') return 'deleteWindowClosed';
  if (code === 'already_dispensed') return 'deleteDispensed';
  return 'saveFailed';
}

/** One labelled prescription field. Same fields the old Find Patient card showed. */
function RxDetail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="whitespace-pre-wrap break-words text-slate-900">{value}</dd>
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
function PrescriptionHistory({
  prescriptions,
  patientId,
  canWrite,
}: {
  prescriptions: Prescription[];
  patientId: string;
  canWrite: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  // Delete is a two-step action on each card. The server allows it only for the prescribing doctor,
  // and only before anything is dispensed; `canDelete` mirrors the first rule so the button only appears when it can work.
  const [confirmId, setConfirmId] = useState<string | null>(null);
  // The prescription whose QR code is open (one at a time).
  const [qrId, setQrId] = useState<string | null>(null);
  const deleteRx = useMutation({
    mutationFn: (rxId: string) => api.del(`/api/prescriptions/${rxId}`),
    onSuccess: () => {
      setConfirmId(null);
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
    },
  });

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

      <ul className="space-y-3">
        {prescriptions.map((r) => {
          const given = r.items.filter((i) => i.status === 'given').length;
          const qrOpen = qrId === r.id;
          return (
            <li key={r.id} className={`rounded-lg border border-slate-200 p-4 ${r.status === 'cancelled' ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span dir="ltr" className="font-mono font-semibold text-slate-900">{r.prescriptionCode ?? r.id.slice(0, 8)}</span>
                  <span className="text-slate-500">· {new Date(r.issuedAt).toLocaleDateString()}</span>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${RX_BADGE[r.status] ?? 'bg-slate-100 text-slate-600'}`}>
                  {t(`rxStatus_${r.status}`)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>{r.doctorFullName ?? ''}</span>
                {r.status !== 'cancelled' && r.items.length > 0 && (
                  <span>{t('rxGivenCount', { given, total: r.items.length })}</span>
                )}
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {r.hospitalName && <RxDetail label={t('hospitalName')} value={r.hospitalName} />}
                {r.doctorContactNumber && <RxDetail label={t('doctorContact')} value={<span dir="ltr">{r.doctorContactNumber}</span>} />}
                {r.drugAllergies && <RxDetail label={t('drugAllergies')} value={r.drugAllergies} />}
                {r.notes && <RxDetail label={t('notes')} value={r.notes} />}
                <RxDetail label={t('signature')} value={r.signed ? `✓ ${t('signed')}` : t('notSigned')} />
              </dl>
              <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100 text-sm">
                {r.items.map((i, idx) => (
                  <li key={idx} className="py-2 text-slate-700">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-900">{i.drugName ?? '—'}</span>
                      <span className="text-slate-500">
                        {t('rxQtyPrescribed')} <bdi dir="ltr">{i.amount}</bdi> · {t('rxQtyDispensed')} <bdi dir="ltr">{i.quantityDispensed}</bdi> · {t('rxQtyRemaining')}{' '}
                        <bdi dir="ltr">{i.quantityRemaining}</bdi>
                      </span>
                      <span className={`text-xs ${i.status === 'given' ? 'font-medium text-brand-700' : 'text-slate-400'}`}>
                        {i.status === 'given' ? t('rxItemGiven') : i.quantityDispensed > 0 ? t('rxItemPartly') : t('rxItemPending')}
                      </span>
                    </div>
                    {i.dispenses && i.dispenses.length > 0 && (
                      <ul className="ms-4 mt-1 space-y-0.5 text-xs text-slate-500">
                        {i.dispenses.map((d, di) => (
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
                  </li>
                ))}
              </ul>

              {canWrite && r.canShare && r.status !== 'cancelled' && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    aria-expanded={qrOpen}
                    onClick={() => setQrId(qrOpen ? null : r.id)}
                    className="rounded border px-3 py-1 text-sm hover:bg-slate-50"
                  >
                    {qrOpen ? t('rxHideQr') : t('rxShowQr')}
                  </button>
                  {qrOpen && <PrescriptionShareQr id={r.id} />}
                </div>
              )}

              {canWrite && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => navigate(`/prescriptions/new?patient=${patientId}&copy=${r.id}`)}
                    className="rounded border px-3 py-1 text-sm hover:bg-slate-50"
                  >
                    {t('renew')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/prescriptions/new?revise=${r.id}&patient=${patientId}`)}
                    className="rounded border px-3 py-1 text-sm hover:bg-slate-50"
                  >
                    {t('updateRx')}
                  </button>
                  {r.canDelete &&
                    (confirmId === r.id ? (
                      <span className="flex flex-wrap items-center gap-2 rounded border border-red-200 bg-red-50 px-3 py-1 text-sm">
                        <span className="text-red-700">{t('confirmDeleteRx')}</span>
                        <button
                          type="button"
                          disabled={deleteRx.isPending}
                          onClick={() => deleteRx.mutate(r.id)}
                          className="rounded bg-red-600 px-3 py-1 text-white disabled:opacity-50"
                        >
                          {t('yesDelete')}
                        </button>
                        <button type="button" onClick={() => setConfirmId(null)} className="rounded border px-3 py-1">
                          {t('cancel')}
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(r.id)}
                        className="rounded border border-red-200 px-3 py-1 text-sm text-red-600 hover:bg-red-50"
                      >
                        {t('deleteRx')}
                      </button>
                    ))}
                  {deleteRx.isError && confirmId === r.id && (
                    <p role="alert" className="w-full text-sm text-red-600">
                      {t(deleteErrorKey(deleteRx.error))}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const byDateDesc = (key: string) => (a: Row, b: Row) => String(b[key] ?? '').localeCompare(String(a[key] ?? ''));
const text = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/**
 * The first screen of the chart. It shows only the latest item from each section, so a doctor can
 * read the patient in one glance. Every card links to its full section; nothing is shown in full here.
 */
function SummaryPanel({
  p,
  rx,
  onOpen,
}: {
  p: PatientRecord;
  rx: Prescription[];
  onOpen: (tab: Tab) => void;
}) {
  const { t } = useTranslation();
  const allergies = p.allergies ?? [];
  const meds = p.currentMedications ?? [];
  const lastVisit = [...(p.encounters ?? [])].sort(byDateDesc('visitDate'))[0];
  const latestLabs = [...(p.labTests ?? [])].sort(byDateDesc('reportedAt')).slice(0, 3);
  const openRx = rx.filter((r) => r.status === 'active' || r.status === 'partial');
  const chronic = text(p.medicalHistory?.chronicDiseases).trim();

  return (
    <div className="space-y-6">
      {allergies.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-red-800">{t('ehrTab_allergies')}</h3>
            <button type="button" onClick={() => onOpen('medications')} className="text-sm font-medium text-brand-700 hover:underline">
              {t('viewAll')}
            </button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {allergies.map((a, i) => (
              <li key={i} className="rounded-full bg-white px-3 py-1 text-sm font-medium text-red-800 ring-1 ring-red-200">
                {text(a.substance) || t('noEntries')}
                {a.severity ? <span className="ms-2 font-normal text-red-600">{text(a.severity)}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-sm text-slate-500">{t('noAllergies')}</p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <SummaryCard title={t('lastVisit')} action={{ label: t('viewAll'), onClick: () => onOpen('visits') }}>
          {lastVisit ? (
            <div className="space-y-1 text-sm">
              <p className="font-medium text-slate-900">
                <span dir="ltr">{text(lastVisit.visitDate)}</span> · {text(lastVisit.facilityName)}
              </p>
              {text(lastVisit.diagnosis) && <p className="line-clamp-3 whitespace-pre-wrap text-slate-700">{text(lastVisit.diagnosis)}</p>}
            </div>
          ) : (
            <p className="text-sm text-slate-500">{t('noEntries')}</p>
          )}
        </SummaryCard>

        <SummaryCard title={t('currentMedications')} action={{ label: t('viewAll'), onClick: () => onOpen('medications') }}>
          {meds.length > 0 ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {meds.slice(0, 5).map((m, i) => (
                <li key={i} className="py-2">
                  <span className="font-medium text-slate-900">{text(m.name) || '—'}</span>
                  {[text(m.dose), text(m.frequency)].some(Boolean) && (
                    <span className="text-slate-500"> · {[text(m.dose), text(m.frequency)].filter(Boolean).join(' · ')}</span>
                  )}
                </li>
              ))}
              {meds.length > 5 && <li className="py-2 text-xs text-slate-500">+{meds.length - 5}</li>}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">{t('noEntries')}</p>
          )}
        </SummaryCard>

        <SummaryCard title={t('activePrescriptions')} action={{ label: t('viewAll'), onClick: () => onOpen('medications') }}>
          {openRx.length > 0 ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {openRx.slice(0, 3).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span dir="ltr" className="font-mono font-medium text-slate-900">{r.prescriptionCode ?? r.id.slice(0, 8)}</span>
                    <span className="text-slate-500"> · {new Date(r.issuedAt).toLocaleDateString()}</span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${RX_BADGE[r.status] ?? ''}`}>
                    {t(`rxStatus_${r.status}`)}
                  </span>
                </li>
              ))}
              {openRx.length > 3 && <li className="py-2 text-xs text-slate-500">+{openRx.length - 3}</li>}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">{t('noEntries')}</p>
          )}
        </SummaryCard>

        <SummaryCard title={t('latestResults')} action={{ label: t('viewAll'), onClick: () => onOpen('results') }}>
          {latestLabs.length > 0 ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {latestLabs.map((l, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2">
                  <span className="font-medium text-slate-900">{text(l.testName) || '—'}</span>
                  <span className="text-slate-700">
                    {text(l.value ?? l.result)} {text(l.unit)}
                    <span className="ms-2 text-xs text-slate-500" dir="ltr">{text(l.reportedAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">{t('noEntries')}</p>
          )}
        </SummaryCard>

        {chronic && (
          <SummaryCard title={t('chronicDiseases')} action={{ label: t('viewAll'), onClick: () => onOpen('profile') }}>
            <p className="whitespace-pre-wrap text-sm text-slate-700">{chronic}</p>
          </SummaryCard>
        )}
      </div>
    </div>
  );
}

/** A summary card with one link to its full section. Used only by SummaryPanel. */
function SummaryCard({
  title,
  action,
  children,
}: {
  title: string;
  action: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <button type="button" onClick={action.onClick} className="shrink-0 text-sm font-medium text-brand-700 hover:underline">
          {action.label}
        </button>
      </div>
      {children}
    </section>
  );
}

/** One clinical section: a card with a title rule underneath. */
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}

function HeaderStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{value || '—'}</dd>
    </div>
  );
}

/** "+ Add" button that reveals the entry form, so long lists stay readable until a doctor needs the form. */
function AddEntryDisclosure(props: ComponentProps<typeof AddEntry>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md border border-brand-700 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
        >
          + {t('add')}
        </button>
      </div>
    );
  }
  return <AddEntry {...props} onCancel={() => setOpen(false)} />;
}

/** True while an entry can still be corrected: 24 hours after it was first saved. */
function withinEditWindow(recordedAt: unknown, now = Date.now()): boolean {
  // TEMPORARY (pre-launch data clean-up): entries saved before timestamps are open. Remove before go-live.
  if (typeof recordedAt !== 'string') return true;
  const at = Date.parse(recordedAt);
  return !Number.isNaN(at) && now - at < ENCOUNTER_EDIT_WINDOW_MS;
}

const isPresent = (v: unknown) => v !== undefined && v !== null && v !== '';

/**
 * A list of clinical entries shown as cards. Only one card is open at a time; the others collapse.
 * Entries can be edited in place where `isEditable` allows. There is deliberately no delete control.
 */
function EditableItems({
  items,
  render,
  empty,
  canEdit,
  lockReason,
  fields,
  numeric,
  pending,
  onSave,
}: {
  items: Row[];
  render: (r: Row) => unknown[];
  empty: string;
  canEdit: boolean;
  /** Per-entry editing rule: returns why the entry is locked, or null when it can be edited. */
  lockReason?: (r: Row) => EntryLock;
  fields: FieldSpec[];
  numeric?: string[];
  pending: boolean;
  onSave: (index: number, entry: Row) => void;
}) {
  const { t } = useTranslation();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  if (items.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;

  // Known fields first, in form order; any other stored field afterwards so nothing is hidden.
  const labelFor = (key: string) => {
    const spec = fields.find((f) => f.name === key);
    return spec ? t(spec.label) : key;
  };
  const orderedKeys = (r: Row) => {
    const hidden = ['recordedAt', 'recordedBy']; // recordedAt is shown in the window line; recordedBy is internal
    const known = fields.map((f) => f.name).filter((k) => !hidden.includes(k) && isPresent(r[k]));
    const extra = Object.keys(r).filter((k) => !hidden.includes(k) && !fields.some((f) => f.name === k) && isPresent(r[k]));
    return [...known, ...extra];
  };
  const valueText = (v: unknown) => (typeof v === 'object' ? JSON.stringify(v) : String(v));

  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
      {items.map((r, i) => {
        const open = openIndex === i;
        const summary = render(r).filter(isPresent).map(String).join(' · ');
        const lock = lockReason ? lockReason(r) : null;
        const editable = canEdit && !lock;
        return (
          <li key={i}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => {
                setOpenIndex(open ? null : i);
                setEditing(null);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-start hover:bg-slate-50"
            >
              <span className="min-w-0 break-words text-sm">{summary || t('noEntries')}</span>
              <span className="shrink-0 text-xs text-brand-700">{open ? t('hideDetails') : t('showDetails')}</span>
            </button>

            {open && (
              <div className="space-y-3 border-t px-4 py-4">
                {editing === i ? (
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
                    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                      {orderedKeys(r).map((k) => (
                        <div key={k} className={typeof r[k] === 'string' && String(r[k]).length > 80 ? 'sm:col-span-2' : ''}>
                          <dt className="text-xs text-slate-500">{labelFor(k)}</dt>
                          <dd className="whitespace-pre-wrap break-words text-slate-900">{valueText(r[k])}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="text-xs text-slate-500">
                      {typeof r.recordedAt === 'string'
                        ? `${t('recordedOn')}: ${new Date(r.recordedAt).toLocaleString()} · ${t('editableUntil')}: ${new Date(
                            Date.parse(r.recordedAt) + ENCOUNTER_EDIT_WINDOW_MS,
                          ).toLocaleString()}`
                        : t('legacyEntry')}
                    </div>
                    {canEdit &&
                      (editable ? (
                        <button
                          type="button"
                          onClick={() => setEditing(i)}
                          className="rounded border px-3 py-1 text-sm text-brand-700 hover:bg-slate-50"
                        >
                          {t('edit')}
                        </button>
                      ) : (
                        <p className="text-xs text-slate-500">{t(lock === 'author' ? 'visitAuthorOnly' : 'editWindowClosed')}</p>
                      ))}
                  </>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Why an EHR entry cannot be edited: its 24-hour window has closed, or another doctor wrote it. */
type EntryLock = 'window' | 'author' | null;

/**
 * Editing rule for one EHR entry. Entries saved before stamps existed are locked. Visits are
 * also locked unless the current doctor is the one who saved them.
 */
function entryLockReason(r: Row, opts: { authorOnly?: boolean; userId?: string } = {}): EntryLock {
  if (!withinEditWindow(r.recordedAt)) return 'window';
  // Visits saved before authors were recorded have no author: open for now (see withinEditWindow).
  if (opts.authorOnly && r.recordedBy && r.recordedBy !== opts.userId) return 'author';
  return null;
}

/** Maps an API error to a translation key, so the user sees a sentence instead of a code. */
function saveErrorKey(err: unknown): string {
  const code = err instanceof ApiError ? err.code : '';
  return ['validation_failed', 'entries_cannot_be_removed', 'facility_required', 'edit_window_closed', 'not_entry_author'].includes(code)
    ? code
    : 'saveFailed';
}

/** Save mutation for the patient record (PATCH). Each form gets its own instance. */
function useSaveMutation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Row) => api.patch<{ patient: PatientRecord }>(`/api/patients/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patient', id] });
      qc.invalidateQueries({ queryKey: ['labs', id] });
    },
  });
}
type SaveMutation = ReturnType<typeof useSaveMutation>;

/** Visible confirmation or error after a save. Stays until the next save. */
function SaveStatus({
  mutation,
  savedText,
}: {
  mutation: Pick<SaveMutation, 'isPending' | 'isSuccess' | 'isError' | 'error'>;
  savedText?: string;
}) {
  const { t } = useTranslation();
  if (mutation.isPending) return <p className="text-sm text-slate-500">{t('saving')}</p>;
  if (mutation.isError) {
    return (
      <p role="alert" className="text-sm text-red-600">
        {t(saveErrorKey(mutation.error))}
      </p>
    );
  }
  if (mutation.isSuccess) {
    return (
      <p role="status" className="text-sm font-medium text-green-700">
        ✓ {savedText ?? t('savedConfirm')}
      </p>
    );
  }
  return null;
}

/** Patient demographics (name, gender, date of birth, contact). */
function DemographicsForm({
  initial,
  disabled,
  save,
}: {
  initial: { name: string; gender: string; dateOfBirth: string; contactNumber: string };
  disabled: boolean;
  save: SaveMutation;
}) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({ defaultValues: initial });
  const input = 'mt-1 w-full rounded border px-2 py-1.5 disabled:bg-slate-50';
  // Live age preview: recomputed as the date of birth is typed, before saving.
  const dobValue = watch('dateOfBirth');
  const liveAge = ageFromDateOfBirth(dobValue);
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={handleSubmit((v) =>
        // Send trimmed values; the server requires a date of birth and a contact number.
        save.mutate({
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
          {...register('dateOfBirth', {
            required: true,
            pattern: /^\d{4}-\d{2}-\d{2}$/,
            validate: (v) => ageFromDateOfBirth(v) !== null,
          })}
          className={input}
        />
        {errors.dateOfBirth?.type === 'required' && <p className="mt-1 text-xs text-red-600">{t('requiredField')}</p>}
        {errors.dateOfBirth && errors.dateOfBirth.type !== 'required' && (
          <p className="mt-1 text-xs text-red-600">{t('dobInvalid')}</p>
        )}
        {!errors.dateOfBirth && (
          <p className="mt-1 text-xs text-slate-500">
            {t('age')}: <span className="font-medium text-slate-700">{liveAge !== null ? `${liveAge} ${t('yearsShort')}` : '—'}</span>
          </p>
        )}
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
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button disabled={save.isPending} className="rounded bg-brand-700 px-4 py-2 text-sm text-white disabled:opacity-50">
            {t('save')}
          </button>
          <SaveStatus mutation={save} />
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

/** Allergy kinds stored on an entry: a list (one or both), or a single string saved by older versions. */
function allergyKinds(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  return typeof v === 'string' && v ? [v] : [];
}

type FieldSpec = {
  name: string;
  label: string;
  /** 'checkboxes': pick one or more options; the value is a list. */
  type?: 'text' | 'date' | 'number' | 'select' | 'checkboxes';
  options?: string[];
  required?: boolean;
  wide?: boolean;
  /** Worded descriptions get a multi-line box instead of a single-line input. */
  multiline?: boolean;
};

/** Generic "add one entry" form. Empty optional fields are dropped so the schema defaults apply. */
export function AddEntry({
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
      if (f.type === 'checkboxes') return [f.name, allergyKinds(raw)];
      // Date inputs need YYYY-MM-DD; stored dates may be full ISO timestamps.
      const text = raw === undefined || raw === null ? '' : String(raw);
      return [f.name, f.type === 'date' ? text.slice(0, 10) : text];
    }),
  );
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Record<string, string | string[]>>({ defaultValues: defaults });
  // Checkbox groups: the form library cannot flag an empty group, so the required check is kept here.
  const [emptyGroup, setEmptyGroup] = useState<string | null>(null);
  return (
    <form
      className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
      onSubmit={handleSubmit((v) => {
        const missing = fields.find((f) => {
          const value = v[f.name];
          return f.type === 'checkboxes' && f.required && (!Array.isArray(value) || value.length === 0);
        });
        if (missing) {
          setEmptyGroup(missing.name);
          return;
        }
        setEmptyGroup(null);
        const entry: Row = {};
        for (const [k, x] of Object.entries(v)) {
          if (Array.isArray(x)) {
            if (x.length > 0) entry[k] = x;
            continue;
          }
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
          {f.type === 'checkboxes' ? (
            <fieldset className="mt-1 flex flex-wrap gap-x-5 gap-y-2" aria-describedby={f.name === 'type' ? `add-${f.name}-hint` : undefined}>
              <legend className="sr-only">{t(f.label)}</legend>
              {f.options?.map((o) => (
                <label key={o} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" value={o} {...register(f.name)} className="h-4 w-4 rounded border-slate-300" />
                  {t(`opt_${o}`)}
                </label>
              ))}
              {f.name === 'type' && (
                <p id={`add-${f.name}-hint`} className="w-full text-xs text-slate-500">{t('allergyTypeHint')}</p>
              )}
            </fieldset>
          ) : f.type === 'select' ? (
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
          {emptyGroup === f.name && <p className="text-xs text-red-600">{t('requiredField')}</p>}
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

const MEDICAL_HISTORY_FIELDS = [
  { name: 'chronicDiseases', label: 'chronicDiseases' },
  { name: 'previousDiseases', label: 'previousDiseases' },
  { name: 'surgeries', label: 'surgeries' },
] as const;

/**
 * Medical history as a card. Shows the saved text with an Edit button; the form only appears
 * while editing, and closes on a successful save.
 */
function MedicalHistoryCard({ initial, canEdit, save }: { initial: MedicalHistory; canEdit: boolean; save: SaveMutation }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const savedAt = initial.savedAt ? new Date(initial.savedAt).toLocaleString() : null;
  const hasContent = MEDICAL_HISTORY_FIELDS.some((f) => (initial[f.name] ?? '').trim().length > 0);
  // Mirrors the server: a card with a first-save stamp is editable for 24 hours. Empty cards stay open.
  // Content saved before timestamps existed is locked.
  const editable = canEdit && withinEditWindow(initial.recordedAt);
  const recordedAt = initial.recordedAt ? new Date(initial.recordedAt) : null;

  return (
    <div className="space-y-3">
      {editing ? (
        <MedicalHistoryEditor initial={initial} save={save} onCancel={() => setEditing(false)} />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <dl className="space-y-3 text-sm">
            {MEDICAL_HISTORY_FIELDS.map((f) => (
              <div key={f.name}>
                <dt className="text-xs text-slate-500">{t(f.label)}</dt>
                <dd className="whitespace-pre-wrap break-words text-slate-900">{initial[f.name] || '—'}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs text-slate-500">
            <span>
              {savedAt ? `${t('lastSaved')}: ${savedAt}` : t('notSavedYet')}
              {recordedAt && (
                <>
                  {' · '}
                  {t('recordedOn')}: {recordedAt.toLocaleString()} · {t('editableUntil')}:{' '}
                  {new Date(recordedAt.getTime() + ENCOUNTER_EDIT_WINDOW_MS).toLocaleString()}
                </>
              )}
            </span>
            {editable ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded border px-3 py-1 text-sm text-brand-700 hover:bg-slate-50"
              >
                {t('edit')}
              </button>
            ) : (
              canEdit && hasContent && <span className="text-slate-500">{t('editWindowClosed')}</span>
            )}
          </div>
        </div>
      )}
      {!editing && <SaveStatus mutation={save} />}
    </div>
  );
}

function MedicalHistoryEditor({
  initial,
  save,
  onCancel,
}: {
  initial: MedicalHistory;
  save: SaveMutation;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { register, handleSubmit } = useForm({
    defaultValues: {
      chronicDiseases: initial.chronicDiseases ?? '',
      previousDiseases: initial.previousDiseases ?? '',
      surgeries: initial.surgeries ?? '',
    },
  });
  return (
    <form
      className="space-y-3 rounded-lg border bg-white p-4"
      onSubmit={handleSubmit((v) =>
        // The server stamps savedAt itself; only the three text fields are sent.
        save.mutate(
          {
            medicalHistory: {
              chronicDiseases: v.chronicDiseases,
              previousDiseases: v.previousDiseases,
              surgeries: v.surgeries,
            },
          },
          { onSuccess: onCancel },
        ),
      )}
    >
      {MEDICAL_HISTORY_FIELDS.map((f) => (
        <div key={f.name}>
          <label className="block text-sm" htmlFor={`mh-${f.name}`}>{t(f.label)}</label>
          <textarea
            id={`mh-${f.name}`}
            rows={4}
            {...register(f.name)}
            className="mt-1 w-full rounded border px-2 py-1.5"
          />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={save.isPending} className="rounded bg-brand-700 px-4 py-2 text-sm text-white disabled:opacity-50">
          {t('save')}
        </button>
        <button type="button" onClick={onCancel} className="rounded border px-4 py-2 text-sm">
          {t('cancel')}
        </button>
        <SaveStatus mutation={save} />
      </div>
    </form>
  );
}

/** Lab trend sparklines. Lives inside the Results tab, above the full lab list. */
function LabTrends({ id }: { id: string }) {
  const { t } = useTranslation();
  const q = useQuery({
    queryKey: ['labs', id],
    queryFn: () => api.get<{ series: LabSeries[] }>(`/api/patients/${id}/lab-trends`),
  });
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {(q.data?.series ?? []).map((s) => (
        <div key={s.key} className="rounded-lg border border-slate-200 p-4">
          <h4 className="font-semibold">{s.label} {s.unit && <span className="text-sm text-slate-500">({s.unit})</span>}</h4>
          <Sparkline points={s.points} />
          {s.points.length === 0 && <p className="text-sm text-slate-500">{t('noEntries')}</p>}
        </div>
      ))}
    </div>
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
    mutationFn: (lang: QrLang) =>
      api.post<{ url: string; qrDataUrl: string; expiresAt: string }>(`/api/qr/patients/${id}`, { lang }),
  });
  return (
    <Panel title={t('ehrTab_qr')}>
      <p className="text-sm text-slate-600">{t('qrHelp')}</p>
      <QrLanguageGenerate pending={gen.isPending} onGenerate={(lang) => gen.mutate(lang)} />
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

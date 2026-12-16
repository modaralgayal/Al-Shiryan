import { conflict } from '../../core/errors';
import { db } from '../../db/client';
import { patients, prescriptions, type PatientSections } from '../../db/schema';
import { eq, ilike, or, and, isNull, desc } from 'drizzle-orm';
import { audit } from '../../services/auditLog';
import {
  ageFromDateOfBirth,
  ENCOUNTER_EDIT_WINDOW_MS,
  ehrSectionsSchema,
  type PatientCreate,
  type PatientUpdate,
  type Patient,
} from '@aorta-iq/shared';
import { makePatientCode } from './codes';

/** Safety stop for the duplicate loop. With ~1.4e8 IDs, hitting this means something is wrong. */
const MAX_PATIENT_CODE_ATTEMPTS = 1000;

type PatientRow = typeof patients.$inferSelect;

/** Keys of the clinical sections that live in the JSONB `sections` column. */
const SECTION_KEYS = [
  'medicalHistory',
  'encounters',
  'allergies',
  'currentMedications',
  'labTests',
  'radiology',
  'documents',
] as const;

function extractSections(input: Partial<PatientCreate>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of SECTION_KEYS) {
    if (input[k] !== undefined) out[k] = input[k];
  }
  return out;
}

/** Parses stored sections, falling back to empty defaults for unexpected data. */
function readSections(raw: PatientSections | null | undefined): PatientSections {
  const parsed = ehrSectionsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : ehrSectionsSchema.parse({});
}

/** Public API shape of a patient record. `age` is derived from the date of birth. */
export function toPatientView(row: PatientRow): Patient {
  return {
    id: row.id,
    patientId: row.patientId,
    name: row.name,
    gender: row.gender as Patient['gender'],
    dateOfBirth: row.dateOfBirth ?? '',
    contactNumber: row.contactNumber ?? '',
    age: ageFromDateOfBirth(row.dateOfBirth),
    ...readSections(row.sections),
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
  };
}

/** Compact row for search results and the patient list (no clinical sections). */
function toPatientSummary(row: Pick<PatientRow, 'id' | 'patientId' | 'name' | 'gender' | 'dateOfBirth' | 'contactNumber'>) {
  return {
    id: row.id,
    patientId: row.patientId,
    name: row.name,
    gender: row.gender,
    dateOfBirth: row.dateOfBirth ?? '',
    contactNumber: row.contactNumber ?? '',
    age: ageFromDateOfBirth(row.dateOfBirth),
  };
}

/**
 * Assigns a Patient ID Number that is not already in use. Generates a candidate, checks the
 * database, and keeps generating until it finds one that is free.
 */
export async function assignPatientCode(): Promise<string> {
  let code = makePatientCode();
  let attempts = 1;
  let [taken] = await db.select({ id: patients.id }).from(patients).where(eq(patients.patientId, code)).limit(1);
  while (taken) {
    if (++attempts > MAX_PATIENT_CODE_ATTEMPTS) {
      throw Object.assign(new Error('patient_code_exhausted'), { statusCode: 500 });
    }
    code = makePatientCode();
    [taken] = await db.select({ id: patients.id }).from(patients).where(eq(patients.patientId, code)).limit(1);
  }
  return code;
}

export async function createPatient(input: PatientCreate, createdBy: string): Promise<Patient> {
  const patientCode = await assignPatientCode();
  const sections = readSections(extractSections(input) as PatientSections);
  const [row] = await db
    .insert(patients)
    .values({
      patientId: patientCode,
      name: input.name,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      contactNumber: input.contactNumber,
      sections,
      createdBy,
    })
    .returning();
  if (!row) throw Object.assign(new Error('insert_failed'), { statusCode: 500 });
  await audit(createdBy, 'patient_create', 'patients', row.id, { patientId: row.patientId });
  return toPatientView(row);
}

/** Escapes LIKE wildcards so user search text is matched literally. */
function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listPatients(opts: { q?: string; limit?: number; offset?: number } = {}) {
  const conds = [isNull(patients.deletedAt)];
  if (opts.q) {
    const pattern = `%${escapeLike(opts.q)}%`;
    // Search by name OR Patient ID Number. Never by national ID (no longer stored).
    conds.push(or(ilike(patients.name, pattern), ilike(patients.patientId, pattern))!);
  }
  const rows = await db
    .select({
      id: patients.id,
      patientId: patients.patientId,
      name: patients.name,
      gender: patients.gender,
      dateOfBirth: patients.dateOfBirth,
      contactNumber: patients.contactNumber,
    })
    .from(patients)
    .where(and(...conds))
    .orderBy(desc(patients.createdAt))
    .limit(opts.limit ?? 50)
    .offset(opts.offset ?? 0);
  return rows.map(toPatientSummary);
}

export async function getPatientRow(id: string): Promise<PatientRow | undefined> {
  const [row] = await db
    .select()
    .from(patients)
    .where(and(eq(patients.id, id), isNull(patients.deletedAt)))
    .limit(1);
  return row;
}

/** Clinical entry lists. Doctors may edit these but never remove entries (visits, prescriptions, etc.). */
const APPEND_ONLY_SECTIONS = ['encounters', 'allergies', 'currentMedications', 'labTests', 'radiology', 'documents'] as const;

/** Stable JSON (sorted keys) so two entries can be compared regardless of key order. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.keys(v as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((o, k) => ((o[k] = (v as Record<string, unknown>)[k]), o), {});
    }
    return v;
  });
}

/** Server-owned fields are ignored when deciding whether an entry was changed. */
function withoutServerFields(entry: Record<string, unknown>): Record<string, unknown> {
  const { recordedAt: _recordedAt, recordedBy: _recordedBy, ...rest } = entry;
  return rest;
}

/** The card's save time is server-owned too; it is not part of the content being compared. */
function withoutSavedAt(entry: Record<string, unknown>): Record<string, unknown> {
  const { savedAt: _savedAt, ...rest } = entry;
  return rest;
}

/** A visit may be corrected only within the edit window after it was first saved. */
function editWindowOpen(recordedAt: string | undefined, now: Date): boolean {
  if (!recordedAt) return false; // saved before timestamps existed: treated as closed
  const saved = Date.parse(recordedAt);
  return !Number.isNaN(saved) && now.getTime() - saved < ENCOUNTER_EDIT_WINDOW_MS;
}

/** New or changed entries must name the hospital / clinic / pharmacy they came from. */
function requireFacility(section: string, incoming: Record<string, unknown>[], prior: Record<string, unknown>[]) {
  incoming.forEach((entry, i) => {
    const old = prior[i];
    const changed = !old || canonical(withoutServerFields(entry)) !== canonical(withoutServerFields(old));
    const facility = typeof entry.facilityName === 'string' ? entry.facilityName.trim() : '';
    if (changed && facility.length === 0) {
      throw Object.assign(new Error(`${section}_facility_required`), { statusCode: 400 });
    }
  });
}

/**
 * Stamps a list of EHR entries. A new entry is stamped now. An existing entry keeps its original
 * stamps whatever the client sent. A changed entry is refused once its 24-hour window has closed
 * (entries saved before stamps existed are treated as closed). Visits also need the same author.
 */
function stampEntries(
  section: string,
  incoming: Record<string, unknown>[],
  prior: Record<string, unknown>[],
  opts: { nowIso: string; now: Date; actorId: string; authorOnly?: boolean },
): Record<string, unknown>[] {
  return incoming.map((entry, i) => {
    const body = withoutServerFields(entry);
    const old = prior[i];
    if (!old) {
      return { ...body, recordedAt: opts.nowIso, ...(opts.authorOnly ? { recordedBy: opts.actorId } : {}) };
    }
    const changed = canonical(body) !== canonical(withoutServerFields(old));
    // Entries saved before stamps existed have no window and no author, so they stay open.
    // TEMPORARY (pre-launch data clean-up): remove this exception before go-live.
    const legacy = typeof old.recordedAt !== 'string';
    if (changed && !legacy && !editWindowOpen(old.recordedAt as string, opts.now)) conflict('edit_window_closed');
    if (changed && opts.authorOnly && typeof old.recordedBy === 'string' && old.recordedBy !== opts.actorId) {
      conflict('not_entry_author');
    }
    return {
      ...body,
      recordedAt: old.recordedAt,
      ...(typeof old.recordedBy === 'string' ? { recordedBy: old.recordedBy } : {}),
    };
  });
}

export async function updatePatient(id: string, input: PatientUpdate, actorId: string): Promise<Patient | null> {
  const existing = await getPatientRow(id);
  if (!existing) return null;
  const before = readSections(existing.sections);
  for (const k of APPEND_ONLY_SECTIONS) {
    const incoming = input[k];
    if (Array.isArray(incoming) && incoming.length < before[k].length) conflict('entries_cannot_be_removed');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const merged: Record<string, unknown> = { ...before, ...extractSections(input) };

  // Visits: a new visit is stamped now with the saving doctor. An existing visit keeps its original
  // stamps (client values are ignored). Only its author can change it, and only within the window.
  if (Array.isArray(input.encounters)) {
    const prior = before.encounters as unknown as Record<string, unknown>[];
    requireFacility('encounter', input.encounters as unknown as Record<string, unknown>[], prior);
    merged.encounters = stampEntries(
      'encounter',
      input.encounters as unknown as Record<string, unknown>[],
      prior,
      { nowIso, now, actorId, authorOnly: true },
    );
  }
  // Other EHR entries: same 24-hour window, any doctor who may write to the patient record.
  if (Array.isArray(input.labTests)) {
    requireFacility('lab', input.labTests as unknown as Record<string, unknown>[], before.labTests as unknown as Record<string, unknown>[]);
    merged.labTests = stampEntries('lab', input.labTests as unknown as Record<string, unknown>[], before.labTests as unknown as Record<string, unknown>[], { nowIso, now, actorId });
  }
  if (Array.isArray(input.radiology)) {
    requireFacility('radiology', input.radiology as unknown as Record<string, unknown>[], before.radiology as unknown as Record<string, unknown>[]);
    merged.radiology = stampEntries('radiology', input.radiology as unknown as Record<string, unknown>[], before.radiology as unknown as Record<string, unknown>[], { nowIso, now, actorId });
  }
  if (Array.isArray(input.allergies)) {
    merged.allergies = stampEntries('allergy', input.allergies as unknown as Record<string, unknown>[], before.allergies as unknown as Record<string, unknown>[], { nowIso, now, actorId });
  }
  if (Array.isArray(input.currentMedications)) {
    merged.currentMedications = stampEntries('medication', input.currentMedications as unknown as Record<string, unknown>[], before.currentMedications as unknown as Record<string, unknown>[], { nowIso, now, actorId });
  }

  // Medical history is one card. Its first save with content starts the 24-hour edit window;
  // after that, a changed save is refused once the window closes. Unchanged saves keep the stamps.
  if (input.medicalHistory !== undefined) {
    const prior = (before.medicalHistory ?? {}) as Record<string, unknown>;
    const incoming = withoutServerFields(
      withoutSavedAt(input.medicalHistory as Record<string, unknown>),
    );
    const priorBody = withoutServerFields(withoutSavedAt(prior));
    // Blank fields count as absent, so an empty card saved with '' is not a change.
    const dropBlank = (o: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(o).filter(([, v]) => !(typeof v === 'string' && v.trim().length === 0)));
    const changed = canonical(dropBlank(incoming)) !== canonical(dropBlank(priorBody));
    const priorHasContent = Object.values(priorBody).some((v) => typeof v === 'string' && v.trim().length > 0);
    let recordedAt: string | undefined;
    if (typeof prior.recordedAt === 'string') {
      if (changed && !editWindowOpen(prior.recordedAt, now)) conflict('edit_window_closed');
      recordedAt = prior.recordedAt;
    } else if (!priorHasContent) {
      // First time anything is written to the card.
      recordedAt = changed ? nowIso : undefined;
    }
    // Legacy content saved before timestamps existed stays editable.
    // TEMPORARY (pre-launch data clean-up): remove this exception before go-live.
    merged.medicalHistory = {
      ...incoming,
      savedAt: changed ? nowIso : (typeof prior.savedAt === 'string' ? prior.savedAt : nowIso),
      ...(recordedAt ? { recordedAt } : {}),
    };
  }

  const sections = ehrSectionsSchema.parse(merged);
  const [row] = await db
    .update(patients)
    .set({
      name: input.name ?? existing.name,
      gender: input.gender ?? existing.gender,
      dateOfBirth: input.dateOfBirth ?? existing.dateOfBirth,
      contactNumber: input.contactNumber ?? existing.contactNumber,
      sections,
      updatedAt: new Date(),
    })
    .where(eq(patients.id, id))
    .returning();
  if (!row) throw Object.assign(new Error('update_failed'), { statusCode: 500 });
  await audit(actorId, 'patient_update', 'patients', id, { patientId: row.patientId });
  return toPatientView(row);
}

/**
 * Admin cleanup: soft-deletes one patient and the prescriptions issued to them. Nothing is
 * physically removed. Deleted patients disappear from every list and from the EHR.
 */
export async function deletePatient(id: string, actorId: string): Promise<'deleted' | 'not_found'> {
  const row = await getPatientRow(id);
  if (!row) return 'not_found';
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(prescriptions)
      .set({ deletedAt: now })
      .where(and(eq(prescriptions.patientId, id), isNull(prescriptions.deletedAt)));
    await tx.update(patients).set({ deletedAt: now }).where(eq(patients.id, id));
  });
  await audit(actorId, 'patient_delete', 'patients', id, { patientId: row.patientId });
  return 'deleted';
}

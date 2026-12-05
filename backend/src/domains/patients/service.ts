import { conflict } from '../../core/errors';
import { db } from '../../db/client';
import { patients, type PatientSections } from '../../db/schema';
import { eq, ilike, or, and, isNull, desc } from 'drizzle-orm';
import { audit } from '../../services/auditLog';
import {
  ageFromDateOfBirth,
  ehrSectionsSchema,
  type PatientCreate,
  type PatientUpdate,
  type Patient,
} from '@aorta-iq/shared';
import { makePatientCode } from './codes';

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

/** Assigns a Patient ID Number that is not already in use (retries on collision). */
async function assignPatientCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makePatientCode();
    const [taken] = await db.select({ id: patients.id }).from(patients).where(eq(patients.patientId, code)).limit(1);
    if (!taken) return code;
  }
  throw Object.assign(new Error('patient_code_exhausted'), { statusCode: 500 });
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

export async function updatePatient(id: string, input: PatientUpdate, actorId: string): Promise<Patient | null> {
  const existing = await getPatientRow(id);
  if (!existing) return null;
  const before = readSections(existing.sections);
  for (const k of APPEND_ONLY_SECTIONS) {
    const incoming = input[k];
    if (Array.isArray(incoming) && incoming.length < before[k].length) conflict('entries_cannot_be_removed');
  }
  const sections = ehrSectionsSchema.parse({
    ...before,
    ...extractSections(input),
  });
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

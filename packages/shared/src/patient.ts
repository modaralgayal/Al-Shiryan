import { z } from 'zod';
import { genderSchema } from './enums';

// ---------------------------------------------------------------------------
// Patient ID Number (system-generated, the ONLY patient identifier), e.g. IQ-EREG-163:
// "IQ-" + 4 random letters + "-" + 3 random digits.
// Letters and digits are drawn from unambiguous sets (no I/L/O, no 0/1) so IDs can be read
// aloud or typed reliably. 23^4 * 8^3 ≈ 1.4e8 combinations; the backend checks for duplicates.
// Older records use "IQ-" + 12 characters or "PT-" + 12 characters. They stay valid.
// ---------------------------------------------------------------------------
export const PATIENT_CODE_PREFIX = 'IQ-';
export const LEGACY_PATIENT_CODE_PREFIX = 'PT-';
export const PATIENT_CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const PATIENT_CODE_DIGITS = '23456789';
export const PATIENT_CODE_LETTER_COUNT = 4;
export const PATIENT_CODE_DIGIT_COUNT = 3;
/** Legacy alphabet (12 characters, mixed letters and digits) used by earlier IDs. */
const LEGACY_PATIENT_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const patientCodeSchema = z
  .string()
  .regex(
    new RegExp(
      `^(?:IQ-[${PATIENT_CODE_LETTERS}]{${PATIENT_CODE_LETTER_COUNT}}-[${PATIENT_CODE_DIGITS}]{${PATIENT_CODE_DIGIT_COUNT}}` +
        `|(?:IQ|PT)-[${LEGACY_PATIENT_CODE_ALPHABET}]{12})$`,
    ),
    'invalid_patient_id',
  );

/** ISO calendar date (YYYY-MM-DD) that is also a real date. */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected_yyyy_mm_dd')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'invalid_date');

// ---------------------------------------------------------------------------
// 1. Patient Information — Name, Patient ID, Date of Birth, Gender, Contact Number.
// (Patient ID is system-assigned and therefore not part of the create body.)
// ---------------------------------------------------------------------------
const patientInfoSchema = z.object({
  name: z.string().trim().min(1).max(200),
  dateOfBirth: isoDateSchema,
  gender: genderSchema,
  contactNumber: z.string().trim().min(1).max(30),
});

// ---------------------------------------------------------------------------
// 2. Medical History — chronic diseases, previous diseases, surgeries.
// ---------------------------------------------------------------------------
const medicalHistorySchema = z.object({
  chronicDiseases: z.string().max(2000).optional(),
  previousDiseases: z.string().max(2000).optional(),
  surgeries: z.string().max(2000).optional(),
  // Set by the server each time the card is saved (never trusted from the client).
  savedAt: z.string().optional(),
  // Set by the server when the card first gets content. Starts the 24-hour edit window.
  recordedAt: z.string().optional(),
});

/** Medical history, visits and other EHR entries can be corrected for this long after they were first saved. Enforced by the server. */
export const ENCOUNTER_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** A prescription can be deleted only this long after it was issued, and only by the doctor who issued it. Enforced by the server. */
export const PRESCRIPTION_DELETE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** True while a prescription issued at `issuedAt` is still inside its delete window. */
export function isWithinPrescriptionDeleteWindow(issuedAt: Date, now = Date.now()): boolean {
  return now - issuedAt.getTime() < PRESCRIPTION_DELETE_WINDOW_MS;
}

// ---------------------------------------------------------------------------
// 3. Medical Encounters — visit date, symptoms, vital signs, diagnosis,
//    clinical notes, treatment, follow-up.
// ---------------------------------------------------------------------------
const vitalSignsSchema = z.object({
  bloodPressure: z.string().max(20).optional(),
  pulse: z.number().min(0).max(300).optional(),
  temperature: z.number().min(25).max(45).optional(),
  weightKg: z.number().min(0).max(500).optional(),
  heightCm: z.number().min(0).max(300).optional(),
  oxygenSaturation: z.number().min(0).max(100).optional(),
});

const encounterSchema = z.object({
  // Hospital / clinic / pharmacy where the visit happened. Required on save (server and form);
  // optional in storage so entries saved before this field existed still load.
  facilityName: z.string().trim().max(160).optional(),
  // Set by the server when the visit is first saved. Starts the 24-hour edit window.
  recordedAt: z.string().optional(),
  // The doctor who saved the visit. Only this doctor may change it (server-enforced).
  recordedBy: z.string().uuid().optional(),
  visitDate: isoDateSchema,
  symptoms: z.string().max(2000).optional(),
  vitalSigns: vitalSignsSchema.optional(),
  diagnosis: z.string().max(2000).optional(),
  clinicalNotes: z.string().max(5000).optional(),
  treatment: z.string().max(2000).optional(),
  followUp: z.string().max(2000).optional(),
});

// ---------------------------------------------------------------------------
// 4. Allergies — drug and other allergies. Doctor-entered; alert logic is part of
//    the later drug-safety work.
// ---------------------------------------------------------------------------
const allergySchema = z.object({
  // Set by the server when the entry is first saved. Starts the 24-hour edit window.
  recordedAt: z.string().optional(),
  // One or both kinds: a patient can have a drug allergy and another allergy. Entries saved
  // before this list existed stored a single string, which is read as a one-item list.
  type: z.preprocess(
    (v) => (typeof v === 'string' ? [v] : v),
    z
      .array(z.enum(['drug', 'other']))
      .min(1)
      .max(2)
      .refine((a) => new Set(a).size === a.length, 'duplicate_allergy_type'),
  ),
  substance: z.string().trim().min(1).max(200),
  reaction: z.string().max(500).optional(),
  severity: z.enum(['mild', 'moderate', 'severe']).optional(),
});

// ---------------------------------------------------------------------------
// 5. Medications — current medications. Electronic prescriptions are NOT stored
//    here; they are linked from the prescriptions table.
// ---------------------------------------------------------------------------
const currentMedicationSchema = z.object({
  // Optional: the doctor may record dose or notes without a drug name.
  recordedAt: z.string().optional(),
  name: z.string().trim().max(200).optional(),
  dose: z.string().max(100).optional(),
  frequency: z.string().max(100).optional(),
  startDate: isoDateSchema.optional(),
  notes: z.string().max(1000).optional(),
});

// ---------------------------------------------------------------------------
// 6. Medical Reports — lab results, radiology, medical documents.
//    Files live in Cloudflare R2 (referenced by key). Structured fields are kept.
// ---------------------------------------------------------------------------
const labTestSchema = z.object({
  recordedAt: z.string().optional(),
  facilityName: z.string().trim().max(160).optional(),
  testName: z.string().trim().min(1).max(200),
  result: z.string().max(500).optional(),
  value: z.number().optional(),
  unit: z.string().max(40).optional(),
  reportedAt: isoDateSchema,
  pdfR2Key: z.string().optional(),
});

const radiologySchema = z.object({
  recordedAt: z.string().optional(),
  facilityName: z.string().trim().max(160).optional(),
  modality: z.enum(['xray', 'ct', 'mri', 'ultrasound', 'other']),
  bodyPart: z.string().max(200).optional(),
  report: z.string().max(5000).optional(),
  imageR2Key: z.string().optional(),
  reportedAt: isoDateSchema,
});

const documentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  r2Key: z.string().min(1),
  kind: z.string().max(100).optional(),
});

/** All clinical sections of the EHR, stored as one validated JSONB document. */
export const ehrSectionsSchema = z.object({
  medicalHistory: medicalHistorySchema.default({}),
  encounters: z.array(encounterSchema).default([]),
  allergies: z.array(allergySchema).default([]),
  currentMedications: z.array(currentMedicationSchema).default([]),
  labTests: z.array(labTestSchema).default([]),
  radiology: z.array(radiologySchema).default([]),
  documents: z.array(documentSchema).default([]),
});
export type EhrSections = z.infer<typeof ehrSectionsSchema>;

/** Doctor-created EHR record: patient information + all clinical sections. */
export const patientCreateSchema = patientInfoSchema.extend(ehrSectionsSchema.shape);
export type PatientCreate = z.infer<typeof patientCreateSchema>;

/** Stored/returned record. `age` is derived from the date of birth, never stored. */
const patientSchema = patientCreateSchema.extend({
  id: z.string().uuid(),
  patientId: patientCodeSchema,
  age: z.number().int().nonnegative().nullable(),
  createdAt: z.string(),
  createdBy: z.string().uuid(),
});
export type Patient = z.infer<typeof patientSchema>;

/** PATCH body: every field optional. Patient ID is system-assigned, never updatable. */
export const patientUpdateSchema = patientCreateSchema.partial();
export type PatientUpdate = z.infer<typeof patientUpdateSchema>;

/** List query: optional search across name and Patient ID Number. */
export const patientListQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
});

// ---------------------------------------------------------------------------
// Derived views
// ---------------------------------------------------------------------------

/** Whole years between a date of birth and `today` (null when DOB is unknown/invalid). */
export function ageFromDateOfBirth(dob: string | null | undefined, today: Date = new Date()): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number) as [number, number, number];
  let age = today.getUTCFullYear() - y;
  const beforeBirthday =
    today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d);
  if (beforeBirthday) age -= 1;
  return age >= 0 ? age : null;
}

/** Lab trends: analytes plotted over time. Extend this list to add analytes. */
export const LAB_TREND_ANALYTES = [
  { key: 'hba1c', label: 'HbA1c', unit: '%', aliases: ['hba1c', 'a1c', 'hemoglobin a1c', 'haemoglobin a1c', 'glycated hemoglobin'] },
  { key: 'creatinine', label: 'Creatinine', unit: 'mg/dL', aliases: ['creatinine', 'serum creatinine', 's creatinine'] },
  { key: 'hemoglobin', label: 'Hemoglobin', unit: 'g/dL', aliases: ['hemoglobin', 'haemoglobin', 'hgb', 'hb'] },
] as const;

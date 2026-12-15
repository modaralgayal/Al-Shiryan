import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  jsonb,
  timestamp,
  numeric,
} from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { ehrSectionsSchema } from '@aorta-iq/shared';

export const roleEnum = pgEnum('role', ['doctor', 'pharmacist', 'admin']);
export const prescriptionStatusEnum = pgEnum('prescription_status', [
  'active',
  'partial',
  'completed',
  'cancelled',
]);
export const prescriptionItemStatusEnum = pgEnum('prescription_item_status', [
  'pending',
  'given',
]);

// EHR clinical sections (medical history, encounters, allergies, medications,
// reports), stored as a single validated JSONB column.
export const patientSectionsSchema = ehrSectionsSchema;
export type PatientSections = z.infer<typeof patientSectionsSchema>;

const lifecycle = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
};

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  firebaseUid: text('firebase_uid').notNull().unique(),
  email: text('email').notNull(),
  role: roleEnum('role').notNull(),
  fullName: text('full_name').notNull().default(''),
  // Professional IDs the clinician self-assigns at registration. They are captured
  // on every prescription / dispense so the prescription carries the prescriber's
  // "signature" and cannot be altered from the client (the backend re-derives them
  // from the authenticated user). Nullable because admins don't have one.
  doctorId: text('doctor_id'),
  pharmacistId: text('pharmacist_id'),
  status: text('status').notNull().default('invited'),
  invitedBy: uuid('invited_by'),
  // When a doctor / pharmacist ticked the copyright + confidentiality undertaking.
  // NULL until accepted; the frontend blocks staff pages until it is set.
  privacyAcceptedAt: timestamp('privacy_accepted_at', { withTimezone: true }),
  ...lifecycle,
});

export const inviteLinks = pgTable('invite_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  role: roleEnum('role').notNull(),
  email: text('email'),
  createdBy: uuid('created_by').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  ...lifecycle,
});

// Public "Request access" submissions. An admin reviews each one on the Access Requests page
// and approves it, which emails an invite link to the applicant.
export const accessRequests = pgTable('access_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  company: text('company'),
  email: text('email').notNull(),
  phone: text('phone'),
  role: roleEnum('role').notNull(),
  professionalId: text('professional_id').notNull(),
  message: text('message'),
  // pending -> sending (claimed by an admin while the email goes out) -> approved
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewedBy: uuid('reviewed_by'),
});

export const patients = pgTable('patients', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Patient ID Number: system-generated, unique, the only patient identifier.
  patientId: text('patient_id').notNull().unique(),
  name: text('name').notNull(),
  gender: text('gender').notNull(),
  dateOfBirth: text('date_of_birth'),
  contactNumber: text('contact_number'),
  sections: jsonb('sections').$type<PatientSections>(),
  createdBy: uuid('created_by').notNull(),
  ...lifecycle,
  // LEGACY pre-EHR columns. Not written by the EHR; they carry database defaults
  // (migration 0006) and are removed by db/danger/0009_ehr_legacy_drop.sql.
  age: integer('age'),
  phone: text('phone'),
  emergencyContact: text('emergency_contact'),
  idNumber: text('id_number'),
  weightKg: numeric('weight_kg').$type<number>(),
});

export const drugs = pgTable('drugs', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  form: text('form').notNull(),
  strength: text('strength').notNull().default(''),
  pack: text('pack'), // full pack text from the market list, e.g. "TAB 100 MG 30'S"
  molecule: text('molecule'), // active ingredient(s), searchable
  ...lifecycle,
});

export const prescriptions = pgTable('prescriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  prescriptionCode: text('prescription_code'),
  // Optional: a prescription may be issued without an EHR patient record.
  // NOTE: the DB column is still NOT NULL until the migration guard allows DROP NOT NULL
  // (see 0007_prescription_form.sql header). Do not rely on null patient_id in the DB yet.
  patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'restrict' }),
  // Patient snapshot (Patient ID Number + details, as entered or as on the EHR record).
  patientCode: text('patient_code'),
  patientName: text('patient_name'),
  patientDateOfBirth: text('patient_date_of_birth'),
  patientContactNumber: text('patient_contact_number'),
  patientAge: integer('patient_age'),
  patientGender: text('patient_gender'),
  patientWeightKg: numeric('patient_weight_kg').$type<number>(),
  prescriptionDate: text('prescription_date'),
  doctorId: uuid('doctor_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  status: prescriptionStatusEnum('status').notNull().default('active'),
  notes: text('notes'),
  doctorFullName: text('doctor_full_name'),
  hospitalName: text('hospital_name'),
  doctorContactNumber: text('doctor_contact_number'),
  drugAllergies: text('drug_allergies'),
  // Legacy: medication instructions are now per line (prescription_items.instructions).
  medicationInstructions: text('medication_instructions'),
  electronicSignature: text('electronic_signature'), // confidential, doctor-only
  // Professional doctor ID captured at issue (re-derived server-side from the
  // authenticated user, so a prescription always carries the prescriber's identity).
  doctorLicenseId: text('doctor_license_id'),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  ...lifecycle,
});

export const prescriptionItems = pgTable('prescription_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  prescriptionId: uuid('prescription_id')
    .notNull()
    .references(() => prescriptions.id, { onDelete: 'restrict' }),
  drugId: uuid('drug_id')
    .notNull()
    .references(() => drugs.id, { onDelete: 'restrict' }),
  // Legacy column, no longer written (dose is stated in instructions). Always ''.
  dose: text('dose').notNull().default(''),
  instructions: text('instructions'),
  amount: integer('amount').notNull(), // quantity prescribed
  // Units dispensed so far. Remaining = amount - quantity_dispensed. status = 'given' only when nothing remains.
  quantityDispensed: integer('quantity_dispensed').notNull().default(0),
  status: prescriptionItemStatusEnum('status').notNull().default('pending'),
  givenBy: uuid('given_by'),
  givenAt: timestamp('given_at', { withTimezone: true }),
  ...lifecycle,
});

export const pharmacistDispenses = pgTable('pharmacist_dispenses', {
  id: uuid('id').primaryKey().defaultRandom(),
  prescriptionItemId: uuid('prescription_item_id')
    .notNull()
    .references(() => prescriptionItems.id, { onDelete: 'restrict' }),
  pharmacistId: uuid('pharmacist_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  // Electronic signature on dispensing: pharmacist name + professional ID (re-derived
  // server-side from the authenticated user).
  pharmacistName: text('pharmacist_name'),
  pharmacistLicenseId: text('pharmacist_license_id'),
  // Pharmacy or hospital where the dispense happened (entered by the pharmacist).
  pharmacyName: text('pharmacy_name'),
  quantityGiven: integer('quantity_given').notNull(),
  ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
  ...lifecycle,
});

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: uuid('actor_id'),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id'),
  meta: jsonb('meta'),
  ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
});

export const drugInteractions = pgTable('drug_interactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  drugA: uuid('drug_a')
    .notNull()
    .references(() => drugs.id, { onDelete: 'restrict' }),
  drugB: uuid('drug_b')
    .notNull()
    .references(() => drugs.id, { onDelete: 'restrict' }),
  severity: text('severity').notNull(),
  description: text('description'),
  ...lifecycle,
});

export const drugAllergyRules = pgTable('drug_allergy_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  drugId: uuid('drug_id')
    .notNull()
    .references(() => drugs.id, { onDelete: 'restrict' }),
  allergen: text('allergen').notNull(),
  severity: text('severity').notNull(),
  ...lifecycle,
});

export const pregnancyRisk = pgTable('pregnancy_risk', {
  id: uuid('id').primaryKey().defaultRandom(),
  drugId: uuid('drug_id')
    .notNull()
    .references(() => drugs.id, { onDelete: 'restrict' }),
  category: text('category').notNull(),
  note: text('note'),
  ...lifecycle,
});

export const renalDosing = pgTable('renal_dosing', {
  id: uuid('id').primaryKey().defaultRandom(),
  drugId: uuid('drug_id')
    .notNull()
    .references(() => drugs.id, { onDelete: 'restrict' }),
  guidance: text('guidance').notNull(),
  ...lifecycle,
});

export const clinicalGuidelines = pgTable('clinical_guidelines', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  ...lifecycle,
});

// Public "Contact us" submissions (no account needed). Append-only from the app.
export const contactMessages = pgTable('contact_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  company: text('company'),
  email: text('email').notNull(),
  phone: text('phone'),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Patient QR access tokens (EHR track). Only a SHA-256 hash of the token is stored.
export const qrTokens = pgTable('qr_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  patientId: uuid('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'restrict' }),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(5),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const qrPrescriptionTokens = pgTable('qr_prescription_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  prescriptionId: uuid('prescription_id')
    .notNull()
    .references(() => prescriptions.id, { onDelete: 'restrict' }),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(5),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Share links for printed prescriptions. Only the hash of the token is stored. */
export const rxShareTokens = pgTable('rx_share_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  prescriptionId: uuid('prescription_id')
    .notNull()
    .references(() => prescriptions.id, { onDelete: 'restrict' }),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

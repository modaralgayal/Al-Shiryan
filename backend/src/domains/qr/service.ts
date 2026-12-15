import { db } from '../../db/client';
import { qrTokens, qrPrescriptionTokens } from '../../db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { audit } from '../../services/auditLog';
import {
  ageFromDateOfBirth,
  ehrSectionsSchema,
  type Prescription,
} from '@aorta-iq/shared';
import { getPatientRow } from '../patients/service';
import { getPrescription, getPrescriptionRow } from '../prescriptions/service';
import { generateQrToken, hashQrToken, qrStatus, QR_MAX_ATTEMPTS, QR_TOKEN_TTL_MS } from './tokens';

/** How many of the most recent medical encounters the patient QR summary shows. */
export const QR_RECENT_ENCOUNTER_COUNT = 5;

/** One medical encounter as shown on the patient QR summary (no recorder identity or timestamps). */
export interface QrEncounter {
  visitDate: string;
  facilityName: string | null;
  symptoms: string | null;
  diagnosis: string | null;
  treatment: string | null;
  followUp: string | null;
}

/**
 * Read-only patient summary the patient downloads from a patient QR code: basic patient information
 * and the most recent medical encounters only.
 */
export interface PatientQrSummary {
  name: string;
  patientId: string;
  dateOfBirth: string;
  gender: string;
  age: number | null;
  recentEncounters: QrEncounter[];
}

/**
 * One prescription as the patient sees it from a prescription QR code. Only the prescription,
 * the prescriber's name, and the Patient ID Number (when the prescription is linked to a patient).
 * No patient name, date of birth, contact details, licence or doctor ID.
 */
export interface PrescriptionQrView {
  prescriptionCode: string | null;
  prescriptionDate: string | null;
  issuedAt: string;
  status: string;
  doctorFullName: string;
  hospitalName: string;
  patientCode: string | null;
  drugAllergies: string | null;
  notes: string | null;
  items: {
    drugName: string;
    molecule: string | null;
    instructions: string | null;
    /** Quantity prescribed, and how much of it has been dispensed so far. */
    amount: number;
    quantityDispensed: number;
    quantityRemaining: number;
  }[];
}

export type QrSummaryResult =
  | { ok: true; kind: 'patient'; summary: PatientQrSummary }
  | { ok: true; kind: 'prescription'; prescription: PrescriptionQrView }
  | { ok: false; reason: 'invalid' | 'expired' | 'locked' };

type TokenRow = typeof qrTokens.$inferSelect;
type PrescriptionTokenRow = typeof qrPrescriptionTokens.$inferSelect;

/** Doctor action: issues a new 15-minute access token for one patient. */
export async function createQrAccess(
  patientId: string,
  doctorId: string,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date } | null> {
  const patient = await getPatientRow(patientId);
  if (!patient) return null;
  const { token, tokenHash } = generateQrToken();
  const expiresAt = new Date(now.getTime() + QR_TOKEN_TTL_MS);
  await db.insert(qrTokens).values({
    tokenHash,
    patientId: patient.id,
    createdBy: doctorId,
    expiresAt,
    attempts: 0,
    maxAttempts: QR_MAX_ATTEMPTS,
  });
  // The token itself is never written to the audit log, only the event.
  await audit(doctorId, 'qr_create', 'patients', patient.id, { patientId: patient.patientId });
  return { token, expiresAt };
}

/**
 * Prescriber action: issues a 15-minute token for one prescription. Only the doctor who wrote
 * it may do so, and never for a deleted prescription.
 */
export async function createPrescriptionQrAccess(
  prescriptionId: string,
  doctorId: string,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date } | 'not_found' | 'forbidden'> {
  const rx = await getPrescriptionRow(prescriptionId);
  if (!rx || rx.deletedAt) return 'not_found';
  if (rx.doctorId !== doctorId) return 'forbidden';
  const { token, tokenHash } = generateQrToken();
  const expiresAt = new Date(now.getTime() + QR_TOKEN_TTL_MS);
  await db.insert(qrPrescriptionTokens).values({
    tokenHash,
    prescriptionId: rx.id,
    createdBy: doctorId,
    expiresAt,
    attempts: 0,
    maxAttempts: QR_MAX_ATTEMPTS,
  });
  await audit(doctorId, 'qr_create', 'prescriptions', rx.id, { scope: 'prescription' });
  return { token, expiresAt };
}

/**
 * Counts one open of a token. Returns the new count, or null when the limit has been reached.
 * The increment is atomic and happens before any data is read, so parallel requests cannot
 * exceed the limit.
 */
async function countPatientOpen(id: string): Promise<number | null> {
  const [bumped] = await db
    .update(qrTokens)
    .set({ attempts: sql`${qrTokens.attempts} + 1` })
    .where(and(eq(qrTokens.id, id), sql`${qrTokens.attempts} < ${qrTokens.maxAttempts}`))
    .returning({ attempts: qrTokens.attempts });
  return bumped?.attempts ?? null;
}

async function countPrescriptionOpen(id: string): Promise<number | null> {
  const [bumped] = await db
    .update(qrPrescriptionTokens)
    .set({ attempts: sql`${qrPrescriptionTokens.attempts} + 1` })
    .where(and(eq(qrPrescriptionTokens.id, id), sql`${qrPrescriptionTokens.attempts} < ${qrPrescriptionTokens.maxAttempts}`))
    .returning({ attempts: qrPrescriptionTokens.attempts });
  return bumped?.attempts ?? null;
}

function toPrescriptionView(rx: Prescription): PrescriptionQrView {
  return {
    prescriptionCode: rx.prescriptionCode ?? null,
    prescriptionDate: rx.prescriptionDate ?? null,
    issuedAt: rx.issuedAt,
    status: rx.status,
    doctorFullName: rx.doctorFullName ?? '',
    hospitalName: rx.hospitalName ?? '',
    patientCode: rx.patientCode ?? null,
    drugAllergies: rx.drugAllergies ?? null,
    notes: rx.notes ?? null,
    items: rx.items.map((it) => ({
      drugName: it.drugDisplayName ?? it.drugName ?? '—',
      molecule: it.drugMolecule ?? null,
      instructions: it.instructions ?? null,
      amount: it.amount,
      quantityDispensed: it.quantityDispensed,
      quantityRemaining: it.quantityRemaining,
    })),
  };
}

/**
 * The QR token is the credential: while it is unexpired and under its open limit, scanning it
 * returns the content it was issued for (a patient summary or one prescription).
 */
export async function getQrSummary(token: string, now: Date = new Date()): Promise<QrSummaryResult> {
  const hash = hashQrToken(token);
  const [patientToken] = await db.select().from(qrTokens).where(eq(qrTokens.tokenHash, hash)).limit(1);
  if (patientToken) return openPatientToken(patientToken, now);
  const [rxToken] = await db
    .select()
    .from(qrPrescriptionTokens)
    .where(eq(qrPrescriptionTokens.tokenHash, hash))
    .limit(1);
  if (rxToken) return openPrescriptionToken(rxToken, now);
  return { ok: false, reason: 'invalid' };
}

async function openPatientToken(row: TokenRow, now: Date): Promise<QrSummaryResult> {
  const status = qrStatus(row, now);
  if (status !== 'valid') return { ok: false, reason: status };
  const opens = await countPatientOpen(row.id);
  if (opens === null) return { ok: false, reason: 'locked' };

  const patient = await getPatientRow(row.patientId);
  if (!patient) return { ok: false, reason: 'invalid' };

  await audit(null, 'qr_view', 'patients', patient.id, { access: opens });
  const parsed = ehrSectionsSchema.safeParse(patient.sections ?? {});
  const sections = parsed.success ? parsed.data : ehrSectionsSchema.parse({});
  const recentEncounters: QrEncounter[] = [...sections.encounters]
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate))
    .slice(0, QR_RECENT_ENCOUNTER_COUNT)
    .map((e) => ({
      visitDate: e.visitDate,
      facilityName: e.facilityName ?? null,
      symptoms: e.symptoms ?? null,
      diagnosis: e.diagnosis ?? null,
      treatment: e.treatment ?? null,
      followUp: e.followUp ?? null,
    }));
  return {
    ok: true,
    kind: 'patient',
    summary: {
      name: patient.name,
      patientId: patient.patientId,
      dateOfBirth: patient.dateOfBirth ?? '',
      gender: patient.gender,
      age: ageFromDateOfBirth(patient.dateOfBirth),
      recentEncounters,
    },
  };
}

async function openPrescriptionToken(row: PrescriptionTokenRow, now: Date): Promise<QrSummaryResult> {
  const status = qrStatus(row, now);
  if (status !== 'valid') return { ok: false, reason: status };
  const opens = await countPrescriptionOpen(row.id);
  if (opens === null) return { ok: false, reason: 'locked' };

  const rxRow = await getPrescriptionRow(row.prescriptionId);
  if (!rxRow || rxRow.deletedAt) return { ok: false, reason: 'invalid' };
  const rx = await getPrescription(row.prescriptionId);
  if (!rx) return { ok: false, reason: 'invalid' };

  await audit(null, 'qr_view', 'prescriptions', rx.id, { access: opens, scope: 'prescription' });
  return { ok: true, kind: 'prescription', prescription: toPrescriptionView(rx) };
}

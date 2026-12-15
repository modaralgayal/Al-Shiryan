import { db } from '../../db/client';
import { prescriptions, prescriptionItems, drugs, users, patients, pharmacistDispenses } from '../../db/schema';
import { eq, and, isNull, desc, inArray, or, sql } from 'drizzle-orm';
import { audit } from '../../services/auditLog';
import { createPatient } from '../patients/service';
import {
  ageFromDateOfBirth,
  displayDrugName,
  isWithinPrescriptionDeleteWindow,
  patientCreateSchema,
  type PrescriptionCreate,
  type PrescriptionRevise,
  type Prescription,
  type PrescriptionItem,
} from '@aorta-iq/shared';

/** Human-facing Prescription ID, e.g. RX-2026-482913. */
export function makePrescriptionCode(): string {
  const n = Math.floor(100000 + Math.random() * 900000);
  return `RX-${new Date().getFullYear()}-${n}`;
}

/** Every requested drug_id must exist in the seeded list (server is the authority). */
export function drugsAccountedFor(found: { id: string }[], ids: string[]): boolean {
  const foundIds = new Set(found.map((f) => f.id));
  const requested = new Set(ids);
  // Every requested id must be present, and no requested id may be missing.
  return requested.size === foundIds.size && ids.every((id) => foundIds.has(id));
}

type PrescriptionRow = typeof prescriptions.$inferSelect;
type ItemRow = typeof prescriptionItems.$inferSelect & {
  drugName?: string | null;
  drugMolecule?: string | null;
  /** Dispensing signature: pharmacist name and pharmacist ID, set when the line was given. */
  dispensedByName?: string | null;
  dispensedByPharmacistId?: string | null;
  dispensedByPharmacy?: string | null;
  dispenses?: DispenseEntry[];
};

type DispenseEntry = {
  quantity: number;
  pharmacistName: string | null;
  pharmacistLicenseId: string | null;
  pharmacyName: string | null;
  ts: string;
};

/**
 * Full prescription view. Visibility is the same for every role that can open it
 * (doctor, pharmacist, admin): the client decided that nothing is hidden from the
 * pharmacist or admin. Role-based limits are enforced by the routes, not here.
 */
export function serialize(rx: PrescriptionRow, items: ItemRow[]): Prescription {
  return {
    id: rx.id,
    prescriptionCode: rx.prescriptionCode ?? undefined,
    patientId: rx.patientId ?? null,
    patientCode: rx.patientCode ?? null,
    patientName: rx.patientName ?? null,
    patientDateOfBirth: rx.patientDateOfBirth ?? null,
    patientContactNumber: rx.patientContactNumber ?? null,
    patientAge: rx.patientAge ?? null,
    patientGender: rx.patientGender ?? null,
    patientWeightKg: rx.patientWeightKg == null ? null : Number(rx.patientWeightKg),
    prescriptionDate: rx.prescriptionDate ?? null,
    doctorId: rx.doctorId,
    status: rx.status,
    notes: rx.notes,
    doctorFullName: rx.doctorFullName,
    doctorLicenseId: rx.doctorLicenseId ?? null,
    hospitalName: rx.hospitalName,
    doctorContactNumber: rx.doctorContactNumber,
    drugAllergies: rx.drugAllergies,
    electronicSignature: rx.electronicSignature,
    issuedAt: rx.issuedAt.toISOString(),
    items: items.map(
      (it): PrescriptionItem => ({
        id: it.id,
        drugId: it.drugId,
        instructions: it.instructions ?? null,
        amount: it.amount,
        status: it.status,
        quantityDispensed: it.quantityDispensed,
        quantityRemaining: Math.max(0, it.amount - it.quantityDispensed),
        givenBy: it.givenBy,
        givenAt: it.givenAt ? it.givenAt.toISOString() : null,
        drugName: it.drugName ?? null,
        drugDisplayName: it.drugName ? displayDrugName(it.drugName) : null,
        drugMolecule: it.drugMolecule ?? null,
        dispensedByName: it.dispensedByName ?? null,
        dispensedByPharmacistId: it.dispensedByPharmacistId ?? null,
        dispensedByPharmacy: it.dispensedByPharmacy ?? null,
        dispenses: it.dispenses ?? [],
      }),
    ),
  };
}

/** Line items for one prescription, with the drug name, chemical name and dispensing signature joined in. */
async function loadItemsWithNames(prescriptionId: string): Promise<ItemRow[]> {
  const rows = await db
    .select({
      item: prescriptionItems,
      drugName: drugs.name,
      drugMolecule: drugs.molecule,
      dispensedByName: pharmacistDispenses.pharmacistName,
      dispensedByPharmacistId: pharmacistDispenses.pharmacistLicenseId,
      dispensedByPharmacy: pharmacistDispenses.pharmacyName,
    })
    .from(prescriptionItems)
    .leftJoin(drugs, eq(prescriptionItems.drugId, drugs.id))
    .leftJoin(pharmacistDispenses, eq(pharmacistDispenses.prescriptionItemId, prescriptionItems.id))
    .where(eq(prescriptionItems.prescriptionId, prescriptionId));
  // A line can have more than one dispense row; keep the first one seen.
  const byItem = new Map<string, ItemRow>();
  for (const r of rows) {
    if (byItem.has(r.item.id)) continue;
    byItem.set(r.item.id, {
      ...r.item,
      drugName: r.drugName,
      drugMolecule: r.drugMolecule,
      dispensedByName: r.dispensedByName,
      dispensedByPharmacistId: r.dispensedByPharmacistId,
      dispensedByPharmacy: r.dispensedByPharmacy,
      dispenses: [],
    });
  }
  // All dispenses for these lines (a partial dispensation can span several pharmacies).
  const itemIds = [...byItem.keys()];
  if (itemIds.length > 0) {
    const dispenseRows = await db
      .select({
        itemId: pharmacistDispenses.prescriptionItemId,
        quantity: pharmacistDispenses.quantityGiven,
        pharmacistName: pharmacistDispenses.pharmacistName,
        pharmacistLicenseId: pharmacistDispenses.pharmacistLicenseId,
        pharmacyName: pharmacistDispenses.pharmacyName,
        ts: pharmacistDispenses.ts,
      })
      .from(pharmacistDispenses)
      .where(inArray(pharmacistDispenses.prescriptionItemId, itemIds))
      .orderBy(pharmacistDispenses.ts);
    for (const d of dispenseRows) {
      byItem.get(d.itemId)?.dispenses?.push({
        quantity: d.quantity,
        pharmacistName: d.pharmacistName,
        pharmacistLicenseId: d.pharmacistLicenseId,
        pharmacyName: d.pharmacyName,
        ts: d.ts.toISOString(),
      });
    }
  }
  return [...byItem.values()];
}

/**
 * Patient snapshot for a prescription. When an EHR record is linked, its details are the
 * source of truth (the server re-derives them; the client cannot override them). Age and
 * weight are entered on the prescription itself.
 */
/**
 * Returns the EHR patient this prescription belongs to. A linked ID is used as is. A typed Patient
 * ID Number must match an existing record. With no ID, the form's details create a new record.
 */
async function ensurePatientRecord(input: PrescriptionCreate, doctorId: string): Promise<string> {
  if (input.patientId) return input.patientId;
  const code = input.patientCode?.trim();
  if (code) {
    const [pt] = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.patientId, code), isNull(patients.deletedAt)))
      .limit(1);
    if (!pt) throw Object.assign(new Error('unknown_patient_code'), { statusCode: 400 });
    return pt.id;
  }
  const created = await createPatient(
    patientCreateSchema.parse({
      name: input.patientName,
      dateOfBirth: input.patientDateOfBirth,
      gender: input.patientGender,
      contactNumber: input.patientContactNumber,
    }),
    doctorId,
  );
  return created.id;
}

async function resolvePatientSnapshot(input: PrescriptionCreate) {
  const base = {
    patientId: null as string | null,
    patientCode: input.patientCode ?? null,
    patientName: input.patientName ?? null,
    patientDateOfBirth: input.patientDateOfBirth ?? null,
    patientContactNumber: input.patientContactNumber ?? null,
    patientAge: input.patientAge ?? null,
    patientGender: input.patientGender ?? null,
    patientWeightKg: input.patientWeightKg ?? null,
  };
  if (!input.patientId) return base;
  const [pt] = await db
    .select({
      id: patients.id,
      patientId: patients.patientId,
      name: patients.name,
      dateOfBirth: patients.dateOfBirth,
      gender: patients.gender,
      contactNumber: patients.contactNumber,
    })
    .from(patients)
    .where(and(eq(patients.id, input.patientId), isNull(patients.deletedAt)))
    .limit(1);
  if (!pt) throw Object.assign(new Error('unknown_patient'), { statusCode: 400 });
  return {
    patientId: pt.id,
    patientCode: pt.patientId,
    patientName: pt.name,
    // Linked patients: the record is the source of truth for identity fields, and age is
    // derived from the date of birth (never trusted from the client).
    patientDateOfBirth: pt.dateOfBirth ?? base.patientDateOfBirth,
    patientContactNumber: pt.contactNumber ?? base.patientContactNumber,
    patientAge: pt.dateOfBirth ? ageFromDateOfBirth(pt.dateOfBirth) : base.patientAge,
    patientGender: pt.gender ?? base.patientGender,
    patientWeightKg: base.patientWeightKg,
  };
}

export async function createPrescription(input: PrescriptionCreate, doctorId: string): Promise<Prescription> {
  // Server is the authority: re-validate every drug_id exists in the seeded list.
  const ids = input.items.map((i) => i.drugId);
  const found = await db.select({ id: drugs.id }).from(drugs).where(and(inArray(drugs.id, ids), isNull(drugs.deletedAt)));
  if (!drugsAccountedFor(found, ids)) {
    throw Object.assign(new Error('unknown_drug'), { statusCode: 400 });
  }
  // Every prescription is tied to an EHR record: linked by ID / code, or created from the form.
  const patientId = await ensurePatientRecord(input, doctorId);
  const snapshot = await resolvePatientSnapshot({ ...input, patientId });
  // Re-derive the prescriber's identity from the authenticated user so the
  // "signature" can never be spoofed from the client body.
  const [doc] = await db
    .select({ fullName: users.fullName, doctorId: users.doctorId })
    .from(users)
    .where(eq(users.id, doctorId))
    .limit(1);
  const [rx] = await db
    .insert(prescriptions)
    .values({
      prescriptionCode: makePrescriptionCode(),
      ...snapshot,
      prescriptionDate: input.prescriptionDate ?? null,
      doctorId,
      status: 'active',
      notes: input.notes ?? null,
      doctorFullName: doc?.fullName || input.doctorFullName,
      doctorLicenseId: doc?.doctorId ?? null,
      hospitalName: input.hospitalName,
      doctorContactNumber: input.doctorContactNumber ?? null,
      drugAllergies: input.drugAllergies ?? null,
      // The doctor's electronic signature is their Doctor ID, derived here, never from the body.
      electronicSignature: doc?.doctorId ?? null,
    })
    .returning();
  if (!rx) throw Object.assign(new Error('insert_failed'), { statusCode: 500 });
  await db.insert(prescriptionItems).values(
    input.items.map((i) => ({
      prescriptionId: rx.id,
      drugId: i.drugId,
      dose: '', // dose is stated in the instructions; column kept for legacy rows
      instructions: i.instructions ?? null,
      amount: i.amount,
      status: 'pending' as const,
    })),
  );
  await audit(doctorId, 'prescription_create', 'prescriptions', rx.id, {
    patientId: snapshot.patientId,
    withoutPatient: !snapshot.patientId,
  });
  return (await getPrescription(rx.id))!;
}

export async function getPrescription(id: string): Promise<Prescription | null> {
  const [rx] = await db.select().from(prescriptions).where(eq(prescriptions.id, id)).limit(1);
  if (!rx) return null;
  const items = await loadItemsWithNames(id);
  return serialize(rx, items);
}

/** Raw row, used by revise so the patient snapshot is carried over. */
export async function getPrescriptionRow(id: string): Promise<PrescriptionRow | null> {
  const [rx] = await db.select().from(prescriptions).where(eq(prescriptions.id, id)).limit(1);
  return rx ?? null;
}

export async function listPrescriptions(patientId?: string): Promise<Prescription[]> {
  // Doctors, pharmacists and admins all receive the full clinic-wide list (continuity
  // of care). An optional patientId narrows the list to one patient.
  const conds = [isNull(prescriptions.deletedAt)];
  if (patientId) conds.push(eq(prescriptions.patientId, patientId));
  const rows = await db
    .select()
    .from(prescriptions)
    .where(and(...conds))
    .orderBy(desc(prescriptions.issuedAt));
  const out: Prescription[] = [];
  for (const rx of rows) {
    out.push(serialize(rx, await loadItemsWithNames(rx.id)));
  }
  return out;
}

/**
 * Search condition for the pharmacist's fulfilment list: matches the Prescription ID or
 * the Patient ID Number ONLY. The patient's name is never searchable from the pharmacist
 * side. Exact, case-insensitive match on both IDs.
 */
export function fulfillableSearchCondition(q: string) {
  const v = q.trim();
  return or(
    sql`upper(${prescriptions.prescriptionCode}) = upper(${v})`,
    sql`upper(${prescriptions.patientCode}) = upper(${v})`,
  );
}

/**
 * Prescriptions the pharmacist can look up: `active`, `partial` and `completed` (old prescriptions
 * already given stay visible, with their dispensed lines marked). `cancelled` is excluded.
 * Optional `q` = Prescription ID or Patient ID Number.
 */
export async function listFulfillablePrescriptions(q?: string): Promise<Prescription[]> {
  const conds = [
    or(
      eq(prescriptions.status, 'active'),
      eq(prescriptions.status, 'partial'),
      eq(prescriptions.status, 'completed'),
    ),
    isNull(prescriptions.deletedAt),
  ];
  if (q) conds.push(fulfillableSearchCondition(q)!);

  const rows = await db
    .select()
    .from(prescriptions)
    .where(and(...conds))
    .orderBy(desc(prescriptions.issuedAt));

  const out: Prescription[] = [];
  for (const rx of rows) {
    out.push(serialize(rx, await loadItemsWithNames(rx.id)));
  }
  return out;
}

export async function cancelPrescription(id: string, actorId: string) {
  const [rx] = await db
    .update(prescriptions)
    .set({ status: 'cancelled' })
    .where(eq(prescriptions.id, id))
    .returning();
  if (!rx) return null;
  await audit(actorId, 'prescription_cancel', 'prescriptions', id, {});
  return rx;
}

type DeleteResult = 'deleted' | 'not_found' | 'forbidden' | 'window_closed' | 'already_dispensed';

/**
 * Soft-delete a prescription (sets deleted_at; the row is kept for audit). Only the
 * prescribing doctor may delete it, and never once any line has been handed to the patient.
 */
export async function deletePrescription(id: string, actorId: string): Promise<DeleteResult> {
  const [rx] = await db
    .select()
    .from(prescriptions)
    .where(and(eq(prescriptions.id, id), isNull(prescriptions.deletedAt)))
    .limit(1);
  if (!rx) return 'not_found';
  if (rx.doctorId !== actorId) return 'forbidden';
  if (!isWithinPrescriptionDeleteWindow(rx.issuedAt)) return 'window_closed';
  const items = await db.select().from(prescriptionItems).where(eq(prescriptionItems.prescriptionId, id));
  if (items.some((it) => it.status === 'given' || it.quantityDispensed > 0)) return 'already_dispensed';
  await db.update(prescriptions).set({ deletedAt: new Date() }).where(eq(prescriptions.id, id));
  await audit(actorId, 'prescription_delete', 'prescriptions', id, {});
  return 'deleted';
}

/** Correction: new version (old cancelled + audited). The patient snapshot is carried over. */
export async function revisePrescription(
  originalId: string,
  input: PrescriptionRevise,
  doctorId: string,
): Promise<Awaited<ReturnType<typeof createPrescription>> | null | 'already_dispensed'> {
  const original = await getPrescriptionRow(originalId);
  if (!original) return null;
  // A revision reissues every item at full quantity, so any dispensing would be given twice.
  const items = await db.select().from(prescriptionItems).where(eq(prescriptionItems.prescriptionId, originalId));
  if (items.some((it) => it.status === 'given' || it.quantityDispensed > 0)) return 'already_dispensed';
  // The original was issued with every patient field filled in (required since the form change),
  // so copying them here is safe. Legacy rows that predate the rule are copied as stored.
  const created = await createPrescription(
    {
      ...input,
      patientId: original.patientId ?? undefined,
      patientCode: original.patientCode ?? undefined,
      patientName: original.patientName ?? undefined,
      patientDateOfBirth: original.patientDateOfBirth ?? undefined,
      patientContactNumber: original.patientContactNumber ?? undefined,
      patientAge: original.patientAge ?? undefined,
      patientGender: (original.patientGender as PrescriptionCreate['patientGender']) ?? undefined,
      patientWeightKg: original.patientWeightKg == null ? undefined : Number(original.patientWeightKg),
    } as PrescriptionCreate,
    doctorId,
  );
  await db.update(prescriptions).set({ status: 'cancelled' }).where(eq(prescriptions.id, originalId));
  await audit(doctorId, 'prescription_corrected', 'prescriptions', created.id, { superseded: originalId });
  return created;
}

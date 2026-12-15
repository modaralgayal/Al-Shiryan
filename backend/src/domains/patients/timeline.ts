import { db } from '../../db/client';
import { prescriptions, prescriptionItems, drugs, pharmacistDispenses } from '../../db/schema';
import { eq, and, isNull, desc, inArray } from 'drizzle-orm';
import { isWithinPrescriptionDeleteWindow } from '@aorta-iq/shared';

/** Read-only summary of an electronic prescription, as shown in the EHR. */
export interface PrescriptionSummary {
  id: string;
  prescriptionCode: string | null;
  status: string;
  issuedAt: string;
  doctorFullName: string | null;
  hospitalName: string | null;
  doctorContactNumber: string | null;
  drugAllergies: string | null;
  notes: string | null;
  /** Whether the prescription carries an electronic signature. The signature value itself is never sent. */
  signed: boolean;
  /** True only when the viewing doctor wrote it, it is inside the 24-hour window, and nothing is dispensed. */
  canDelete: boolean;
  /** True when the viewing doctor wrote it: they may create the QR copy of the prescription. */
  canShare: boolean;
  items: {
    drugName: string | null;
    /** Quantity prescribed. */
    amount: number;
    status: string;
    quantityDispensed: number;
    quantityRemaining: number;
    /** Every dispense recorded for this line, oldest first (one per pharmacy visit). */
    dispenses: DispenseEntry[];
  }[];
}

export interface DispenseEntry {
  /** Units given in this dispense. */
  quantity: number;
  pharmacistName: string | null;
  pharmacistLicenseId: string | null;
  pharmacyName: string | null;
  ts: string;
}

/**
 * Loads a patient's electronic prescriptions (newest first) with drug names joined in.
 * `viewerId` marks which rows the viewing doctor may delete; the prescriber's own ID is never returned.
 */
export async function loadPatientPrescriptions(patientId: string, viewerId?: string, limit?: number): Promise<PrescriptionSummary[]> {
  const rxRows = await db
    .select({
      id: prescriptions.id,
      prescriptionCode: prescriptions.prescriptionCode,
      status: prescriptions.status,
      issuedAt: prescriptions.issuedAt,
      doctorFullName: prescriptions.doctorFullName,
      doctorId: prescriptions.doctorId,
      hospitalName: prescriptions.hospitalName,
      doctorContactNumber: prescriptions.doctorContactNumber,
      drugAllergies: prescriptions.drugAllergies,
      notes: prescriptions.notes,
      electronicSignature: prescriptions.electronicSignature,
    })
    .from(prescriptions)
    .where(and(eq(prescriptions.patientId, patientId), isNull(prescriptions.deletedAt)))
    .orderBy(desc(prescriptions.issuedAt))
    .limit(limit ?? 500);
  if (rxRows.length === 0) return [];

  const itemRows = await db
    .select({
      id: prescriptionItems.id,
      prescriptionId: prescriptionItems.prescriptionId,
      amount: prescriptionItems.amount,
      status: prescriptionItems.status,
      quantityDispensed: prescriptionItems.quantityDispensed,
      drugName: drugs.name,
    })
    .from(prescriptionItems)
    .leftJoin(drugs, eq(prescriptionItems.drugId, drugs.id))
    .where(inArray(prescriptionItems.prescriptionId, rxRows.map((r) => r.id)));

  const itemIds = itemRows.map((i) => i.id);
  const dispenseRows = itemIds.length === 0
    ? []
    : await db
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
  // Partial dispensations can span several pharmacies, so keep every dispense per line.
  const dispensesByItem = new Map<string, DispenseEntry[]>();
  for (const d of dispenseRows) {
    const list = dispensesByItem.get(d.itemId) ?? [];
    list.push({
      quantity: d.quantity,
      pharmacistName: d.pharmacistName,
      pharmacistLicenseId: d.pharmacistLicenseId,
      pharmacyName: d.pharmacyName,
      ts: d.ts.toISOString(),
    });
    dispensesByItem.set(d.itemId, list);
  }

  return rxRows.map((rx) => ({
    id: rx.id,
    prescriptionCode: rx.prescriptionCode,
    status: rx.status,
    issuedAt: rx.issuedAt.toISOString(),
    doctorFullName: rx.doctorFullName,
    hospitalName: rx.hospitalName,
    doctorContactNumber: rx.doctorContactNumber,
    drugAllergies: rx.drugAllergies,
    notes: rx.notes,
    signed: Boolean(rx.electronicSignature),
    // Same rule as deletePrescription: the prescribing doctor only, inside the window, nothing dispensed.
    canDelete:
      viewerId !== undefined &&
      rx.doctorId === viewerId &&
      isWithinPrescriptionDeleteWindow(rx.issuedAt) &&
      !itemRows.some((i) => i.prescriptionId === rx.id && (i.status === 'given' || i.quantityDispensed > 0)),
    // The prescribing doctor may open the printable QR copy of their own prescriptions.
    canShare: viewerId !== undefined && rx.doctorId === viewerId,
    items: itemRows
      .filter((i) => i.prescriptionId === rx.id)
      .map((i) => ({
        drugName: i.drugName,
        amount: i.amount,
        status: i.status,
        quantityDispensed: i.quantityDispensed,
        quantityRemaining: Math.max(0, i.amount - i.quantityDispensed),
        dispenses: dispensesByItem.get(i.id) ?? [],
      })),
  }));
}

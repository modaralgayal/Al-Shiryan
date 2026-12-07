import { db } from '../../db/client';
import { prescriptions, prescriptionItems, drugs, pharmacistDispenses } from '../../db/schema';
import { eq, and, isNull, desc, inArray } from 'drizzle-orm';

/** Read-only summary of an electronic prescription, as shown in the EHR. */
export interface PrescriptionSummary {
  id: string;
  prescriptionCode: string | null;
  status: string;
  issuedAt: string;
  doctorFullName: string | null;
  items: {
    drugName: string | null;
    amount: number;
    status: string;
    /** Every dispense recorded for this line, oldest first (one per pharmacy visit). */
    dispenses: DispenseEntry[];
  }[];
}

export interface DispenseEntry {
  pharmacistName: string | null;
  pharmacistLicenseId: string | null;
  pharmacyName: string | null;
  ts: string;
}

/** Loads a patient's electronic prescriptions (newest first) with drug names joined in. */
export async function loadPatientPrescriptions(patientId: string, limit?: number): Promise<PrescriptionSummary[]> {
  const rxRows = await db
    .select({
      id: prescriptions.id,
      prescriptionCode: prescriptions.prescriptionCode,
      status: prescriptions.status,
      issuedAt: prescriptions.issuedAt,
      doctorFullName: prescriptions.doctorFullName,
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
    items: itemRows
      .filter((i) => i.prescriptionId === rx.id)
      .map((i) => ({
        drugName: i.drugName,
        amount: i.amount,
        status: i.status,
        dispenses: dispensesByItem.get(i.id) ?? [],
      })),
  }));
}

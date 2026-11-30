import { db } from '../../db/client';
import { prescriptions, prescriptionItems, drugs } from '../../db/schema';
import { eq, and, isNull, desc, inArray } from 'drizzle-orm';

/** Read-only summary of an electronic prescription, as shown in the EHR. */
export interface PrescriptionSummary {
  id: string;
  prescriptionCode: string | null;
  status: string;
  issuedAt: string;
  doctorFullName: string | null;
  items: { drugName: string | null; amount: number; status: string }[];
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
      prescriptionId: prescriptionItems.prescriptionId,
      amount: prescriptionItems.amount,
      status: prescriptionItems.status,
      drugName: drugs.name,
    })
    .from(prescriptionItems)
    .leftJoin(drugs, eq(prescriptionItems.drugId, drugs.id))
    .where(inArray(prescriptionItems.prescriptionId, rxRows.map((r) => r.id)));

  return rxRows.map((rx) => ({
    id: rx.id,
    prescriptionCode: rx.prescriptionCode,
    status: rx.status,
    issuedAt: rx.issuedAt.toISOString(),
    doctorFullName: rx.doctorFullName,
    items: itemRows
      .filter((i) => i.prescriptionId === rx.id)
      .map((i) => ({ drugName: i.drugName, amount: i.amount, status: i.status })),
  }));
}

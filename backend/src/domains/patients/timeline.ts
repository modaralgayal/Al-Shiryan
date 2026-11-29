import { db } from '../../db/client';
import { prescriptions, prescriptionItems, drugs } from '../../db/schema';
import { eq, and, isNull, desc, inArray } from 'drizzle-orm';
import type { Patient } from '@aorta-iq/shared';

/** Read-only summary of an electronic prescription, as shown in the EHR. */
export interface PrescriptionSummary {
  id: string;
  prescriptionCode: string | null;
  status: string;
  issuedAt: string;
  doctorFullName: string | null;
  items: { drugName: string | null; amount: number; status: string }[];
}

type TimelineKind = 'encounter' | 'prescription' | 'lab' | 'imaging';

export interface TimelineEvent {
  kind: TimelineKind;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  title: string;
  detail?: string;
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

/**
 * Chronological timeline (newest first) of visits, prescriptions, lab results and
 * imaging. Pure: takes already-loaded data so it can be unit-tested.
 */
export function buildTimeline(
  sections: Pick<Patient, 'encounters' | 'labTests' | 'radiology'>,
  rxs: PrescriptionSummary[],
): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const e of sections.encounters) {
    events.push({
      kind: 'encounter',
      date: e.visitDate,
      title: e.diagnosis?.trim() || 'Visit',
      detail: e.symptoms?.trim() || undefined,
    });
  }
  for (const l of sections.labTests) {
    const result = l.result?.trim() || (l.value !== undefined ? `${l.value}${l.unit ? ` ${l.unit}` : ''}` : undefined);
    events.push({ kind: 'lab', date: l.reportedAt, title: l.testName, detail: result });
  }
  for (const r of sections.radiology) {
    events.push({
      kind: 'imaging',
      date: r.reportedAt,
      title: [r.modality.toUpperCase(), r.bodyPart?.trim()].filter(Boolean).join(' · '),
      detail: r.report?.trim() || undefined,
    });
  }
  for (const rx of rxs) {
    const drugNames = rx.items.map((i) => i.drugName).filter(Boolean).join(', ');
    events.push({
      kind: 'prescription',
      date: rx.issuedAt.slice(0, 10),
      title: rx.prescriptionCode ?? 'Prescription',
      detail: drugNames || undefined,
    });
  }

  return events.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

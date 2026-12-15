import { db } from '../../db/client';
import { prescriptions, prescriptionItems, pharmacistDispenses } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { audit } from '../../services/auditLog';
import type { DispenseInput, DispenseLine, PrescriptionStatus } from '@aorta-iq/shared';

/** A line counts as having been dispensed in some part once any units have left the pharmacy. */
function touched(item: { status: string; quantityDispensed?: number | null }): boolean {
  return item.status === 'given' || (item.quantityDispensed ?? 0) > 0;
}

/**
 * Pure: derive prescription status from per-item state. `active` while nothing has been given,
 * `completed` once every line is fully given, `partial` in between (some units given, some still
 * remaining on a line).
 */
export function computePrescriptionStatus(
  items: { status: string; quantityDispensed?: number | null }[],
): PrescriptionStatus {
  if (items.length === 0) return 'active';
  if (!items.some(touched)) return 'active';
  if (items.every((i) => i.status === 'given')) return 'completed';
  return 'partial';
}

/**
 * Pharmacist dispenses a quantity of one or more lines. Runs inside a single transaction so the
 * prescription status is always consistent with its lines. A line can be given in part: its
 * unused remainder stays `pending` (still active), and the line is marked `given` only when its
 * full prescribed amount has been dispensed. The prescription stays `active`/`partial` until ALL
 * lines are `given`, then flips to `completed`.
 * `pharmacistId` is the authenticated account (recorded as the actor in the audit log).
 * The dispensing signature (pharmacist name, professional ID, pharmacy) is entered for each
 * dispense because one pharmacy can have several pharmacists working.
 */
export async function dispense(
  pharmacistId: string,
  prescriptionId: string,
  lines: DispenseLine[],
  signature: DispenseInput,
) {
  // The same line listed twice would be dispensed twice.
  if (new Set(lines.map((l) => l.itemId)).size !== lines.length) {
    throw Object.assign(new Error('duplicate_item'), { statusCode: 400 });
  }
  return db.transaction(async (tx) => {
    const items = await tx
      .select()
      .from(prescriptionItems)
      .where(and(eq(prescriptionItems.prescriptionId, prescriptionId)));
    const byId = new Map(items.map((i) => [i.id, i]));
    const invalid = lines.filter((l) => !byId.has(l.itemId));
    if (invalid.length > 0) {
      throw Object.assign(new Error('item_not_on_prescription'), { statusCode: 400 });
    }
    for (const line of lines) {
      const item = byId.get(line.itemId)!;
      const remaining = item.amount - item.quantityDispensed;
      // A fully given line is refused (earlier request, another pharmacist): the whole dispense rolls back.
      if (item.status !== 'pending' || remaining <= 0) {
        throw Object.assign(new Error('item_already_given'), { statusCode: 409 });
      }
      if (line.quantity > remaining) {
        throw Object.assign(new Error('quantity_exceeds_remaining'), { statusCode: 400 });
      }
    }
    for (const line of lines) {
      const item = byId.get(line.itemId)!;
      const newDispensed = item.quantityDispensed + line.quantity;
      const fullyGiven = newDispensed >= item.amount;
      // The quantity is re-checked by the database, so two concurrent requests cannot both
      // dispense the same units.
      const flipped = await tx
        .update(prescriptionItems)
        .set({
          quantityDispensed: newDispensed,
          status: fullyGiven ? 'given' : 'pending',
          givenBy: pharmacistId,
          givenAt: new Date(),
        })
        .where(
          and(
            eq(prescriptionItems.id, line.itemId),
            eq(prescriptionItems.status, 'pending'),
            eq(prescriptionItems.quantityDispensed, item.quantityDispensed),
          ),
        )
        .returning({ id: prescriptionItems.id });
      if (flipped.length === 0) {
        throw Object.assign(new Error('item_already_given'), { statusCode: 409 });
      }
      await tx.insert(pharmacistDispenses).values({
        prescriptionItemId: line.itemId,
        pharmacistId,
        pharmacistName: signature.pharmacistName,
        pharmacistLicenseId: signature.pharmacistLicenseId,
        pharmacyName: signature.pharmacyName,
        quantityGiven: line.quantity,
      });
    }
    const updated = await tx
      .select()
      .from(prescriptionItems)
      .where(eq(prescriptionItems.prescriptionId, prescriptionId));
    const status = computePrescriptionStatus(updated);
    await tx.update(prescriptions).set({ status }).where(eq(prescriptions.id, prescriptionId));
    await audit(pharmacistId, 'prescription_dispensed', 'prescriptions', prescriptionId, {
      lines: lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity })),
      pharmacistName: signature.pharmacistName,
      pharmacyName: signature.pharmacyName,
    });
    return { status };
  });
}

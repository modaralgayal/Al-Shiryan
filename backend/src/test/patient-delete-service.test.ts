import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/auditLog', () => ({ audit: vi.fn(async () => {}) }));
vi.mock('../db/client', () => {
  const db: any = {};
  return { db, pool: { end: () => {} } };
});

import { db } from '../db/client';
import { audit } from '../services/auditLog';
import { deletePatient } from '../domains/patients/service';

/** Records every update so the test can check what was soft-deleted. */
function fakeTx(live: { id: string }[], patientRow: any) {
  const updates: { set: any }[] = [];
  const tx: any = {
    select: () => ({
      from: () => ({
        where: () => Object.assign(Promise.resolve(live), { limit: () => Promise.resolve(patientRow ? [patientRow] : []) }),
      }),
    }),
    update: () => ({
      set: (values: any) => {
        updates.push({ set: values });
        return { where: () => Promise.resolve() };
      },
    }),
  };
  (db as any).select = tx.select;
  (db as any).update = tx.update;
  (db as any).transaction = vi.fn(async (fn: any) => fn(tx));
  return updates;
}

describe('deletePatient (soft delete)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns not_found and changes nothing for an unknown patient', async () => {
    const updates = fakeTx([], null);
    expect(await deletePatient('missing', 'admin1')).toBe('not_found');
    expect(updates).toHaveLength(0);
    expect(audit).not.toHaveBeenCalled();
  });

  it('soft-deletes the prescriptions and then the patient, and audits it', async () => {
    const updates = fakeTx([], { id: 'p1', patientId: 'IQ-EREG-163' });
    expect(await deletePatient('p1', 'admin1')).toBe('deleted');
    expect(updates).toHaveLength(2);
    expect(updates[0]!.set.deletedAt).toBeInstanceOf(Date);
    expect(updates[1]!.set.deletedAt).toBeInstanceOf(Date);
    expect(audit).toHaveBeenCalledWith('admin1', 'patient_delete', 'patients', 'p1', { patientId: 'IQ-EREG-163' });
  });
});

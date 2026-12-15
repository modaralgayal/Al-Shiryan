import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/auditLog', () => ({ audit: vi.fn() }));
vi.mock('../domains/patients/service', () => ({ createPatient: vi.fn() }));
vi.mock('../db/client', () => {
  const db: any = {};
  return { db, pool: { end: () => {} } };
});

import { db } from '../db/client';
import { revisePrescription } from '../domains/prescriptions/service';

const rx = { id: 'rx1', patientId: 'p1', patientCode: 'PT-1', doctorId: 'd1', status: 'active' };
const input = { items: [] } as any;

/** Sets what the two reads inside revisePrescription return: the prescription row, then its items. */
function setup(rxRow: any, items: any[]) {
  const update = vi.fn(() => ({ set: () => ({ where: () => Promise.resolve() }) }));
  const insert = vi.fn();
  (db as any).select = vi.fn(() => ({
    from: () => ({
      where: () => Object.assign(Promise.resolve(items), { limit: () => Promise.resolve(rxRow ? [rxRow] : []) }),
    }),
  }));
  (db as any).update = update;
  (db as any).insert = insert;
  return { update, insert };
}

describe('revisePrescription — refuses once anything has been dispensed', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns already_dispensed when an item is fully given', async () => {
    const { update, insert } = setup(rx, [{ id: 'i1', amount: 2, status: 'given', quantityDispensed: 2 }]);
    expect(await revisePrescription('rx1', input, 'd1')).toBe('already_dispensed');
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('returns already_dispensed when an item is only partly dispensed', async () => {
    const { update, insert } = setup(rx, [{ id: 'i1', amount: 5, status: 'pending', quantityDispensed: 2 }]);
    expect(await revisePrescription('rx1', input, 'd1')).toBe('already_dispensed');
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('returns null when the prescription does not exist', async () => {
    setup(null, []);
    expect(await revisePrescription('missing', input, 'd1')).toBeNull();
  });
});

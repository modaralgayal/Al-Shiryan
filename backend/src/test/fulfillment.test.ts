import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/auditLog', () => ({ audit: vi.fn() }));
vi.mock('../db/client', () => {
  const db: any = { transaction: null };
  return { db, pool: { end: () => {} } };
});

import { db } from '../db/client';
import { audit } from '../services/auditLog';
import { computePrescriptionStatus, dispense } from '../domains/pharmacist/service';

describe('computePrescriptionStatus', () => {
  it('active when nothing given', () => {
    expect(computePrescriptionStatus([{ status: 'pending', quantityDispensed: 0 }, { status: 'pending', quantityDispensed: 0 }])).toBe('active');
  });
  it('partial when a line is only part-dispensed', () => {
    expect(computePrescriptionStatus([{ status: 'pending', quantityDispensed: 2 }, { status: 'pending', quantityDispensed: 0 }])).toBe('partial');
  });
  it('partial when some lines are given and others untouched', () => {
    expect(computePrescriptionStatus([{ status: 'given', quantityDispensed: 3 }, { status: 'pending', quantityDispensed: 0 }])).toBe('partial');
  });
  it('completed only when every line is fully given', () => {
    expect(computePrescriptionStatus([{ status: 'given', quantityDispensed: 3 }, { status: 'given', quantityDispensed: 1 }])).toBe('completed');
  });
  it('active when empty', () => {
    expect(computePrescriptionStatus([])).toBe('active');
  });
});

/** Dispense signature as the pharmacist enters it in the form. */
const SIG = {
  pharmacistName: 'Sara Ali',
  pharmacistLicenseId: 'PH-778',
  pharmacyName: 'Al Shifa Pharmacy',
};
const LINES = (ids: string[], qty = 1) => ids.map((itemId) => ({ itemId, quantity: qty }));

type Item = { id: string; amount: number; quantityDispensed: number; status: string; givenBy: string | null; givenAt: Date | null };
const line = (id: string, amount: number, dispensed = 0): Item => ({
  id,
  amount,
  quantityDispensed: dispensed,
  status: dispensed >= amount ? 'given' : 'pending',
  givenBy: null,
  givenAt: null,
});

/**
 * Fake transaction. Reads return the current items. Each update applies to the item at the same
 * position as the line being dispensed (the service walks lines in the order given).
 */
function fakeDb(items: Item[]) {
  const inserted: any[] = [];
  let current = items.map((i) => ({ ...i }));
  let cursor = 0;
  (db as any).transaction = vi.fn(async (fn: any) => {
    const tx = {
      select: () => ({ from: () => ({ where: () => current }) }),
      update: () => ({
        set: (vals: any) => ({
          where: () => {
            current[cursor] = { ...current[cursor], ...vals };
            cursor += 1;
            return { returning: async () => [{ id: 'row' }] };
          },
        }),
      }),
      insert: () => ({
        values: (row: any) => {
          inserted.push(row);
          return {};
        },
      }),
    };
    return fn(tx);
  });
  return { inserted, state: () => current };
}

describe('dispense (transaction)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('throws 400 when a line is not on the prescription', async () => {
    fakeDb([line('i1', 2)]);
    await expect(dispense('ph1', 'rx1', LINES(['not-real']), { ...SIG, items: LINES(['not-real']) } as any)).rejects.toMatchObject({ statusCode: 400 });
    expect(audit).not.toHaveBeenCalled();
  });

  it('gives a part of a line: the rest stays pending and the prescription is partial', async () => {
    const { inserted, state } = fakeDb([line('i1', 5), line('i2', 1)]);
    const res = await dispense('ph1', 'rx1', [{ itemId: 'i1', quantity: 3 }], { ...SIG, items: [] } as any);
    expect(res.status).toBe('partial');
    expect(state()[0]).toMatchObject({ quantityDispensed: 3, status: 'pending' });
    expect(inserted[0]).toMatchObject({ prescriptionItemId: 'i1', quantityGiven: 3 });
  });

  it('a second part completes the line once the full amount is given', async () => {
    fakeDb([line('i1', 5, 3)]);
    const res = await dispense('ph1', 'rx1', [{ itemId: 'i1', quantity: 2 }], { ...SIG, items: [] } as any);
    expect(res.status).toBe('completed');
  });

  it('refuses more than the remaining quantity (400) and changes nothing', async () => {
    const { inserted } = fakeDb([line('i1', 5, 3)]);
    await expect(
      dispense('ph1', 'rx1', [{ itemId: 'i1', quantity: 3 }], { ...SIG, items: [] } as any),
    ).rejects.toMatchObject({ statusCode: 400, message: 'quantity_exceeds_remaining' });
    expect(inserted).toHaveLength(0);
    expect(audit).not.toHaveBeenCalled();
  });

  it('marks lines given in full and recomputes to completed', async () => {
    fakeDb([line('i1', 1), line('i2', 2)]);
    const res = await dispense('ph1', 'rx1', [{ itemId: 'i1', quantity: 1 }, { itemId: 'i2', quantity: 2 }], { ...SIG, items: [] } as any);
    expect(res.status).toBe('completed');
    expect(audit).toHaveBeenCalledWith('ph1', 'prescription_dispensed', 'prescriptions', 'rx1', {
      lines: [
        { itemId: 'i1', quantity: 1 },
        { itemId: 'i2', quantity: 2 },
      ],
      pharmacistName: 'Sara Ali',
      pharmacyName: 'Al Shifa Pharmacy',
    });
  });

  it('signature on dispense = the pharmacist name, ID and pharmacy entered for this dispense', async () => {
    const { inserted } = fakeDb([line('i1', 2)]);
    await dispense('ph1', 'rx1', [{ itemId: 'i1', quantity: 1 }], { ...SIG, items: [] } as any);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      pharmacistId: 'ph1',
      pharmacistName: 'Sara Ali',
      pharmacistLicenseId: 'PH-778',
      pharmacyName: 'Al Shifa Pharmacy',
      quantityGiven: 1,
    });
  });

  it('refuses a line that is already fully given (409) and changes nothing', async () => {
    fakeDb([line('i1', 2, 2)]);
    await expect(dispense('ph1', 'rx1', LINES(['i1']), { ...SIG, items: [] } as any)).rejects.toMatchObject({ statusCode: 409 });
    expect(audit).not.toHaveBeenCalled();
  });

  it('refuses the same line listed twice (400)', async () => {
    await expect(dispense('ph1', 'rx1', LINES(['i1', 'i1']), { ...SIG, items: [] } as any)).rejects.toMatchObject({ statusCode: 400 });
  });
});

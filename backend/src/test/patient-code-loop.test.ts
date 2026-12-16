import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/auditLog', () => ({ audit: vi.fn() }));
vi.mock('../db/client', () => {
  const db: any = {};
  return { db, pool: { end: () => {} } };
});

import { db } from '../db/client';
import { assignPatientCode } from '../domains/patients/service';
import { isPatientCode } from '../domains/patients/codes';

/** Each lookup returns a taken row for the first `takenCount` calls, then none. */
function lookups(takenCount: number) {
  const select = vi.fn(() => ({
    from: () => ({
      where: () => ({
        limit: () => Promise.resolve(select.mock.calls.length <= takenCount ? [{ id: 'x' }] : []),
      }),
    }),
  }));
  (db as any).select = select;
  return select;
}

describe('assignPatientCode — duplicate loop', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the first candidate when it is free', async () => {
    const select = lookups(0);
    const code = await assignPatientCode();
    expect(isPatientCode(code)).toBe(true);
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('keeps generating until it finds a free ID after duplicates', async () => {
    const select = lookups(3);
    const code = await assignPatientCode();
    expect(isPatientCode(code)).toBe(true);
    expect(select).toHaveBeenCalledTimes(4);
  });

  it('gives up with a 500 after the safety limit if every ID is taken', async () => {
    lookups(Number.POSITIVE_INFINITY);
    await expect(assignPatientCode()).rejects.toMatchObject({ message: 'patient_code_exhausted', statusCode: 500 });
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';

// EHR entries (visits, allergies, medications, labs, radiology) share one 24-hour edit window.
// Visits can also be changed only by the doctor who recorded them.
const h = vi.hoisted(() => ({
  row: undefined as Record<string, unknown> | undefined,
  written: undefined as Record<string, unknown> | undefined,
}));

vi.mock('../db/client', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({ limit: async () => (h.row ? [h.row] : []) }),
      }),
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        h.written = values;
        return {
          where: () => ({
            returning: async () => [{ ...h.row, sections: values.sections, updatedAt: new Date() }],
          }),
        };
      },
    }),
  },
}));
vi.mock('../services/auditLog', () => ({ audit: vi.fn(async () => {}) }));

import { updatePatient } from '../domains/patients/service';

const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
const AUTHOR = '33333333-3333-4333-8333-333333333333';
const OTHER_DOCTOR = '44444444-4444-4444-8444-444444444444';
const HOUR = 60 * 60 * 1000;

function rowWith(sections: Record<string, unknown[]>) {
  return {
    id: PATIENT_ID,
    patientId: 'IQ-ABCDEFGHJKMN',
    name: 'Test Patient',
    gender: 'female',
    dateOfBirth: '1990-01-01',
    contactNumber: '123',
    sections: { medicalHistory: {}, encounters: [], allergies: [], currentMedications: [], labTests: [], radiology: [], documents: [], ...sections },
    createdAt: new Date(),
    createdBy: AUTHOR,
    deletedAt: null,
  };
}

const visit = (over: Record<string, unknown> = {}) => ({
  facilityName: 'Clinic A',
  visitDate: '2025-01-10',
  diagnosis: 'Flu',
  ...over,
});
type Saved = Record<string, Record<string, unknown>[]>;
/** First saved entry of one section. Throws if nothing was written, so the test fails clearly. */
function firstSaved(section: string): Record<string, unknown> {
  const list = (h.written!.sections as Saved)[section];
  if (!list || !list[0]) throw new Error(`no saved ${section}`);
  return list[0];
}

describe('EHR entries: 24-hour window and visit author', () => {
  beforeEach(() => {
    h.row = undefined;
    h.written = undefined;
  });

  it('stamps a new visit with the time and the saving doctor', async () => {
    h.row = rowWith({});
    await updatePatient(PATIENT_ID, { encounters: [visit()] }, AUTHOR);
    const e = firstSaved('encounters');
    expect(e.recordedAt).toBeTruthy();
    expect(e.recordedBy).toBe(AUTHOR);
  });

  it('lets the author change a visit inside the window and keeps its stamps', async () => {
    const recordedAt = new Date(Date.now() - 2 * HOUR).toISOString();
    h.row = rowWith({ encounters: [visit({ recordedAt, recordedBy: AUTHOR })] });
    await updatePatient(PATIENT_ID, { encounters: [visit({ diagnosis: 'Pneumonia' })] }, AUTHOR);
    const e = firstSaved('encounters');
    expect(e.diagnosis).toBe('Pneumonia');
    expect(e.recordedAt).toBe(recordedAt);
    expect(e.recordedBy).toBe(AUTHOR);
  });

  it('refuses a change to a visit by another doctor, even inside the window', async () => {
    const recordedAt = new Date(Date.now() - 2 * HOUR).toISOString();
    h.row = rowWith({ encounters: [visit({ recordedAt, recordedBy: AUTHOR })] });
    await expect(
      updatePatient(PATIENT_ID, { encounters: [visit({ diagnosis: 'Changed' })] }, OTHER_DOCTOR),
    ).rejects.toThrow('not_entry_author');
    expect(h.written).toBeUndefined();
  });

  it('refuses a change to a visit after the window has closed', async () => {
    const recordedAt = new Date(Date.now() - 25 * HOUR).toISOString();
    h.row = rowWith({ encounters: [visit({ recordedAt, recordedBy: AUTHOR })] });
    await expect(
      updatePatient(PATIENT_ID, { encounters: [visit({ diagnosis: 'Changed' })] }, AUTHOR),
    ).rejects.toThrow('edit_window_closed');
  });

  it('keeps a legacy visit with no author or timestamp editable (pre-launch clean-up)', async () => {
    h.row = rowWith({ encounters: [visit()] });
    await updatePatient(PATIENT_ID, { encounters: [visit({ diagnosis: 'Changed' })] }, AUTHOR);
    expect(firstSaved('encounters').diagnosis).toBe('Changed');
  });

  it('keeps a legacy allergy editable', async () => {
    // Stored before allergy types became lists: a single string.
    h.row = rowWith({ allergies: [{ type: 'drug', substance: 'Penicillin' } as any] });
    await updatePatient(PATIENT_ID, { allergies: [{ type: ['drug'], substance: 'Penicillin', severity: 'severe' }] }, AUTHOR);
    expect(
      (h.written!.sections as Saved).allergies![0]!.severity,
    ).toBe('severe');
  });

  it('applies the 24-hour window to allergies: refused after it closes', async () => {
    const recordedAt = new Date(Date.now() - 25 * HOUR).toISOString();
    const allergy = { type: ['drug' as const], substance: 'Penicillin', recordedAt };
    h.row = rowWith({ allergies: [allergy] });
    await expect(
      updatePatient(PATIENT_ID, { allergies: [{ ...allergy, severity: 'severe' }] }, AUTHOR),
    ).rejects.toThrow('edit_window_closed');
  });

  it('allows a medication change inside the window and keeps its stamp', async () => {
    const recordedAt = new Date(Date.now() - 1 * HOUR).toISOString();
    h.row = rowWith({ currentMedications: [{ name: 'Metformin', recordedAt }] });
    await updatePatient(PATIENT_ID, { currentMedications: [{ name: 'Metformin', dose: '500 mg' }] }, AUTHOR);
    const m = firstSaved('currentMedications');
    expect(m.dose).toBe('500 mg');
    expect(m.recordedAt).toBe(recordedAt);
  });

  it('accepts a medication with no name and stamps it', async () => {
    h.row = rowWith({});
    await updatePatient(PATIENT_ID, { currentMedications: [{ dose: '1 tablet at night' }] }, AUTHOR);
    const m = firstSaved('currentMedications');
    expect(m.recordedAt).toBeTruthy();
    expect(m.name).toBeUndefined();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';

// The medical history card follows the same 24-hour rule as visits: the first save with content
// starts the window, changed saves are refused after it closes, unchanged saves always go through.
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
const HOUR = 60 * 60 * 1000;

function rowWith(medicalHistory: Record<string, unknown>) {
  return {
    id: PATIENT_ID,
    patientId: 'IQ-ABCDEFGHJKMN',
    name: 'Test Patient',
    gender: 'female',
    dateOfBirth: '1990-01-01',
    contactNumber: '123',
    sections: { medicalHistory, encounters: [], allergies: [], currentMedications: [], labTests: [], radiology: [], documents: [] },
    createdAt: new Date(),
    createdBy: '22222222-2222-4222-8222-222222222222',
    deletedAt: null,
  };
}

const card = (over: Record<string, unknown> = {}) => ({ chronicDiseases: 'Asthma', previousDiseases: '', surgeries: '', ...over });

describe('medical history 24-hour edit window', () => {
  beforeEach(() => {
    h.row = undefined;
    h.written = undefined;
    vi.useRealTimers();
  });

  it('stamps recordedAt on the first save with content', async () => {
    h.row = rowWith({});
    await updatePatient(PATIENT_ID, { medicalHistory: card() }, 'u1');
    const saved = (h.written!.sections as { medicalHistory: Record<string, string> }).medicalHistory;
    expect(saved.recordedAt).toBeTruthy();
    expect(saved.savedAt).toBeTruthy();
    expect(saved.chronicDiseases).toBe('Asthma');
  });

  it('does not stamp an empty card', async () => {
    h.row = rowWith({});
    await updatePatient(PATIENT_ID, { medicalHistory: card({ chronicDiseases: '' }) }, 'u1');
    const saved = (h.written!.sections as { medicalHistory: Record<string, string> }).medicalHistory;
    expect(saved.recordedAt).toBeUndefined();
  });

  it('allows a changed edit inside the window and keeps the original recordedAt', async () => {
    const recordedAt = new Date(Date.now() - 2 * HOUR).toISOString();
    h.row = rowWith({ ...card(), recordedAt, savedAt: recordedAt });
    await updatePatient(PATIENT_ID, { medicalHistory: card({ chronicDiseases: 'Asthma, hypertension' }) }, 'u1');
    const saved = (h.written!.sections as { medicalHistory: Record<string, string> }).medicalHistory;
    expect(saved.chronicDiseases).toBe('Asthma, hypertension');
    expect(saved.recordedAt).toBe(recordedAt);
  });

  it('refuses a changed edit after the window has closed', async () => {
    const recordedAt = new Date(Date.now() - 25 * HOUR).toISOString();
    h.row = rowWith({ ...card(), recordedAt, savedAt: recordedAt });
    await expect(
      updatePatient(PATIENT_ID, { medicalHistory: card({ surgeries: 'Appendectomy' }) }, 'u1'),
    ).rejects.toThrow('edit_window_closed');
    expect(h.written).toBeUndefined();
  });

  it('accepts an unchanged re-save after the window has closed and keeps the stamps', async () => {
    const recordedAt = new Date(Date.now() - 25 * HOUR).toISOString();
    h.row = rowWith({ ...card(), recordedAt, savedAt: recordedAt });
    await updatePatient(PATIENT_ID, { medicalHistory: card() }, 'u1');
    const saved = (h.written!.sections as { medicalHistory: Record<string, string> }).medicalHistory;
    expect(saved.recordedAt).toBe(recordedAt);
    expect(saved.savedAt).toBe(recordedAt);
  });

  it('keeps legacy content without a timestamp editable (pre-launch clean-up)', async () => {
    h.row = rowWith(card());
    await updatePatient(PATIENT_ID, { medicalHistory: card({ previousDiseases: 'Measles' }) }, 'u1');
    const saved = (h.written!.sections as { medicalHistory: Record<string, string> }).medicalHistory;
    expect(saved.previousDiseases).toBe('Measles');
  });
});

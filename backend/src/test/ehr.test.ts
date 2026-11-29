import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { makePatientCode, isPatientCode } from '../domains/patients/codes';
import { buildLabTrends, normalizeTestName } from '../domains/patients/labs';
import {
  generateQrToken,
  hashQrToken,
  qrStatus,
  QR_MAX_ATTEMPTS,
  QR_TOKEN_PATTERN,
} from '../domains/qr/tokens';
import { ageFromDateOfBirth, PATIENT_CODE_ALPHABET } from '@aorta-iq/shared';

// ---------------------------------------------------------------------------
// Patient ID Number
// ---------------------------------------------------------------------------
describe('Patient ID Number generator', () => {
  it('produces PT- plus 12 characters from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = makePatientCode();
      expect(code).toMatch(/^PT-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{12}$/);
      expect(isPatientCode(code)).toBe(true);
    }
  });

  it('never uses look-alike characters (0, O, 1, I, L)', () => {
    for (const ch of ['0', 'O', '1', 'I', 'L']) {
      expect(PATIENT_CODE_ALPHABET.includes(ch)).toBe(false);
    }
  });

  it('does not collide across a large sample', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 20000; i++) seen.add(makePatientCode());
    expect(seen.size).toBe(20000);
  });

  it('rejects malformed IDs', () => {
    expect(isPatientCode('PT-2026-482913')).toBe(false); // legacy format
    expect(isPatientCode('pt-k7m2qxw9rt4h')).toBe(false); // wrong case
    expect(isPatientCode('PT-K7M2QXW9RT4')).toBe(false); // too short
    expect(isPatientCode('PT-K7M2QXW9RT40')).toBe(false); // 0 is not in the alphabet
  });
});

// ---------------------------------------------------------------------------
// QR tokens: expiry, attempt limit, hashing, identity check
// ---------------------------------------------------------------------------
describe('QR token', () => {
  it('is 32 random bytes encoded as 43 URL-safe characters', () => {
    const { token } = generateQrToken();
    expect(token).toHaveLength(43);
    expect(QR_TOKEN_PATTERN.test(token)).toBe(true);
  });

  it('is unique per generation and stored only as a hash', () => {
    const a = generateQrToken();
    const b = generateQrToken();
    expect(a.token).not.toBe(b.token);
    expect(a.tokenHash).toBe(hashQrToken(a.token));
    expect(a.tokenHash).not.toContain(a.token);
    expect(a.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('is valid before expiry and expired at or after it', () => {
    const expiresAt = new Date('2026-01-01T10:15:00Z');
    const base = { expiresAt, attempts: 0, maxAttempts: QR_MAX_ATTEMPTS };
    expect(qrStatus(base, new Date('2026-01-01T10:14:59Z'))).toBe('valid');
    expect(qrStatus(base, new Date('2026-01-01T10:15:00Z'))).toBe('expired');
    expect(qrStatus(base, new Date('2026-01-01T11:00:00Z'))).toBe('expired');
  });

  it('locks after the maximum number of verification attempts', () => {
    const expiresAt = new Date(Date.now() + 60_000);
    expect(qrStatus({ expiresAt, attempts: QR_MAX_ATTEMPTS - 1, maxAttempts: QR_MAX_ATTEMPTS })).toBe('valid');
    expect(qrStatus({ expiresAt, attempts: QR_MAX_ATTEMPTS, maxAttempts: QR_MAX_ATTEMPTS })).toBe('locked');
  });

  it('reports expired ahead of locked when both apply', () => {
    const past = new Date(Date.now() - 1000);
    expect(qrStatus({ expiresAt: past, attempts: 99, maxAttempts: 5 })).toBe('expired');
  });
});

// ---------------------------------------------------------------------------
// Derived age, lab trends, timeline
// ---------------------------------------------------------------------------
describe('age from date of birth', () => {
  it('counts whole years and respects the birthday', () => {
    const today = new Date('2026-06-15T00:00:00Z');
    expect(ageFromDateOfBirth('1990-06-15', today)).toBe(36);
    expect(ageFromDateOfBirth('1990-06-16', today)).toBe(35);
    expect(ageFromDateOfBirth(null, today)).toBeNull();
    expect(ageFromDateOfBirth('not-a-date', today)).toBeNull();
  });
});

describe('lab trends', () => {
  const labs = [
    { testName: 'HbA1c', value: 7.4, unit: '%', reportedAt: '2025-03-01' },
    { testName: 'Hemoglobin A1c', value: 8.1, unit: '%', reportedAt: '2024-01-10' },
    { testName: 'Hemoglobin', result: '13.2', unit: 'g/dL', reportedAt: '2025-02-01' },
    { testName: 'Serum Creatinine', value: 1.1, unit: 'mg/dL', reportedAt: '2025-01-05' },
    { testName: 'Creatinine', result: 'pending', reportedAt: '2025-04-01' },
  ];

  it('normalises test names for comparison', () => {
    expect(normalizeTestName('  HbA1c  ')).toBe('hba1c');
    expect(normalizeTestName('Hemoglobin (Hb)')).toBe('hemoglobin hb');
  });

  it('builds one series per configured analyte, oldest first', () => {
    const series = buildLabTrends(labs as never);
    const hba1c = series.find((s) => s.key === 'hba1c')!;
    // "Hemoglobin A1c" is a configured alias of HbA1c, so both rows land in this series.
    expect(hba1c.points).toEqual([
      { date: '2024-01-10', value: 8.1 },
      { date: '2025-03-01', value: 7.4 },
    ]);
    expect(hba1c.unit).toBe('%');
  });

  it('does not count "Hemoglobin A1c" as hemoglobin', () => {
    const hgb = buildLabTrends(labs as never).find((s) => s.key === 'hemoglobin')!;
    expect(hgb.points).toEqual([{ date: '2025-02-01', value: 13.2 }]);
  });

  it('skips non-numeric results and keeps series for analytes with no data', () => {
    const creat = buildLabTrends(labs as never).find((s) => s.key === 'creatinine')!;
    expect(creat.points).toEqual([{ date: '2025-01-05', value: 1.1 }]);
    const empty = buildLabTrends([] as never);
    expect(empty.every((s) => s.points.length === 0)).toBe(true);
  });
});

describe('timeline', () => {
  it('orders visits, labs, imaging and prescriptions newest first', async () => {
    // The route-level mock below replaces this module for the whole file, so load the real one.
    const { buildTimeline } = await vi.importActual<typeof import('../domains/patients/timeline')>(
      '../domains/patients/timeline',
    );
    const events = buildTimeline(
      {
        encounters: [{ visitDate: '2024-05-01', diagnosis: 'Hypertension' }],
        labTests: [{ testName: 'HbA1c', value: 6.9, unit: '%', reportedAt: '2025-02-02' }],
        radiology: [{ modality: 'xray', bodyPart: 'Chest', reportedAt: '2025-06-03' }],
      } as never,
      [
        {
          id: 'rx1',
          prescriptionCode: 'RX-1',
          status: 'active',
          issuedAt: '2025-01-20T09:00:00.000Z',
          doctorFullName: 'Dr X',
          items: [{ drugName: 'Metformin', amount: 1, status: 'pending' }],
        },
      ],
    );
    expect(events.map((e) => e.kind)).toEqual(['imaging', 'lab', 'prescription', 'encounter']);
    expect(events[2]!.date).toBe('2025-01-20');
    expect(events[2]!.detail).toBe('Metformin');
  });
});

// ---------------------------------------------------------------------------
// Access control through the real routers (service layer mocked)
// ---------------------------------------------------------------------------
vi.mock('../middleware/authenticate', () => ({
  authenticate: (req: any, res: any, next: any) => {
    const raw = req.headers['x-user'];
    if (!raw) return res.status(401).json({ error: 'unauthenticated' });
    req.user = JSON.parse(raw);
    next();
  },
}));
vi.mock('../domains/patients/service', () => ({
  createPatient: vi.fn(async () => ({ id: '11111111-1111-4111-8111-111111111111', patientId: 'PT-K7M2QXW9RT4H' })),
  listPatients: vi.fn(async () => []),
  getPatientRow: vi.fn(async () => ({
    id: '11111111-1111-4111-8111-111111111111',
    patientId: 'PT-K7M2QXW9RT4H',
    name: 'Test',
    gender: 'female',
    dateOfBirth: '1990-01-01',
    contactNumber: '1',
    sections: {},
    createdBy: 'd1',
    createdAt: new Date(),
  })),
  updatePatient: vi.fn(async () => ({ id: '11111111-1111-4111-8111-111111111111' })),
  toPatientView: vi.fn((row: any) => ({ id: row.id, patientId: row.patientId, name: row.name })),
}));
vi.mock('../domains/patients/timeline', () => ({
  loadPatientPrescriptions: vi.fn(async () => []),
  buildTimeline: vi.fn(() => []),
}));
vi.mock('../domains/qr/service', () => ({
  createQrAccess: vi.fn(async () => ({ token: 'x'.repeat(43), expiresAt: new Date(Date.now() + 60_000) })),
  getQrSummary: vi.fn(async () => ({ ok: false, reason: 'locked' })),
  createPrescriptionQrAccess: vi.fn(async () => 'not_found'),
}));
vi.mock('../domains/prescriptions/service', () => ({
  createPrescription: vi.fn(),
  listPrescriptions: vi.fn(async () => []),
  getPrescription: vi.fn(),
  cancelPrescription: vi.fn(),
  revisePrescription: vi.fn(),
  listFulfillablePrescriptions: vi.fn(async () => []),
  makePrescriptionCode: vi.fn(() => 'RX-2026-000001'),
}));
vi.mock('../domains/pharmacist/service', () => ({ dispense: vi.fn(async () => ({ status: 'partial' })) }));
vi.mock('../services/inviteLinks', () => ({ createInvite: vi.fn(async () => 'tok') }));
vi.mock('../services/auditLog', () => ({ audit: vi.fn(async () => {}) }));

import { createApp } from '../core/bootstrap';

const app = createApp();
const user = (role: string, id = 'u1') =>
  JSON.stringify({ id, role, email: 'e@x.com', fullName: '', status: 'active', invitedBy: null, createdAt: new Date().toISOString() });

describe('EHR access by role', () => {
  it('pharmacist gets no EHR access (list, record, timeline, lab trends)', async () => {
    const h = { 'x-user': user('pharmacist') };
    expect((await request(app).get('/api/patients').set(h)).status).toBe(403);
    expect((await request(app).get('/api/patients/11111111-1111-4111-8111-111111111111').set(h)).status).toBe(403);
    expect((await request(app).get('/api/patients/11111111-1111-4111-8111-111111111111/timeline').set(h)).status).toBe(403);
    expect((await request(app).get('/api/patients/11111111-1111-4111-8111-111111111111/lab-trends').set(h)).status).toBe(403);
  });

  it('admin can read the full EHR but cannot create or edit records', async () => {
    const h = { 'x-user': user('admin') };
    expect((await request(app).get('/api/patients/11111111-1111-4111-8111-111111111111').set(h)).status).toBe(200);
    expect((await request(app).get('/api/patients/11111111-1111-4111-8111-111111111111/timeline').set(h)).status).toBe(200);
    expect((await request(app).post('/api/patients').set(h).send({})).status).toBe(403);
    expect((await request(app).patch('/api/patients/11111111-1111-4111-8111-111111111111').set(h).send({})).status).toBe(403);
  });

  it('doctor can read and write the EHR', async () => {
    const h = { 'x-user': user('doctor') };
    const res = await request(app)
      .post('/api/patients')
      .set(h)
      .send({
        name: 'Test',
        dateOfBirth: '1990-01-01',
        gender: 'female',
        contactNumber: '0770000000',
      });
    expect(res.status).toBe(201);
    expect(res.body.patient.patientId).toBe('PT-K7M2QXW9RT4H');
  });

  it('only a doctor can generate a QR code', async () => {
    expect((await request(app).post('/api/qr/patients/11111111-1111-4111-8111-111111111111').set({ 'x-user': user('admin') })).status).toBe(403);
    expect((await request(app).post('/api/qr/patients/11111111-1111-4111-8111-111111111111').set({ 'x-user': user('pharmacist') })).status).toBe(403);
    const ok = await request(app).post('/api/qr/patients/11111111-1111-4111-8111-111111111111').set({ 'x-user': user('doctor') });
    expect(ok.status).toBe(201);
    expect(ok.body.url).toMatch(/\/qr\/[A-Za-z0-9_-]{43}$/);
    expect(ok.body.qrDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('only a doctor can generate a prescription QR code', async () => {
    const res = await request(app)
      .post('/api/qr/prescriptions/11111111-1111-4111-8111-111111111111')
      .set({ 'x-user': user('pharmacist') });
    expect(res.status).toBe(403);
  });

  it('public QR summary needs no login and returns 423 when the token is locked', async () => {
    const res = await request(app).get(`/api/qr/${'a'.repeat(43)}/summary`);
    expect(res.status).toBe(423);
    expect(res.body).toEqual({ error: 'locked' });
  });

  it('rejects malformed QR tokens without touching the database', async () => {
    const res = await request(app).get('/api/qr/not-a-token/summary');
    expect(res.status).toBe(404);
  });
});

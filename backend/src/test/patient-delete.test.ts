import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../middleware/authenticate', () => ({
  authenticate: (req: any, res: any, next: any) => {
    const raw = req.headers['x-user'];
    if (!raw) return res.status(401).json({ error: 'unauthenticated' });
    req.user = JSON.parse(raw);
    next();
  },
}));
vi.mock('../domains/patients/service', () => ({
  createPatient: vi.fn(),
  listPatients: vi.fn(async () => []),
  getPatientRow: vi.fn(),
  updatePatient: vi.fn(),
  toPatientView: vi.fn(),
  deletePatient: vi.fn(async () => 'deleted'),
}));
vi.mock('../domains/patients/timeline', () => ({ loadPatientPrescriptions: vi.fn(async () => []) }));
vi.mock('../services/auditLog', () => ({ audit: vi.fn(async () => {}) }));

import { createApp } from '../core/bootstrap';
import { deletePatient } from '../domains/patients/service';

const app = createApp();
const UID = '3f1c2b3a-1a2b-4c3d-8e5f-1234567890ab';
const user = (role: string) =>
  JSON.stringify({ id: 'u1', role, email: 'e@x.com', fullName: '', status: 'active', invitedBy: null, createdAt: new Date().toISOString() });

describe('admin patient cleanup routes', () => {
  beforeEach(() => vi.clearAllMocks());

  it('admin can delete one patient (204)', async () => {
    const res = await request(app).delete(`/api/patients/${UID}`).set('x-user', user('admin'));
    expect(res.status).toBe(204);
    expect(deletePatient).toHaveBeenCalledWith(UID, 'u1');
  });

  it('doctor cannot delete a patient (403)', async () => {
    const res = await request(app).delete(`/api/patients/${UID}`).set('x-user', user('doctor'));
    expect(res.status).toBe(403);
    expect(deletePatient).not.toHaveBeenCalled();
  });

  it('pharmacist cannot delete a patient (403)', async () => {
    const res = await request(app).delete(`/api/patients/${UID}`).set('x-user', user('pharmacist'));
    expect(res.status).toBe(403);
  });

  it('returns 404 for an unknown patient', async () => {
    vi.mocked(deletePatient).mockResolvedValueOnce('not_found');
    const res = await request(app).delete(`/api/patients/${UID}`).set('x-user', user('admin'));
    expect(res.status).toBe(404);
  });
});

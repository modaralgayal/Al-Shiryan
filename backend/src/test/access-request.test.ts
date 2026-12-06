import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// Fake DB insert chain, as in contact.test.ts.
const returning = vi.fn(async () => [{ id: 'a-1' }]);
const values = vi.fn(() => ({ returning }));
vi.mock('../db/client', () => ({ db: { insert: vi.fn(() => ({ values })) } }));
vi.mock('../services/auditLog', () => ({ audit: vi.fn(async () => {}) }));

import { createApp } from '../core/bootstrap';
import { audit } from '../services/auditLog';

const app = createApp();
const valid = {
  name: 'Layla Hassan',
  company: 'Baghdad Clinic',
  email: 'layla@example.com',
  phone: '+964 770 123 4567',
  role: 'doctor',
  professionalId: 'IQ-12345',
  message: '',
};

// Each test file gets its own app, so this limiter starts empty. Keep requests under the limit (5).
describe('POST /api/contact/access', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects a missing role with 400 validation_failed (nothing stored)', async () => {
    const res = await request(app)
      .post('/api/contact/access')
      .send({ ...valid, role: undefined });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_failed');
    expect(values).not.toHaveBeenCalled();
  });

  it('rejects a professional ID that is too short', async () => {
    const res = await request(app)
      .post('/api/contact/access')
      .send({ ...valid, professionalId: 'ab' });
    expect(res.status).toBe(400);
    expect(values).not.toHaveBeenCalled();
  });

  it('stores the request with role and professional ID, audits it and returns 201', async () => {
    const res = await request(app).post('/api/contact/access').send(valid);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true, id: 'a-1' });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'layla@example.com',
        message: expect.stringContaining('[ACCESS REQUEST] Role: doctor · Professional ID: IQ-12345'),
      }),
    );
    expect(audit).toHaveBeenCalledWith(null, 'access_request_submit', 'contact_messages', 'a-1', { role: 'doctor' });
  });

  it('does not accept a general contact message on the access route without a role', async () => {
    const res = await request(app)
      .post('/api/contact/access')
      .send({ name: 'Layla Hassan', email: 'layla@example.com', message: 'Just a question about pricing.' });
    expect(res.status).toBe(400);
  });
});

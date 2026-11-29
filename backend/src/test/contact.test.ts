import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// Fake DB insert chain: returns one row with an id, no real Postgres needed.
const returning = vi.fn(async () => [{ id: 'c-1' }]);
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
  message: 'We would like to learn more about the platform.',
};

describe('POST /api/contact', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects an invalid email with 400 validation_failed (nothing stored)', async () => {
    const res = await request(app)
      .post('/api/contact')
      .send({ ...valid, email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_failed');
    expect(values).not.toHaveBeenCalled();
  });

  it('rejects a missing message with 400', async () => {
    const res = await request(app).post('/api/contact').send({ ...valid, message: '' });
    expect(res.status).toBe(400);
  });

  it('stores a valid submission, audits it and returns 201', async () => {
    const res = await request(app).post('/api/contact').send(valid);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true, id: 'c-1' });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Layla Hassan', email: 'layla@example.com', company: 'Baghdad Clinic' }),
    );
    expect(audit).toHaveBeenCalledWith(null, 'contact_submit', 'contact_messages', 'c-1', {});
  });

  it('accepts an empty optional company and phone (stored as null)', async () => {
    const res = await request(app)
      .post('/api/contact')
      .send({ ...valid, company: '', phone: '' });
    expect(res.status).toBe(201);
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ company: null, phone: null }));
  });

  it('is rate limited: a burst of submissions gets 429 (5 per 15 minutes per IP)', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) {
      const res = await request(app).post('/api/contact').send(valid);
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
    // The limiter runs before validation, so the first 5 requests (including the
    // earlier tests in this file) are counted; the limit must be reached within 8 calls.
    expect(statuses.indexOf(429)).toBeLessThan(8);
  });
});

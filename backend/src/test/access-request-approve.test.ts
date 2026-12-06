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
vi.mock('../services/auditLog', () => ({ audit: vi.fn(async () => {}) }));
vi.mock('../services/email', async (orig) => ({
  ...(await orig<typeof import('../services/email')>()),
  sendEmail: vi.fn(async () => true),
}));
vi.mock('../services/inviteLinks', async (orig) => ({
  ...(await orig<typeof import('../services/inviteLinks')>()),
  createInvite: vi.fn(async () => 'tok'),
}));

// Fake drizzle chain. `state` is set per test: the row the select returns and the rows an
// atomic claim (update ... returning) returns. Updates are recorded so tests can assert on them.
const { db, state, updates, inserts } = vi.hoisted(() => {
  const state = { selectRows: [] as any[], claimRows: [] as any[] };
  const updates: any[] = [];
  const inserts: any[] = [];
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({ limit: async () => state.selectRows }),
      }),
    }),
    update: () => ({
      set: (vals: any) => {
        updates.push(vals);
        return {
          where: () =>
            Object.assign(Promise.resolve(undefined), { returning: async () => state.claimRows }),
        };
      },
    }),
    insert: () => ({
      values: async (vals: any) => {
        inserts.push(vals);
      },
    }),
  };
  return { db, state, updates, inserts };
});
vi.mock('../db/client', () => ({ db }));

import { createApp } from '../core/bootstrap';
import { sendEmail } from '../services/email';
import { createInvite } from '../services/inviteLinks';
import { audit } from '../services/auditLog';

const app = createApp();
const ADMIN = JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', role: 'admin' });
const DOCTOR = JSON.stringify({ id: '22222222-2222-4222-8222-222222222222', role: 'doctor' });
const REQ_ID = '33333333-3333-4333-8333-333333333333';
const pending = { id: REQ_ID, email: 'layla@example.com', role: 'doctor', status: 'pending' };

describe('POST /api/admin/access-requests/:id/approve', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updates.length = 0;
    inserts.length = 0;
    state.selectRows = [pending];
    state.claimRows = [{ id: REQ_ID }];
  });

  it('is admin-only', async () => {
    const res = await request(app)
      .post(`/api/admin/access-requests/${REQ_ID}/approve`)
      .set('x-user', DOCTOR);
    expect(res.status).toBe(403);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('returns 404 for a malformed id without touching the database', async () => {
    const res = await request(app)
      .post('/api/admin/access-requests/not-a-uuid/approve')
      .set('x-user', ADMIN);
    expect(res.status).toBe(404);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('returns 404 when the request does not exist', async () => {
    state.selectRows = [];
    const res = await request(app)
      .post(`/api/admin/access-requests/${REQ_ID}/approve`)
      .set('x-user', ADMIN);
    expect(res.status).toBe(404);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('returns 409 when another admin already claimed it (no second email)', async () => {
    state.claimRows = [];
    const res = await request(app)
      .post(`/api/admin/access-requests/${REQ_ID}/approve`)
      .set('x-user', ADMIN);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('not_pending');
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('when the email fails: returns 502, saves no invite, and reopens the request', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(false);
    const res = await request(app)
      .post(`/api/admin/access-requests/${REQ_ID}/approve`)
      .set('x-user', ADMIN);
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('email_failed');
    expect(createInvite).not.toHaveBeenCalled();
    expect(updates).toEqual([{ status: 'sending' }, { status: 'pending' }]);
  });

  it('on success: emails the link to the applicant, saves the invite, marks approved and audits', async () => {
    const res = await request(app)
      .post(`/api/admin/access-requests/${REQ_ID}/approve`)
      .set('x-user', ADMIN);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['layla@example.com'],
        html: expect.stringContaining('/register?token='),
      }),
    );
    expect(createInvite).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'doctor', email: 'layla@example.com', createdBy: JSON.parse(ADMIN).id }),
    );
    expect(updates.at(-1)).toEqual(expect.objectContaining({ status: 'approved', reviewedBy: JSON.parse(ADMIN).id }));
    expect(audit).toHaveBeenCalledWith(
      JSON.parse(ADMIN).id,
      'access_request_approved',
      'access_requests',
      REQ_ID,
      { role: 'doctor' },
    );
  });
});

describe('POST /api/admin/invites with an email', () => {
  beforeEach(() => vi.clearAllMocks());

  it('emails the invite and reports emailSent: true', async () => {
    const res = await request(app)
      .post('/api/admin/invites')
      .set('x-user', ADMIN)
      .send({ role: 'pharmacist', email: 'pharm@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.emailSent).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: ['pharm@example.com'] }));
  });

  it('reports emailSent: false when the send fails, but still returns the link', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(false);
    const res = await request(app)
      .post('/api/admin/invites')
      .set('x-user', ADMIN)
      .send({ role: 'doctor', email: 'doc@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.emailSent).toBe(false);
    expect(res.body.inviteLink).toContain('/register?token=');
  });

  it('sends no email when no address is given', async () => {
    const res = await request(app).post('/api/admin/invites').set('x-user', ADMIN).send({ role: 'doctor' });
    expect(res.status).toBe(200);
    expect(res.body.emailSent).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

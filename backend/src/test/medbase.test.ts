import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateKeyPairSync, createVerify } from 'node:crypto';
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

import { buildMedbaseToken, MEDBASE_TOKEN_TTL_SECONDS } from '../domains/medbase/token';
import { createApp } from '../core/bootstrap';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

const USER_ID = '3f1c2b3a-1a2b-4c3d-8e5f-1234567890ab';
const ISS = 'aorta-inx-risk-grav-lact-ren';
const user = (role: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: USER_ID,
    role,
    email: 'dr.sara@example.com',
    fullName: 'Sara Ali Hassan',
    status: 'active',
    invitedBy: null,
    createdAt: new Date().toISOString(),
    privacyAcceptedAt: new Date().toISOString(),
    ...extra,
  });

function decode(token: string) {
  const [h, p, s] = token.split('.');
  const verifier = createVerify('RSA-SHA256').update(`${h}.${p}`);
  return {
    header: JSON.parse(Buffer.from(h!, 'base64url').toString()),
    payload: JSON.parse(Buffer.from(p!, 'base64url').toString()),
    valid: verifier.verify(publicPem, Buffer.from(s!, 'base64url')),
  };
}

describe('Medbase token', () => {
  it('is RS256, verifies with the public key, and carries the agreed claims', () => {
    const now = 1_700_000_000;
    const token = buildMedbaseToken(
      { id: USER_ID, email: 'dr.sara@example.com', fullName: 'Sara Ali Hassan' },
      ISS,
      privatePem,
      now,
    );
    const { header, payload, valid } = decode(token);
    expect(header).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(valid).toBe(true);
    expect(payload).toMatchObject({
      iss: ISS,
      org: 'Aorta IQ',
      sub: USER_ID,
      email: 'dr.sara@example.com',
      given_name: 'Sara',
      family_name: 'Ali Hassan',
      iat: now,
      exp: now + MEDBASE_TOKEN_TTL_SECONDS,
    });
    expect(MEDBASE_TOKEN_TTL_SECONDS).toBeLessThanOrEqual(3600);
  });

  it('fails verification when the payload is altered', () => {
    const token = buildMedbaseToken({ id: USER_ID, email: 'a@b.com', fullName: 'A B' }, ISS, privatePem);
    const [h, , s] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ iss: 'aorta-inx-ren', sub: USER_ID, exp: 9e9 })).toString('base64url');
    expect(decode(`${h}.${forged}.${s}`).valid).toBe(false);
  });
});

describe('POST /api/medbase/sso', () => {
  const app = createApp();
  beforeEach(() => {
    process.env.MEDBASE_JWT_PRIVATE_KEY = privatePem;
    process.env.MEDBASE_ISS = ISS;
    delete process.env.MEDBASE_PORTAL_URL;
  });
  afterEach(() => {
    delete process.env.MEDBASE_JWT_PRIVATE_KEY;
    delete process.env.MEDBASE_ISS;
  });

  it('returns a portal link carrying a verifiable token for a doctor', async () => {
    const res = await request(app).post('/api/medbase/sso').set('x-user', user('doctor'));
    expect(res.status).toBe(200);
    expect(res.body.url.startsWith('https://medbaseportal.com/#/search?jwt=')).toBe(true);
    const token = new URL(res.body.url.replace('/#/', '/')).searchParams.get('jwt')!;
    const { payload, valid } = decode(token);
    expect(valid).toBe(true);
    expect(payload.sub).toBe(USER_ID);
  });

  it('is refused for roles other than doctor and pharmacist', async () => {
    const res = await request(app).post('/api/medbase/sso').set('x-user', user('admin'));
    expect(res.status).toBe(403);
  });

  it('requires the privacy acknowledgement first', async () => {
    const res = await request(app)
      .post('/api/medbase/sso')
      .set('x-user', user('doctor', { privacyAcceptedAt: null }));
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('privacy_ack_required');
  });

  it('reports not configured when the key or iss is missing', async () => {
    delete process.env.MEDBASE_ISS;
    const res = await request(app).post('/api/medbase/sso').set('x-user', user('pharmacist'));
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('medbase_not_configured');
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.hoisted(() => {
  process.env.DEV_AUTH_BYPASS = '1';
  process.env.NODE_ENV = 'test';
  process.env.EBMG_CLIENT_ID = 'test-client';
  process.env.EBMG_CLIENT_SECRET = 'test-secret';
});
vi.mock('../db/client', () => ({ db: {} }));
vi.mock('../services/auditLog', () => ({ audit: vi.fn(async () => {}) }));

import { createApp } from '../core/bootstrap';

const app = createApp();
const doctor = JSON.stringify({
  id: '11111111-1111-4111-8111-111111111111',
  role: 'doctor',
  privacyAcceptedAt: '2024-01-01T00:00:00.000Z',
});

describe('POST /api/ebmg/sso', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('exchanges credentials server-side and returns the Duodecim SSO URL with the token', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ sso_token: 'TOK123' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app).post('/api/ebmg/sso').set('x-dev-user', doctor);

    expect(res.status).toBe(200);
    const url = new URL(res.body.url);
    expect(url.origin + url.pathname).toBe('https://login.duodecim.fi/oauth2/sso');
    expect(url.searchParams.get('sso_token')).toBe('TOK123');
    expect(url.searchParams.get('redirect_uri')).toBe('https://www.ebm-guidelines.com/apps/duoauth/auth?url=/');

    const [tokenUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(tokenUrl).toBe('https://login.duodecim.fi/oauth2/token');
    const body = new URLSearchParams(init.body as string);
    expect(body.get('grant_type')).toBe('sso_token');
    expect(body.get('client_id')).toBe('test-client');
    expect(body.get('client_secret')).toBe('test-secret');
    vi.unstubAllGlobals();
  });

  it('returns 502 when Duodecim refuses the token request', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 401 })));
    const res = await request(app).post('/api/ebmg/sso').set('x-dev-user', doctor);
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('ebmg_unavailable');
    vi.unstubAllGlobals();
  });

  it('is forbidden for admins', async () => {
    const admin = JSON.stringify({ id: '22222222-2222-4222-8222-222222222222', role: 'admin' });
    const res = await request(app).post('/api/ebmg/sso').set('x-dev-user', admin);
    expect(res.status).toBe(403);
  });
});

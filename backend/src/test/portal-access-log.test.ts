import { describe, it, expect } from 'vitest';
import { parsePortalAccessQuery } from '../domains/accounts/portalAccessLog';

describe('portal access log query', () => {
  it('uses defaults when no filters are given', () => {
    const r = parsePortalAccessQuery({});
    expect(r).toEqual({ ok: true, value: { limit: 100 } });
  });

  it('accepts the two portals and rejects anything else', () => {
    expect(parsePortalAccessQuery({ portal: 'medbase' })).toMatchObject({ ok: true, value: { portal: 'medbase' } });
    expect(parsePortalAccessQuery({ portal: 'duodecim' })).toMatchObject({ ok: true, value: { portal: 'duodecim' } });
    expect(parsePortalAccessQuery({ portal: 'ebmg' })).toEqual({ ok: false, error: 'invalid_portal' });
    expect(parsePortalAccessQuery({ portal: ['medbase'] })).toEqual({ ok: false, error: 'invalid_portal' });
  });

  it('refuses malformed dates instead of ignoring them', () => {
    expect(parsePortalAccessQuery({ from: '2026-13-01' })).toEqual({ ok: false, error: 'invalid_date' });
    expect(parsePortalAccessQuery({ to: 'yesterday' })).toEqual({ ok: false, error: 'invalid_date' });
  });

  it('makes the to-date inclusive of the whole day', () => {
    const r = parsePortalAccessQuery({ from: '2026-05-01', to: '2026-05-01' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.from?.toISOString()).toBe('2026-05-01T00:00:00.000Z');
    expect(r.value.toExclusive?.toISOString()).toBe('2026-05-02T00:00:00.000Z');
  });

  it('clamps the limit to 1..500 and falls back to 100 for junk', () => {
    expect(parsePortalAccessQuery({ limit: '0' })).toMatchObject({ value: { limit: 1 } });
    expect(parsePortalAccessQuery({ limit: '99999' })).toMatchObject({ value: { limit: 500 } });
    expect(parsePortalAccessQuery({ limit: 'abc' })).toMatchObject({ value: { limit: 100 } });
  });
});

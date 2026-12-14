import type { Request, Response } from 'express';
import { and, desc, eq, gte, inArray, lt } from 'drizzle-orm';
import { db } from '../../db/client';
import { auditLog, users } from '../../db/schema';

/**
 * Audit actions that record a click-through to an external portal. Medbase is logged on launch;
 * Duodecim (EBM Guidelines) is logged on launch and on a failed sign-in attempt.
 */
const PORTAL_ACTIONS: Record<string, { portal: Portal; outcome: 'launched' | 'failed' }> = {
  medbase_sso_launch: { portal: 'medbase', outcome: 'launched' },
  ebmg_sso_launch: { portal: 'duodecim', outcome: 'launched' },
  ebmg_sso_failed: { portal: 'duodecim', outcome: 'failed' },
};

export type Portal = 'medbase' | 'duodecim';
const PORTALS: readonly Portal[] = ['medbase', 'duodecim'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

export type PortalAccessQuery = {
  portal?: Portal;
  from?: Date;
  /** Exclusive upper bound: the day after the `to` date, so the whole last day is included. */
  toExclusive?: Date;
  limit: number;
};

const parseDay = (v: unknown): Date | undefined => {
  if (typeof v !== 'string' || !DAY.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

/**
 * Validates the query string. Returns an error code, or the parsed filters.
 * Missing parameters are fine; present but malformed ones are refused rather than ignored.
 */
export function parsePortalAccessQuery(
  q: Record<string, unknown>,
): { ok: true; value: PortalAccessQuery } | { ok: false; error: 'invalid_portal' | 'invalid_date' } {
  const value: PortalAccessQuery = { limit: DEFAULT_LIMIT };

  if (q.portal !== undefined) {
    if (typeof q.portal !== 'string' || !PORTALS.includes(q.portal as Portal)) return { ok: false, error: 'invalid_portal' };
    value.portal = q.portal as Portal;
  }
  if (q.from !== undefined) {
    const from = parseDay(q.from);
    if (!from) return { ok: false, error: 'invalid_date' };
    value.from = from;
  }
  if (q.to !== undefined) {
    const to = parseDay(q.to);
    if (!to) return { ok: false, error: 'invalid_date' };
    value.toExclusive = new Date(to.getTime() + 24 * 60 * 60 * 1000);
  }
  const n = Number.parseInt(typeof q.limit === 'string' ? q.limit : '', 10);
  if (Number.isFinite(n)) value.limit = Math.min(Math.max(n, 1), MAX_LIMIT);
  return { ok: true, value };
}

/** Admin oversight: who opened Medbase or Duodecim, and when. Read-only. */
export async function listPortalAccess(req: Request, res: Response) {
  const parsed = parsePortalAccessQuery(req.query as Record<string, unknown>);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });
  const { portal, from, toExclusive, limit } = parsed.value;

  const actions = Object.entries(PORTAL_ACTIONS)
    .filter(([, m]) => !portal || m.portal === portal)
    .map(([action]) => action);

  const conditions = [inArray(auditLog.action, actions)];
  if (from) conditions.push(gte(auditLog.ts, from));
  if (toExclusive) conditions.push(lt(auditLog.ts, toExclusive));

  const rows = await db
    .select({
      id: auditLog.id,
      ts: auditLog.ts,
      action: auditLog.action,
      actorName: users.fullName,
      actorEmail: users.email,
      actorRole: users.role,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(and(...conditions))
    .orderBy(desc(auditLog.ts))
    .limit(limit);

  res.json({
    entries: rows.map((r) => {
      const meta = PORTAL_ACTIONS[r.action]!;
      return {
        id: r.id,
        ts: r.ts,
        portal: meta.portal,
        outcome: meta.outcome,
        actorName: r.actorName || null,
        actorEmail: r.actorEmail ?? null,
        actorRole: r.actorRole ?? null,
      };
    }),
  });
}

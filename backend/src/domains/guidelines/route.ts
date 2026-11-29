import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { z } from 'zod';
import { eq, and, isNull, asc } from 'drizzle-orm';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { db } from '../../db/client';
import { clinicalGuidelines } from '../../db/schema';
import { audit } from '../../services/auditLog';

export const guidelinesRouter = Router();

// Clinical guidelines are clinician-facing: doctors and admins only (read-only).
guidelinesRouter.use(authenticate, requireRole('doctor', 'admin'));

const idSchema = z.string().uuid();

guidelinesRouter.get('/', asyncRoute(async (req, res) => {
  const rows = await db
    .select({ id: clinicalGuidelines.id, title: clinicalGuidelines.title, updatedAt: clinicalGuidelines.updatedAt })
    .from(clinicalGuidelines)
    .where(isNull(clinicalGuidelines.deletedAt))
    .orderBy(asc(clinicalGuidelines.title));
  await audit(req.user!.id, 'guideline_list_view', 'clinical_guidelines');
  res.json({ guidelines: rows });
}));

guidelinesRouter.get('/:id', asyncRoute(async (req, res) => {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) return res.status(404).json({ error: 'not_found' });
  const [row] = await db
    .select()
    .from(clinicalGuidelines)
    .where(and(eq(clinicalGuidelines.id, parsed.data), isNull(clinicalGuidelines.deletedAt)))
    .limit(1);
  if (!row) return res.status(404).json({ error: 'not_found' });
  await audit(req.user!.id, 'guideline_view', 'clinical_guidelines', row.id);
  res.json({ guideline: { id: row.id, title: row.title, body: row.body, updatedAt: row.updatedAt } });
}));

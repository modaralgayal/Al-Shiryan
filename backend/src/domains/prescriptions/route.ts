import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { validateBody } from '../../middleware/validate';
import { audit } from '../../services/auditLog';
import { prescriptionCreateSchema, prescriptionReviseSchema } from '@aorta-iq/shared';
import {
  createPrescription,
  listPrescriptions,
  getPrescription,
  cancelPrescription,
  revisePrescription,
  deletePrescription,
} from './service';

export const prescriptionsRouter = Router();
prescriptionsRouter.use(authenticate);

// Only doctors write prescriptions.
prescriptionsRouter.post(
  '/',
  requireRole('doctor'),
  validateBody(prescriptionCreateSchema),
  asyncRoute(async (req, res) => {
    const rx = await createPrescription(req.body, req.user!.id);
    res.status(201).json({ prescription: rx });
  }),
);

// Doctor, pharmacist and admin all see the full prescription (client decision: nothing is
// hidden from the pharmacist, and admin can open the entire prescription for a patient).
// Optional ?patientId= narrows to one patient.
prescriptionsRouter.get('/', asyncRoute(async (req, res) => {
  const patientId =
    typeof req.query.patientId === 'string' && req.query.patientId.length > 0
      ? req.query.patientId
      : undefined;
  const rxs = await listPrescriptions(patientId);
  // Every PHI read is audited (S2 exit criteria).
  await audit(req.user!.id, 'prescription_viewed', 'prescriptions', undefined, { list: true });
  res.json({ prescriptions: rxs });
}));

prescriptionsRouter.get('/:id', asyncRoute(async (req, res) => {
  const rx = await getPrescription(req.params.id!);
  if (!rx) return res.status(404).json({ error: 'not_found' });
  await audit(req.user!.id, 'prescription_viewed', 'prescriptions', req.params.id!, {});
  res.json({ prescription: rx });
}));

// Soft delete: prescribing doctor only (not admin/pharmacist), and never after dispensing.
prescriptionsRouter.delete('/:id', requireRole('doctor'), asyncRoute(async (req, res) => {
  const result = await deletePrescription(req.params.id!, req.user!.id);
  if (result === 'not_found') return res.status(404).json({ error: 'not_found' });
  if (result === 'forbidden') return res.status(403).json({ error: 'forbidden' });
  if (result === 'window_closed') return res.status(409).json({ error: 'window_closed' });
  if (result === 'already_dispensed') return res.status(409).json({ error: 'already_dispensed' });
  res.status(204).end();
}));

prescriptionsRouter.patch('/:id/cancel', requireRole('doctor', 'admin'), asyncRoute(async (req, res) => {
  const rx = await cancelPrescription(req.params.id!, req.user!.id);
  if (!rx) return res.status(404).json({ error: 'not_found' });
  res.json({ prescription: rx });
}));

// Correction: new version; original is cancelled + audited.
prescriptionsRouter.post(
  '/:id/revise',
  requireRole('doctor'),
  validateBody(prescriptionReviseSchema),
  asyncRoute(async (req, res) => {
    const rx = await revisePrescription(req.params.id!, req.body, req.user!.id);
    if (rx === null) return res.status(404).json({ error: 'not_found' });
    if (rx === 'already_dispensed') return res.status(409).json({ error: 'already_dispensed' });
    res.status(201).json({ prescription: rx });
  }),
);

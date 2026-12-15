import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { validateBody } from '../../middleware/validate';
import { audit } from '../../services/auditLog';
import { dispenseInputSchema, fulfillableQuerySchema, type DispenseInput } from '@aorta-iq/shared';
import { dispense } from './service';
import { listFulfillablePrescriptions } from '../prescriptions/service';

export const pharmacistRouter = Router();
pharmacistRouter.use(authenticate, requireRole('pharmacist'));

// Prescriptions awaiting / partially through fulfilment. The pharmacist sees everything
// related to the prescription (read-only). `?q=` matches the Prescription ID or the
// Patient ID Number ONLY. Patient-name search is not supported.
pharmacistRouter.get('/prescriptions', asyncRoute(async (req, res) => {
  const parsed = fulfillableQuerySchema.safeParse({
    q: typeof req.query.q === 'string' && req.query.q.trim().length > 0 ? req.query.q : undefined,
  });
  if (!parsed.success) return res.status(400).json({ error: 'invalid_query' });
  const q = parsed.data.q;
  // Without an ID there is nothing to show: the pharmacist can only look up a
  // prescription by the Prescription ID or Patient ID the patient gives them.
  if (!q) return res.json({ prescriptions: [] });
  const rxs = await listFulfillablePrescriptions(q);
  await audit(req.user!.id, 'prescription_viewed', 'prescriptions', undefined, {
    fulfillable: true,
    byId: !!q,
  });
  res.json({ prescriptions: rxs });
}));

// Partial dispense: each line carries the quantity given now (the rest stays active). The pharmacist
// name, ID and pharmacy are entered for this dispense (body).
pharmacistRouter.post(
  '/prescriptions/:id/dispense',
  validateBody(dispenseInputSchema),
  asyncRoute(async (req, res) => {
    const body = req.body as DispenseInput;
    const result = await dispense(req.user!.id, req.params.id!, body.items, body);
    res.json({ status: result.status });
  }),
);

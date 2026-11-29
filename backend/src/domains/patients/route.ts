import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { validateBody, validateQuery } from '../../middleware/validate';
import { patientCreateSchema, patientUpdateSchema, patientListQuerySchema } from '@aorta-iq/shared';
import { createPatient, listPatients, getPatientRow, updatePatient, toPatientView } from './service';
import { loadPatientPrescriptions, buildTimeline } from './timeline';
import { buildLabTrends } from './labs';
import { audit } from '../../services/auditLog';

export const patientsRouter = Router();

// EHR is PHI: doctors and admins only. Pharmacists get 403 at the router, not merely
// a hidden UI. Within this set, WRITES are doctor-only (admin has read-only oversight).
patientsRouter.use(authenticate, requireRole('doctor', 'admin'));

// Reject non-UUID ids with 404 before they reach Postgres (which would raise a 500).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
patientsRouter.param('id', (_req, res, next, id: string) => {
  if (!UUID_RE.test(id)) return res.status(404).json({ error: 'not_found' });
  next();
});

patientsRouter.post('/', requireRole('doctor'), validateBody(patientCreateSchema), asyncRoute(async (req, res) => {
  const patient = await createPatient(req.body, req.user!.id);
  res.status(201).json({ patient });
}));

patientsRouter.get('/', validateQuery(patientListQuerySchema), asyncRoute(async (req, res) => {
  const { q } = req.query as { q?: string };
  const rows = await listPatients({ q });
  await audit(req.user!.id, 'patient_view', 'patients', undefined, { list: true, search: Boolean(q) });
  res.json({ patients: rows });
}));

patientsRouter.get('/:id', asyncRoute(async (req, res) => {
  const row = await getPatientRow(req.params.id!);
  if (!row) return res.status(404).json({ error: 'not_found' });
  await audit(req.user!.id, 'patient_view', 'patients', row.id, { patientId: row.patientId });
  const patient = toPatientView(row);
  const electronicPrescriptions = await loadPatientPrescriptions(row.id);
  res.json({ patient, electronicPrescriptions });
}));

patientsRouter.get('/:id/timeline', asyncRoute(async (req, res) => {
  const row = await getPatientRow(req.params.id!);
  if (!row) return res.status(404).json({ error: 'not_found' });
  const patient = toPatientView(row);
  const rxs = await loadPatientPrescriptions(row.id);
  await audit(req.user!.id, 'ehr_timeline_view', 'patients', row.id, { patientId: row.patientId });
  res.json({ events: buildTimeline(patient, rxs) });
}));

patientsRouter.get('/:id/lab-trends', asyncRoute(async (req, res) => {
  const row = await getPatientRow(req.params.id!);
  if (!row) return res.status(404).json({ error: 'not_found' });
  const patient = toPatientView(row);
  await audit(req.user!.id, 'ehr_lab_trends_view', 'patients', row.id, { patientId: row.patientId });
  res.json({ series: buildLabTrends(patient.labTests) });
}));

patientsRouter.patch('/:id', requireRole('doctor'), validateBody(patientUpdateSchema), asyncRoute(async (req, res) => {
  const patient = await updatePatient(req.params.id!, req.body, req.user!.id);
  if (!patient) return res.status(404).json({ error: 'not_found' });
  res.json({ patient });
}));

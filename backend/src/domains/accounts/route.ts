import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/client';
import { users, prescriptions, patients } from '../../db/schema';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { validateBody } from '../../middleware/validate';
import { inviteCreateSchema, ageFromDateOfBirth } from '@aorta-iq/shared';
import { INVITE_TTL_HOURS, createInvite, inviteLinkFor } from '../../services/inviteLinks';
import { sendInviteEmail } from '../../services/inviteEmail';
import { approveAccessRequest, listAccessRequests } from './accessRequests';
import { listPortalAccess } from './portalAccessLog';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
import { audit } from '../../services/auditLog';
import { isAdminInviteAllowed } from '../../core/access';
import { deleteUser, firebaseEnabled } from '../../auth/firebaseAdmin';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

// Admin sends single-use, expiring invite links to register Doctors / Pharmacists.
adminRouter.post('/invites', validateBody(inviteCreateSchema), asyncRoute(async (req, res) => {
  // Admin role is gated by the email allowlist (contract: email allowlist for Admin).
  if (req.body.role === 'admin' && !isAdminInviteAllowed(req.body.email, process.env.ADMIN_EMAIL_ALLOWLIST)) {
    return res.status(403).json({ error: 'admin_invite_not_allowed' });
  }
  const token = await createInvite({
    role: req.body.role,
    email: req.body.email,
    createdBy: req.user!.id,
  });
  const link = inviteLinkFor(token);
  // With an email address the invite is emailed to it. The link is still returned, so the admin
  // can copy it if the email could not be sent (Resend not configured, or a send failure).
  const emailSent = req.body.email
    ? await sendInviteEmail({ to: req.body.email, role: req.body.role, link, expiresInHours: INVITE_TTL_HOURS })
    : false;
  await audit(req.user!.id, 'invite_created', 'invite_links', undefined, {
    role: req.body.role,
    emailed: emailSent,
  });
  res.json({ token, inviteLink: link, emailSent });
}));

// Admin oversight: who opened Medbase or Duodecim (read-only).
adminRouter.get('/portal-access-log', asyncRoute(listPortalAccess));

// Admin reviews "Request access" submissions on the Access Requests page.
adminRouter.get('/access-requests', asyncRoute(async (_req, res) => {
  res.json({ requests: await listAccessRequests() });
}));

// Approve emails the invite link to the applicant. Errors are mapped to HTTP codes the page shows.
adminRouter.post('/access-requests/:id/approve', asyncRoute(async (req, res) => {
  const id = req.params.id!;
  if (!UUID.test(id)) return res.status(404).json({ error: 'not_found' });
  const result = await approveAccessRequest(id, req.user!.id);
  if (result.ok) return res.json({ ok: true });
  const status = { not_found: 404, not_pending: 409, email_failed: 502 }[result.error];
  res.status(status).json({ error: result.error });
}));

// Admin views all registered accounts (never the soft-deleted ones).
adminRouter.get('/accounts', asyncRoute(async (_req, res) => {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      status: users.status,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(isNull(users.deletedAt))
    .orderBy(desc(users.createdAt));
  res.json({ accounts: rows });
}));

// Admin deletes an account. Soft-delete (sets deletedAt) to respect the schema's
// RESTRICT foreign keys + BEFORE DELETE guard triggers. Self-deletion is refused.
adminRouter.delete('/accounts/:id', asyncRoute(async (req, res) => {
  const targetId = req.params.id!;
  if (targetId === req.user!.id) {
    return res.status(403).json({ error: 'cannot_delete_self' });
  }
  const [existing] = await db
    .select({ id: users.id, deletedAt: users.deletedAt, firebaseUid: users.firebaseUid })
    .from(users)
    .where(eq(users.id, targetId))
    .limit(1);
  if (!existing || existing.deletedAt) {
    return res.status(404).json({ error: 'not_found' });
  }
  await db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, targetId));
  await audit(req.user!.id, 'account_deleted', 'users', targetId, {});
  // Also delete the Firebase Auth user so the email is freed for re-registration.
  // Best-effort: a Firebase failure must not roll back the DB soft-delete.
  if (firebaseEnabled) {
    try {
      await deleteUser(existing.firebaseUid);
    } catch (e) {
      console.error(`[admin] failed to delete Firebase user ${existing.firebaseUid}:`, e);
    }
  }
  res.json({ ok: true });
}));

// Admin views patients in a LIMITED manner (contract): identity + visit summary
// only — never contact details or the full sections JSONB.
adminRouter.get('/patients', asyncRoute(async (_req, res) => {
  const rows = await db
    .select({
      id: patients.id,
      patientId: patients.patientId,
      name: patients.name,
      gender: patients.gender,
      dateOfBirth: patients.dateOfBirth,
    })
    .from(patients)
    .orderBy(desc(patients.createdAt));
  // Age is derived from DOB (the legacy `age` column is no longer written).
  res.json({
    patients: rows.map((r) => ({ ...r, age: ageFromDateOfBirth(r.dateOfBirth) })),
  });
}));

// Admin views ALL prescriptions, but with intentionally minimal detail: only the
// code, the (anonymous) patient id, the prescriber, status and date. No drugs, no
// signature, no contact / allergy / instruction PHI (contract: admin = oversight,
// not clinical detail).
adminRouter.get('/prescriptions', asyncRoute(async (_req, res) => {
  const rows = await db
    .select({
      id: prescriptions.id,
      prescriptionCode: prescriptions.prescriptionCode,
      patientId: prescriptions.patientId,
      doctorFullName: prescriptions.doctorFullName,
      status: prescriptions.status,
      issuedAt: prescriptions.issuedAt,
    })
    .from(prescriptions)
    .where(isNull(prescriptions.deletedAt))
    .orderBy(desc(prescriptions.issuedAt));
  res.json({ prescriptions: rows });
}));

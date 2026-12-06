import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { accessRequests } from '../../db/schema';
import { audit } from '../../services/auditLog';
import { sendInviteEmail } from '../../services/inviteEmail';
import { INVITE_TTL_HOURS, createInvite, inviteLinkFor, makeInviteToken } from '../../services/inviteLinks';

export type ApproveError = 'not_found' | 'not_pending' | 'email_failed';

/** Admin list: everything except the raw message is shown as-is; newest first. */
export async function listAccessRequests() {
  return db
    .select({
      id: accessRequests.id,
      name: accessRequests.name,
      company: accessRequests.company,
      email: accessRequests.email,
      phone: accessRequests.phone,
      role: accessRequests.role,
      professionalId: accessRequests.professionalId,
      message: accessRequests.message,
      status: accessRequests.status,
      createdAt: accessRequests.createdAt,
      reviewedAt: accessRequests.reviewedAt,
    })
    .from(accessRequests)
    .orderBy(desc(accessRequests.createdAt));
}

/**
 * Approve a pending request: email the invite link to the applicant, then save the invite.
 *
 * Order matters. The request is first claimed ('sending') so two admins clicking at once cannot
 * send two emails. The email goes out before the invite is saved, so a failed send leaves nothing
 * behind and the request returns to 'pending'.
 */
export async function approveAccessRequest(
  id: string,
  adminId: string,
): Promise<{ ok: true } | { ok: false; error: ApproveError }> {
  const [req] = await db.select().from(accessRequests).where(eq(accessRequests.id, id)).limit(1);
  if (!req) return { ok: false, error: 'not_found' };

  const claimed = await db
    .update(accessRequests)
    .set({ status: 'sending' })
    .where(and(eq(accessRequests.id, id), eq(accessRequests.status, 'pending')))
    .returning({ id: accessRequests.id });
  if (claimed.length === 0) return { ok: false, error: 'not_pending' };

  const token = makeInviteToken();
  const sent = await sendInviteEmail({
    to: req.email,
    role: req.role,
    link: inviteLinkFor(token),
    expiresInHours: INVITE_TTL_HOURS,
  });
  if (!sent) {
    await db.update(accessRequests).set({ status: 'pending' }).where(eq(accessRequests.id, id));
    return { ok: false, error: 'email_failed' };
  }

  try {
    await createInvite({ role: req.role, createdBy: adminId, email: req.email, token });
    await db
      .update(accessRequests)
      .set({ status: 'approved', reviewedAt: new Date(), reviewedBy: adminId })
      .where(eq(accessRequests.id, id));
  } catch (err) {
    // The email already went out but the invite did not save, so reopen the request for a retry.
    await db.update(accessRequests).set({ status: 'pending' }).where(eq(accessRequests.id, id));
    throw err;
  }

  await audit(adminId, 'access_request_approved', 'access_requests', id, { role: req.role });
  return { ok: true };
}

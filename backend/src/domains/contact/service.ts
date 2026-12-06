import { db } from '../../db/client';
import { contactMessages, accessRequests } from '../../db/schema';
import { audit } from '../../services/auditLog';
import { sendEmail, escapeHtml } from '../../services/email';
import type { AccessRequest, ContactMessage } from '@aorta-iq/shared';

/**
 * Public submissions. Each row is saved before anything is sent, so a failed email never loses a
 * submission. Emails go to CONTACT_EMAIL (default aortaiq@aortaiq.com) when Resend is configured.
 *
 * Env (see services/email.ts): RESEND_API_KEY, EMAIL_FROM, CONTACT_EMAIL.
 */

interface Submission {
  name: string;
  company?: string;
  email: string;
  phone?: string;
  message?: string;
}

/** "Contact us" from the home page. */
export async function submitContact(input: ContactMessage): Promise<string> {
  const id = await store(input, input.message, 'contact_submit', {});
  void notifyTeam(input, id, {
    subject: `Contact form: ${input.name}${input.company ? ` (${input.company})` : ''}`,
    details: '',
  });
  return id;
}

/**
 * "Request access" from the login page. The role and professional ID are kept in the stored
 * message text (no separate columns), then the team is asked to create an invite link.
 */
export async function submitAccessRequest(input: AccessRequest): Promise<string> {
  const [row] = await db
    .insert(accessRequests)
    .values({
      name: input.name,
      company: input.company ? input.company : null,
      email: input.email,
      phone: input.phone ? input.phone : null,
      role: input.role,
      professionalId: input.professionalId,
      message: input.message ? input.message : null,
    })
    .returning({ id: accessRequests.id });
  if (!row) throw Object.assign(new Error('insert_failed'), { statusCode: 500 });
  await audit(null, 'access_request_submit', 'access_requests', row.id, { role: input.role });
  const id = row.id;
  const details = `<p><strong>Requested role:</strong> ${escapeHtml(input.role)}</p>
<p><strong>Professional ID:</strong> ${escapeHtml(input.professionalId)}</p>
<p>Review this request on the Access Requests page of the admin panel and approve it to email the invite link.</p>`;
  void notifyTeam(input, id, {
    subject: `Invite link requested: ${input.name} (${input.role})`,
    details,
  });
  return id;
}

async function store(
  input: Submission,
  message: string,
  action: string,
  meta: Record<string, unknown>,
): Promise<string> {
  const [row] = await db
    .insert(contactMessages)
    .values({
      name: input.name,
      company: input.company ? input.company : null,
      email: input.email,
      phone: input.phone ? input.phone : null,
      message,
    })
    .returning({ id: contactMessages.id });
  if (!row) throw Object.assign(new Error('insert_failed'), { statusCode: 500 });
  await audit(null, action, 'contact_messages', row.id, meta);
  return row.id;
}

/** Fire-and-forget: the visitor gets a success response regardless of the mail result. */
async function notifyTeam(
  input: Submission & { role?: string },
  id: string,
  opts: { subject: string; details: string },
): Promise<void> {
  const to = process.env.CONTACT_EMAIL ?? 'aortaiq@aortaiq.com';
  const name = escapeHtml(input.name);

  const sent = await sendEmail({
    to: [to],
    subject: opts.subject,
    replyTo: input.email,
    html: `<p><strong>Name:</strong> ${name}</p>
<p><strong>Company:</strong> ${escapeHtml(input.company ?? '—')}</p>
<p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
<p><strong>Phone:</strong> ${escapeHtml(input.phone ?? '—')}</p>
${opts.details}
<p><strong>Message:</strong></p>
<p style="white-space:pre-wrap">${escapeHtml(input.message ?? '—')}</p>
<p style="color:#64748b;font-size:12px">Reference ${id}</p>`,
  });

  // Access requests get an acknowledgement so the applicant knows it arrived.
  if (sent && input.role) {
    await sendEmail({
      to: [input.email],
      subject: 'We received your access request — AORTA-IQ',
      html: `<p>Dear ${name},</p>
<p>Thank you for requesting access to AORTA-IQ as a ${escapeHtml(input.role)}. Our team will verify your details and send you a single-use invite link by email.</p>
<p>If you did not make this request, you can ignore this message.</p>`,
    });
  }
}

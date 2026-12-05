import { db } from '../../db/client';
import { contactMessages } from '../../db/schema';
import { audit } from '../../services/auditLog';
import { sendEmail, escapeHtml } from '../../services/email';
import type { ContactMessage } from '@aorta-iq/shared';

/**
 * Stores a public contact-us submission, then (if Resend is configured) forwards it. The row is
 * saved first, so a failed send never loses a submission. Access requests (invite links) use the
 * same path; they are stored with their role and professional ID in the message text.
 *
 * Env (see services/email.ts): RESEND_API_KEY, EMAIL_FROM, CONTACT_EMAIL (default aortaiq@aortaiq.com).
 */
export async function submitContact(input: ContactMessage): Promise<string> {
  const isAccess = input.topic === 'access';
  const stored = isAccess
    ? `[ACCESS REQUEST] Role: ${input.role} · Professional ID: ${input.professionalId}\n\n${input.message}`
    : input.message;
  const [row] = await db
    .insert(contactMessages)
    .values({
      name: input.name,
      company: input.company ? input.company : null,
      email: input.email,
      phone: input.phone ? input.phone : null,
      message: stored,
    })
    .returning({ id: contactMessages.id });
  if (!row) throw Object.assign(new Error('insert_failed'), { statusCode: 500 });
  await audit(
    null,
    isAccess ? 'access_request_submit' : 'contact_submit',
    'contact_messages',
    row.id,
    isAccess ? { role: input.role ?? null } : {},
  );

  // Fire-and-forget: the visitor gets a success response regardless of the mail result.
  void forwardByEmail(input, row.id);
  return row.id;
}

async function forwardByEmail(input: ContactMessage, id: string): Promise<void> {
  const to = process.env.CONTACT_EMAIL ?? 'aortaiq@aortaiq.com';
  const isAccess = input.topic === 'access';
  const name = escapeHtml(input.name);
  const subject = isAccess
    ? `Invite link requested: ${input.name} (${input.role})`
    : `Contact form: ${input.name}${input.company ? ` (${input.company})` : ''}`;

  const details = isAccess
    ? `<p><strong>Requested role:</strong> ${escapeHtml(input.role ?? '—')}</p>
<p><strong>Professional ID:</strong> ${escapeHtml(input.professionalId ?? '—')}</p>
<p>Please review this request, then create an invite link in the admin panel and send it to the applicant.</p>`
    : '';

  const sent = await sendEmail({
    to: [to],
    subject,
    replyTo: input.email,
    html: `<p><strong>Name:</strong> ${name}</p>
<p><strong>Company:</strong> ${escapeHtml(input.company ?? '—')}</p>
<p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
<p><strong>Phone:</strong> ${escapeHtml(input.phone ?? '—')}</p>
${details}
<p><strong>Message:</strong></p>
<p style="white-space:pre-wrap">${escapeHtml(input.message)}</p>
<p style="color:#64748b;font-size:12px">Stored as contact message ${id}</p>`,
  });

  // Acknowledge access requests so the applicant knows the request arrived.
  if (sent && isAccess) {
    await sendEmail({
      to: [input.email],
      subject: 'We received your access request — AORTA-IQ',
      html: `<p>Dear ${name},</p>
<p>Thank you for requesting access to AORTA-IQ as a ${escapeHtml(input.role ?? '')}. Our team will verify your details and send you a single-use invite link by email.</p>
<p>If you did not make this request, you can ignore this message.</p>`,
    });
  }
}

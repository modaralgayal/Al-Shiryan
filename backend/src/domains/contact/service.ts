import { db } from '../../db/client';
import { contactMessages } from '../../db/schema';
import { audit } from '../../services/auditLog';
import { logger } from '../../core/logger';
import type { ContactMessage } from '@aorta-iq/shared';

/**
 * Stores a public contact-us submission, then (if an email provider is configured)
 * forwards it. The row is saved first, so a failed send never loses a submission.
 *
 * Env (all optional; without RESEND_API_KEY the message is stored only):
 *   RESEND_API_KEY    Resend API key (https://resend.com, free tier)
 *   CONTACT_EMAIL     recipient, default aortaiq@aortaiq.com
 *   CONTACT_FROM      verified sender, e.g. "AORTA-IQ <noreply@aortaiq.com>"
 */
export async function submitContact(input: ContactMessage): Promise<string> {
  const [row] = await db
    .insert(contactMessages)
    .values({
      name: input.name,
      company: input.company ? input.company : null,
      email: input.email,
      phone: input.phone ? input.phone : null,
      message: input.message,
    })
    .returning({ id: contactMessages.id });
  if (!row) throw Object.assign(new Error('insert_failed'), { statusCode: 500 });
  await audit(null, 'contact_submit', 'contact_messages', row.id, {});

  // Fire-and-forget: the visitor gets a success response regardless of the mail result.
  void forwardByEmail(input, row.id);
  return row.id;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

async function forwardByEmail(input: ContactMessage, id: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;
  const to = process.env.CONTACT_EMAIL ?? 'aortaiq@aortaiq.com';
  const from = process.env.CONTACT_FROM ?? 'AORTA-IQ <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: input.email,
        subject: `Contact form: ${input.name}${input.company ? ` (${input.company})` : ''}`,
        html: `<p><strong>Name:</strong> ${escapeHtml(input.name)}</p>
<p><strong>Company:</strong> ${escapeHtml(input.company ?? '—')}</p>
<p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
<p><strong>Phone:</strong> ${escapeHtml(input.phone ?? '—')}</p>
<p><strong>Message:</strong></p>
<p style="white-space:pre-wrap">${escapeHtml(input.message)}</p>
<p style="color:#64748b;font-size:12px">Stored as contact message ${id}</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) logger.warn('contact email rejected', { id, status: res.status });
  } catch (err) {
    logger.warn('contact email failed', { id, error: (err as Error).message });
  }
}

import { logger } from '../core/logger';

/**
 * Transactional email through Resend (https://resend.com). Returns false when it is not configured
 * or the send fails; callers decide whether that matters (contact stores first, so it never loses data).
 *
 * Env:
 *   RESEND_API_KEY  Resend API key (starts with "re_")
 *   EMAIL_FROM      verified sender, e.g. "AORTA-IQ <noreply@aortaiq.com>"
 */
export async function sendEmail(opts: {
  to: string[];
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const from = process.env.EMAIL_FROM ?? process.env.CONTACT_FROM ?? 'AORTA-IQ <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: opts.to, subject: opts.subject, html: opts.html, reply_to: opts.replyTo }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      logger.warn('email rejected', { status: res.status, subject: opts.subject });
      return false;
    }
    return true;
  } catch (err) {
    logger.warn('email failed', { error: (err as Error).message });
    return false;
  }
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

import { sendEmail, escapeHtml } from './email';
import type { Role } from '@aorta-iq/shared';

const ROLE_LABEL: Record<Role, string> = {
  doctor: 'Doctor',
  pharmacist: 'Pharmacist',
  admin: 'Administrator',
};

/**
 * Emails a single-use invite link to the person it was issued for. Returns false when Resend is
 * not configured or the send fails; callers decide what that means for them.
 */
export async function sendInviteEmail(opts: {
  to: string;
  role: Role;
  link: string;
  expiresInHours: number;
}): Promise<boolean> {
  const role = escapeHtml(ROLE_LABEL[opts.role]);
  return sendEmail({
    to: [opts.to],
    subject: 'Your AORTA-IQ invitation',
    html: `<p>Hello,</p>
<p>You have been invited to join AORTA-IQ as a ${role}.</p>
<p><a href="${escapeHtml(opts.link)}" style="display:inline-block;padding:10px 18px;background:#1e40af;color:#ffffff;text-decoration:none;border-radius:6px">Create your account</a></p>
<p>Or copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(opts.link)}</span></p>
<p>This link can be used once and expires in ${opts.expiresInHours} hours. If you did not expect this invitation, you can ignore this email.</p>`,
  });
}

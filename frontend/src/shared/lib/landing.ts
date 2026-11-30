import type { User } from '@aorta-iq/shared';

/** Doctors and pharmacists must tick the copyright + confidentiality undertaking before using staff pages. */
export function needsPrivacyAck(user: Pick<User, 'role' | 'privacyAcceptedAt'> | null): boolean {
  if (!user) return false;
  return (user.role === 'doctor' || user.role === 'pharmacist') && !user.privacyAcceptedAt;
}

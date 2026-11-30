import { z } from 'zod';
import { roleSchema } from './enums';

/** Frontend sends the Firebase ID token; backend exchanges it for a session cookie. */
export const loginSchema = z.object({
  idToken: z.string().min(1),
});

const userSchema = z.object({
  id: z.string().uuid(),
  firebaseUid: z.string(),
  email: z.string().email(),
  role: roleSchema,
  fullName: z.string(),
  status: z.enum(['invited', 'active', 'disabled']),
  invitedBy: z.string().uuid().nullable(),
  // Professional IDs self-assigned at registration (doctor / pharmacist only).
  doctorId: z.string().nullable(),
  pharmacistId: z.string().nullable(),
  // ISO time the copyright + confidentiality undertaking was accepted; null if not yet.
  privacyAcceptedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type User = z.infer<typeof userSchema>;

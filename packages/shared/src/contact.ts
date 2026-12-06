import { z } from 'zod';

/** Fields shared by both public forms. Validated on the client and again on the server. */
const contactFields = {
  name: z.string().trim().min(2, 'name_too_short').max(120),
  company: z.string().trim().max(160).optional().or(z.literal('')),
  email: z.string().trim().email('invalid_email').max(254),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{6,25}$/, 'invalid_phone')
    .optional()
    .or(z.literal('')),
};

/** "Contact us" form on the home page. */
export const contactMessageSchema = z.object({
  ...contactFields,
  message: z.string().trim().min(10, 'message_too_short').max(2000),
});
export type ContactMessage = z.infer<typeof contactMessageSchema>;

/** "Request access" form on the login page: asks for an invite link to create an account. */
export const accessRequestSchema = z.object({
  ...contactFields,
  // Company and phone are required here: the team needs both to verify a requester.
  company: z.string().trim().min(2, 'company_required').max(160),
  phone: z.string().trim().regex(/^[+0-9 ()-]{6,25}$/, 'invalid_phone'),
  role: z.enum(['doctor', 'pharmacist'], { errorMap: () => ({ message: 'role_required' }) }),
  professionalId: z.string().trim().min(3, 'professional_id_required').max(60),
  message: z.string().trim().max(2000).optional().or(z.literal('')),
});
export type AccessRequest = z.infer<typeof accessRequestSchema>;

/** Public address shown on the contact section. Single source for the UI. */
export const CONTACT_EMAIL = 'aortaiq@aortaiq.com';

import { z } from 'zod';

/** Public "Contact us" form body. Validated on the client and again on the server. */
export const contactMessageSchema = z.object({
  name: z.string().trim().min(2, 'name_too_short').max(120),
  company: z.string().trim().max(160).optional().or(z.literal('')),
  email: z.string().trim().email('invalid_email').max(254),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{6,25}$/, 'invalid_phone')
    .optional()
    .or(z.literal('')),
  message: z.string().trim().min(10, 'message_too_short').max(2000),
});
export type ContactMessage = z.infer<typeof contactMessageSchema>;

/** Public address shown on the contact section. Single source for the UI. */
export const CONTACT_EMAIL = 'aortaiq@aortaiq.com';

import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import rateLimit from 'express-rate-limit';
import { contactMessageSchema } from '@aorta-iq/shared';
import { validateBody } from '../../middleware/validate';
import { submitContact } from './service';

export const contactRouter = Router();

// Public, unauthenticated endpoint: tighter than the global limiter to stop spam.
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'rate_limited' },
});

contactRouter.post('/', contactLimiter, validateBody(contactMessageSchema), asyncRoute(async (req, res) => {
  const id = await submitContact(req.body);
  res.status(201).json({ ok: true, id });
}));

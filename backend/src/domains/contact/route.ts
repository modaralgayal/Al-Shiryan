import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import rateLimit from 'express-rate-limit';
import { accessRequestSchema, contactMessageSchema } from '@aorta-iq/shared';
import { validateBody } from '../../middleware/validate';
import { submitAccessRequest, submitContact } from './service';

export const contactRouter = Router();

// Public, unauthenticated endpoints: tighter than the global limiter to stop spam.
const publicLimiter = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  });

// "Contact us" (home page).
contactRouter.post('/', publicLimiter(), validateBody(contactMessageSchema), asyncRoute(async (req, res) => {
  const id = await submitContact(req.body);
  res.status(201).json({ ok: true, id });
}));

// "Request access" (login page).
contactRouter.post('/access', publicLimiter(), validateBody(accessRequestSchema), asyncRoute(async (req, res) => {
  const id = await submitAccessRequest(req.body);
  res.status(201).json({ ok: true, id });
}));

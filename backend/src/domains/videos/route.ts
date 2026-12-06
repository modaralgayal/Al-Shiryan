import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import rateLimit from 'express-rate-limit';
import { PHARMACIST_VIDEOS, pharmacistVideoKey } from '@aorta-iq/shared';
import { presignGet } from '../files/r2';

export const videosRouter = Router();

// Public page: anyone can watch the tips, so the list is rate limited instead of login-gated.
const videosLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

/**
 * Lists the pharmacist tip videos with short-lived links (1 hour, so a video can finish and seek
 * after the page has loaded). The bucket stays private: links are signed per request and the
 * client never sees a storage key.
 */
videosRouter.get('/', videosLimiter, asyncRoute(async (_req, res) => {
  const videos = await Promise.all(
    PHARMACIST_VIDEOS.map(async (v) => ({
      id: v.id,
      title: v.title,
      url: await presignGet(pharmacistVideoKey(v.id), { expiresIn: 3600 }),
    })),
  );
  res.set('Cache-Control', 'private, no-store');
  res.json({ videos });
}));

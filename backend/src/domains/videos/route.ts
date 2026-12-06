import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import {
  PHARMACIST_VIDEOS,
  PHARMACIST_VIDEO_ROLES,
  pharmacistVideoKey,
} from '@aorta-iq/shared';
import { presignGet } from '../files/r2';

export const videosRouter = Router();
videosRouter.use(authenticate, requireRole(...PHARMACIST_VIDEO_ROLES));

/**
 * Lists the pharmacist tip videos with short-lived links (1 hour, so a video can finish and seek
 * after the page has loaded). The bucket stays private: links are signed per request and the
 * client never sees a storage key.
 */
videosRouter.get('/', asyncRoute(async (_req, res) => {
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

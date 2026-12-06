import express from 'express';
import cookieParser from 'cookie-parser';
import { securityMiddlewares } from '../middleware/security';
import { errorHandler } from './errors';
import { authRouter } from '../domains/auth';
import { drugsRouter } from '../domains/drugs';
import { adminRouter } from '../domains/accounts';
import { patientsRouter } from '../domains/patients';
import { prescriptionsRouter } from '../domains/prescriptions';
import { pharmacistRouter } from '../domains/pharmacist';
import { filesRouter } from '../domains/files';
import { libraryRouter } from '../domains/library';
import { contactRouter } from '../domains/contact';
import { qrRouter } from '../domains/qr';
import { rxShareRouter } from '../domains/rxshare';
import { guidelinesRouter } from '../domains/guidelines';
import { ebmgRouter } from '../domains/ebmg';
import { medbaseRouter } from '../domains/medbase';
import { videosRouter } from '../domains/videos/route';

/**
 * Composes the Express app. Each domain owns its router (exported from its
 * `index.ts`); this layer only wires global middleware + mounts them. Factored
 * out so tests can `import { createApp }` without booting the server.
 */
export function createApp() {
  const app = express();
  // Render (and any reverse proxy) terminates TLS in front of the API. Trust exactly one hop so
  // rate limiting sees the real client IP and req.secure reflects the HTTPS origin.
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(cookieParser());
  securityMiddlewares().forEach((m) => app.use(m));

  app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

  app.use('/api/auth', authRouter);
  app.use('/api/drugs', drugsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/patients', patientsRouter);
  app.use('/api/prescriptions', prescriptionsRouter);
  app.use('/api/pharmacist', pharmacistRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/library', libraryRouter);
  app.use('/api/contact', contactRouter);
  app.use('/api/qr', qrRouter);
  app.use('/api/rx', rxShareRouter);
  app.use('/api/guidelines', guidelinesRouter);
  app.use('/api/ebmg', ebmgRouter);
  app.use('/api/medbase', medbaseRouter);
  app.use('/api/videos', videosRouter);

  app.use(errorHandler);
  return app;
}

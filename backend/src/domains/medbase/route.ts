import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { config } from '../../core/config';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { audit } from '../../services/auditLog';
import { buildMedbaseToken } from './token';

export const medbaseRouter = Router();

// Medbase drug knowledge is for doctors and pharmacists only.
medbaseRouter.use(authenticate, requireRole('doctor', 'pharmacist'));

/**
 * Starts the Medbase Portal login. We sign a short-lived RS256 token for the current user and
 * return the portal link that carries it. The browser navigates there. Medbase verifies the
 * token with our public key, so no secret is sent to Medbase and no call is made to them here.
 * POST (not GET) so the origin guard blocks cross-site triggers.
 */
medbaseRouter.post('/sso', asyncRoute(async (req, res) => {
  const user = req.user!;
  if (!user.privacyAcceptedAt) return res.status(403).json({ error: 'privacy_ack_required' });

  const privateKey = config.medbaseJwtPrivateKey();
  const iss = config.medbaseIss();
  if (!privateKey || !iss) return res.status(503).json({ error: 'medbase_not_configured' });

  const token = buildMedbaseToken(
    { id: user.id, email: user.email, fullName: user.fullName ?? '' },
    iss,
    privateKey,
  );
  const url = `${config.medbasePortalUrl().replace(/\/+$/, '')}/#/search?jwt=${token}`;

  await audit(user.id, 'medbase_sso_launch', 'medbase');
  res.json({ url });
}));

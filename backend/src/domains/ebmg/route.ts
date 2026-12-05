import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import { config } from '../../core/config';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { audit } from '../../services/auditLog';
import { logger } from '../../core/logger';

export const ebmgRouter = Router();

// EBM Guidelines (Duodecim) is available to doctors and pharmacists only.
ebmgRouter.use(authenticate, requireRole('doctor', 'pharmacist'));

const TOKEN_URL = 'https://login.duodecim.fi/oauth2/token';
const SSO_URL = 'https://login.duodecim.fi/oauth2/sso';
const REDIRECT_URI = 'https://www.ebm-guidelines.com/apps/duoauth/auth?url=/';
const TOKEN_TIMEOUT_MS = 15_000;

/**
 * Starts single sign-on into EBM Guidelines. The client credentials stay on the server:
 * we exchange them for a one-time sso_token and return the Duodecim SSO URL that carries it.
 * The browser then navigates there. POST (not GET) so the origin guard blocks cross-site triggers.
 */
ebmgRouter.post('/sso', asyncRoute(async (req, res) => {
  const user = req.user!;
  if (!user.privacyAcceptedAt) return res.status(403).json({ error: 'privacy_ack_required' });

  const clientId = config.ebmgClientId();
  const clientSecret = config.ebmgClientSecret();
  if (!clientId || !clientSecret) return res.status(503).json({ error: 'ebmg_not_configured' });

  let ssoToken: string | undefined;
  try {
    const tokenRes = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'sso_token',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: REDIRECT_URI,
      }),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
    if (!tokenRes.ok) {
      // Status only: the body can contain credentials or tokens.
      logger.warn('ebmg token request refused', { status: tokenRes.status });
      throw new Error('token_refused');
    }
    const data = (await tokenRes.json()) as { sso_token?: unknown };
    if (typeof data.sso_token === 'string' && data.sso_token) ssoToken = data.sso_token;
  } catch (err) {
    if (!(err instanceof Error && err.message === 'token_refused'))
      logger.warn('ebmg token request failed', { error: (err as Error).message });
    await audit(user.id, 'ebmg_sso_failed', 'ebmg');
    return res.status(502).json({ error: 'ebmg_unavailable' });
  }
  if (!ssoToken) {
    await audit(user.id, 'ebmg_sso_failed', 'ebmg');
    return res.status(502).json({ error: 'ebmg_unavailable' });
  }

  const url = new URL(SSO_URL);
  url.searchParams.set('sso_token', ssoToken);
  url.searchParams.set('redirect_uri', REDIRECT_URI);

  await audit(user.id, 'ebmg_sso_launch', 'ebmg');
  res.json({ url: url.toString() });
}));

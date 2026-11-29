import type { Response } from 'express';

export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? '__aorta_session';

const isProduction = () => process.env.NODE_ENV === 'production';

/**
 * Persistent, tamper-resistant session cookie. httpOnly always.
 *
 * Production: the web app and the API are on different sites (e.g. two onrender.com subdomains),
 * so the cookie must be SameSite=None; Secure to be sent on cross-site API calls. Cross-site
 * request forgery is then blocked by the Origin check in security.ts.
 *
 * Development: SameSite=Lax, since the Vite dev server (:5173) and the API (:3000) are same-site
 * and SameSite=None requires HTTPS.
 */
function cookieAttributes() {
  return isProduction()
    ? ({ httpOnly: true, secure: true, sameSite: 'none' as const, path: '/' })
    : ({ httpOnly: true, secure: false, sameSite: 'lax' as const, path: '/' });
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAge = Number(process.env.SESSION_COOKIE_MAX_AGE_MS ?? 1_209_600_000); // 14 days
  res.cookie(SESSION_COOKIE_NAME, token, { ...cookieAttributes(), maxAge });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, cookieAttributes());
}

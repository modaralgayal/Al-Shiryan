import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import type { RequestHandler } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Blocks cross-site writes. The session cookie is SameSite=None in production, so browsers would
 * attach it to a POST from any website. Browsers always send an Origin header on cross-site
 * requests, so a write whose Origin is present but not allowed is rejected. Requests without an
 * Origin (curl, server-to-server, tests) are not browser cross-site requests and pass through.
 */
function originGuard(allowed: string[]): RequestHandler {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.headers.origin;
    if (!origin || allowed.includes(origin)) return next();
    res.status(403).json({ error: 'forbidden_origin' });
  };
}

/** Helmet (secure headers/HSTS), CORS locked to the frontend origin, origin guard, brute-force limiter. */
export function securityMiddlewares() {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const origins = (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const corsMiddleware = cors({ origin: origins, credentials: true });
  return [helmet(), corsMiddleware, originGuard(origins), limiter];
}

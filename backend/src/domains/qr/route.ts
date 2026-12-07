import { Router } from 'express';
import { asyncRoute } from '../../core/asyncRoute';
import QRCode from 'qrcode';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { createPrescriptionQrAccess, createQrAccess, getQrSummary } from './service';
import { QR_TOKEN_PATTERN, qrLang } from './tokens';

export const qrRouter = Router();

/** Public endpoints: per-IP cap on top of the per-token open limit. */
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

/** Public URL base of the frontend (first configured origin). */
function clientOrigin(): string {
  return (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim().replace(/\/$/, '');
}

/** The response every QR generator returns: the link, its image, and when it expires. */
async function qrResponse(token: string, expiresAt: Date, lang: 'en' | 'ar') {
  const url = `${clientOrigin()}/qr/${token}?lang=${lang}`;
  const qrDataUrl = await QRCode.toDataURL(url, { margin: 2, width: 320 });
  return { url, qrDataUrl, expiresAt: expiresAt.toISOString() };
}

/** Doctor generates a 15-minute QR for one patient. Requires a doctor login. */
qrRouter.post('/patients/:id', authenticate, requireRole('doctor'), asyncRoute(async (req, res) => {
  const access = await createQrAccess(req.params.id!, req.user!.id);
  if (!access) return res.status(404).json({ error: 'not_found' });
  res.status(201).json(await qrResponse(access.token, access.expiresAt, qrLang(req.body)));
}));

/** Prescriber generates a 15-minute QR for one of their own prescriptions. */
qrRouter.post('/prescriptions/:id', authenticate, requireRole('doctor'), asyncRoute(async (req, res) => {
  const access = await createPrescriptionQrAccess(req.params.id!, req.user!.id);
  if (access === 'not_found') return res.status(404).json({ error: 'not_found' });
  if (access === 'forbidden') return res.status(403).json({ error: 'forbidden' });
  res.status(201).json(await qrResponse(access.token, access.expiresAt, qrLang(req.body)));
}));

/**
 * Public: scanning the QR code is enough. Returns the patient summary or the single prescription
 * the token was issued for, while the token is valid. Contains PHI, so it is never cached.
 */
qrRouter.get('/:token/summary', publicLimiter, asyncRoute(async (req, res) => {
  const token = req.params.token!;
  res.set('Cache-Control', 'no-store');
  if (!QR_TOKEN_PATTERN.test(token)) return res.status(404).json({ error: 'invalid' });
  const result = await getQrSummary(token);
  if (result.ok) {
    return res.json(
      result.kind === 'patient'
        ? { kind: 'patient', summary: result.summary }
        : { kind: 'prescription', prescription: result.prescription },
    );
  }
  switch (result.reason) {
    case 'expired':
      return res.status(410).json({ error: 'expired' });
    case 'locked':
      return res.status(423).json({ error: 'locked' });
    default:
      return res.status(404).json({ error: 'invalid' });
  }
}));

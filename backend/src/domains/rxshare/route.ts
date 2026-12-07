import { Router } from 'express';
import QRCode from 'qrcode';
import rateLimit from 'express-rate-limit';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { asyncRoute } from '../../core/asyncRoute';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../auth/rbac';
import { db } from '../../db/client';
import { prescriptions, rxShareTokens } from '../../db/schema';
import { audit } from '../../services/auditLog';
import { getPrescription, getPrescriptionRow } from '../prescriptions/service';
import { generateQrToken, hashQrToken, qrLang } from '../qr/tokens';

/**
 * Printed prescriptions carry a QR code. Scanning it opens the prescription on the public site,
 * where it can be saved as a PDF. The link is a random token (only its hash is stored) that
 * expires after RX_SHARE_TTL_MS. The printed page is the same content the doctor issued.
 */
export const RX_SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const rxShareRouter = Router();

const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

/** Public URL base of the frontend (first configured origin). */
function clientOrigin(): string {
  return (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim().replace(/\/$/, '');
}

/** Doctor creates the share link (and QR image) for one of their own prescriptions. */
rxShareRouter.post('/prescriptions/:id/share', authenticate, requireRole('doctor'), asyncRoute(async (req, res) => {
  const rx = await getPrescriptionRow(req.params.id!);
  if (!rx || rx.deletedAt) return res.status(404).json({ error: 'not_found' });
  if (rx.doctorId !== req.user!.id) return res.status(403).json({ error: 'forbidden' });

  const { token, tokenHash } = generateQrToken();
  const expiresAt = new Date(Date.now() + RX_SHARE_TTL_MS);
  await db.insert(rxShareTokens).values({ tokenHash, prescriptionId: rx.id, createdBy: req.user!.id, expiresAt });
  await audit(req.user!.id, 'rx_share_create', 'prescriptions', rx.id, {});

  const url = `${clientOrigin()}/rx/${token}?lang=${qrLang(req.body)}`;
  const qrDataUrl = await QRCode.toDataURL(url, { margin: 2, width: 320 });
  res.status(201).json({ url, qrDataUrl, expiresAt: expiresAt.toISOString() });
}));

/** Public: the prescription behind a share token, while the token is unexpired. */
rxShareRouter.get('/:token', publicLimiter, asyncRoute(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const tokenHash = hashQrToken(req.params.token!);
  const [share] = await db
    .select({ prescriptionId: rxShareTokens.prescriptionId })
    .from(rxShareTokens)
    .innerJoin(prescriptions, eq(prescriptions.id, rxShareTokens.prescriptionId))
    .where(and(eq(rxShareTokens.tokenHash, tokenHash), gt(rxShareTokens.expiresAt, new Date()), isNull(prescriptions.deletedAt)))
    .limit(1);
  if (!share) return res.status(404).json({ error: 'invalid' });
  const prescription = await getPrescription(share.prescriptionId);
  if (!prescription) return res.status(404).json({ error: 'invalid' });
  res.json({ prescription });
}));

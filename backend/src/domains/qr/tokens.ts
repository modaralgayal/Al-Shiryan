import { createHash, randomBytes } from 'node:crypto';

/** A QR access link is valid for 15 minutes after the doctor generates it. */
export const QR_TOKEN_TTL_MS = 15 * 60 * 1000;
/** Summary views allowed per token before it locks. */
export const QR_MAX_ATTEMPTS = 5;

/** URL-safe token: 32 random bytes → 43 base64url characters. */
export const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateQrToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashQrToken(token) };
}

/** Only this hash is stored. The raw token exists only in the QR code and URL. */
export function hashQrToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type QrStatus = 'valid' | 'expired' | 'locked';

/** Pure status check. `expired` takes precedence over `locked`. */
export function qrStatus(
  row: { expiresAt: Date; attempts: number; maxAttempts: number },
  now: Date = new Date(),
): QrStatus {
  if (now.getTime() >= row.expiresAt.getTime()) return 'expired';
  if (row.attempts >= row.maxAttempts) return 'locked';
  return 'valid';
}

/** QR codes open the public page in English or Arabic. The doctor picks the language before generating. */
export function qrLang(body: unknown): 'en' | 'ar' {
  return (body as { lang?: unknown } | undefined)?.lang === 'ar' ? 'ar' : 'en';
}

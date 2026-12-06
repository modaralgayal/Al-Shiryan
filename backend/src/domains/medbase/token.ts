import { createSign } from 'node:crypto';

/** Medbase accepts tokens up to one hour old. We issue short-lived tokens for a single click. */
export const MEDBASE_TOKEN_TTL_SECONDS = 15 * 60;

export type MedbaseUser = { id: string; email: string; fullName: string };

const b64url = (input: string | Buffer) =>
  Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/**
 * Builds the RS256-signed login token that Medbase Portal verifies with our public key.
 * `sub` is the user's Aorta UUID (agreed with Medbase). `iss` selects the Medbase content package.
 */
export function buildMedbaseToken(
  user: MedbaseUser,
  iss: string,
  privateKeyPem: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const [given = '', ...rest] = user.fullName.trim().split(/\s+/);
  const payload = {
    iss,
    org: 'Aorta IQ',
    sub: user.id,
    email: user.email,
    given_name: given,
    family_name: rest.join(' '),
    iat: nowSeconds,
    exp: nowSeconds + MEDBASE_TOKEN_TTL_SECONDS,
  };
  const header = { alg: 'RS256', typ: 'JWT' };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signature = createSign('RSA-SHA256').update(signingInput).sign(privateKeyPem);
  return `${signingInput}.${b64url(signature)}`;
}

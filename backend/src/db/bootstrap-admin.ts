import 'dotenv/config';
import { eq, and, isNull } from 'drizzle-orm';
import { db } from './client';
import { users } from './schema';
import { firebaseEnabled, getUserByEmail, setCustomUserClaims } from '../auth/firebaseAdmin';
import { audit } from '../services/auditLog';

/**
 * One-time bootstrap for the FIRST admin. Admin invites need an admin to be signed in, so the
 * first admin cannot be invited. This script links an existing Firebase Auth user to an admin row.
 *
 * Prerequisites:
 *   1. Create the user in Firebase Console → Authentication → Users (email + password).
 *   2. ADMIN_EMAIL_ALLOWLIST contains that email.
 *   3. FIREBASE_SERVICE_ACCOUNT_JSON is set.
 *
 * It refuses to run if any active admin already exists, so it cannot be used to add admins later.
 * Usage: pnpm --filter @aorta-iq/backend db:bootstrap-admin <email> <full name>
 */

function fail(message: string): never {
  console.error(`[bootstrap-admin] ${message}`);
  process.exit(1);
}

async function main() {
  const [rawEmail, ...nameParts] = process.argv.slice(2);
  const email = rawEmail?.trim().toLowerCase() ?? '';
  const fullName = nameParts.join(' ').trim();
  if (!email || !fullName) fail('Usage: db:bootstrap-admin <email> <full name>');

  if (!firebaseEnabled) fail('FIREBASE_SERVICE_ACCOUNT_JSON is not set or invalid.');

  const allowlist = (process.env.ADMIN_EMAIL_ALLOWLIST ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!allowlist.includes(email)) fail('This email is not in ADMIN_EMAIL_ALLOWLIST.');

  const [existingAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'admin'), isNull(users.deletedAt)))
    .limit(1);
  if (existingAdmin) fail('An active admin already exists. Add further admins through the invite flow.');

  const [emailClash] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)))
    .limit(1);
  if (emailClash) fail('An active user with this email already exists.');

  let firebaseUser;
  try {
    firebaseUser = await getUserByEmail(email);
  } catch {
    fail('No Firebase Auth user with this email. Create it in Firebase Console → Authentication first.');
  }

  const [row] = await db
    .insert(users)
    .values({
      firebaseUid: firebaseUser.uid,
      email,
      role: 'admin',
      fullName,
      status: 'active',
    })
    .returning({ id: users.id });
  if (!row) fail('Insert failed.');

  await setCustomUserClaims(firebaseUser.uid, { role: 'admin' });
  await audit(row.id, 'user_registered', 'users', row.id, { role: 'admin', bootstrap: true });

  console.log(`[bootstrap-admin] Created admin ${email} (${row.id}). You can now sign in.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('[bootstrap-admin] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});

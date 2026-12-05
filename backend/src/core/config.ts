function str(name: string, fallback = ''): string {
  const v = process.env[name];
  return v === undefined ? fallback : v;
}

/**
 * Centralised, typed access to environment configuration. Keeps env-var names in
 * one place so domains never read `process.env` ad-hoc (easier to validate and
 * to mock in tests).
 */
export const config = {
  port: () => Number(process.env.PORT ?? 3000),
  databaseUrl: () => str('DATABASE_URL'),
  clientOrigin: () => str('CLIENT_ORIGIN'),
  sessionCookieMaxAgeMs: () => Number(process.env.SESSION_COOKIE_MAX_AGE_MS ?? 1_209_600_000),
  adminEmailAllowlist: () => str('ADMIN_EMAIL_ALLOWLIST'),
  devAuthBypass: () => process.env.DEV_AUTH_BYPASS === 'true',
  /** EBM Guidelines (Duodecim) SSO credentials, issued by Duodecim. Never sent to the browser. */
  ebmgClientId: () => str('EBMG_CLIENT_ID'),
  ebmgClientSecret: () => str('EBMG_CLIENT_SECRET'),
  isProd: () => process.env.NODE_ENV === 'production',
};

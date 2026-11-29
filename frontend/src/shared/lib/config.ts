/** Build-time configuration, read once. Defaults suit local development. */
export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:3000';

/** Public CDN for brand media. Empty means the copies bundled in /public are used. */
export const MEDIA_BASE = ((import.meta.env.VITE_MEDIA_BASE_URL as string | undefined) ?? '').replace(/\/$/, '');

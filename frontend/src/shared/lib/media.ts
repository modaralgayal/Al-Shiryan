import { MEDIA_BASE } from './config';

/**
 * Brand photography. Files are WebP at two widths (600 and 1200 px).
 * VITE_MEDIA_BASE_URL points at a public CDN bucket when one is configured; otherwise the
 * copies bundled in /public/brand are used, so the site works without any setup.
 */
export type BrandImage =
  | 'hero-surgery'
  | 'research-lab'
  | 'pharmacy-vials'
  | 'theatre-team'
  | 'eprescription'
  | 'ehr'
  | 'health-id'
  | 'ebmg'
  | 'medbase'
  | 'duodecim'
  | 'hero-doctor'
  | 'hero-pharmacist';

export function brandImageUrl(name: BrandImage, width: 600 | 1200 = 1200): string {
  return `${MEDIA_BASE}/brand/${name}-${width}.webp`;
}

export function brandImageSrcSet(name: BrandImage): string {
  return `${brandImageUrl(name, 600)} 600w, ${brandImageUrl(name, 1200)} 1200w`;
}

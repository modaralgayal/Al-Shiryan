import { brandImageSrcSet, brandImageUrl, type BrandImage } from '../lib/media';

/**
 * How the photo fills its box:
 * - cover: crops to fill (default; used for decorative thumbnails)
 * - contain: shows the whole picture, letterboxed inside the box
 * - natural: keeps the picture's own proportions, so nothing is cut (used for banners)
 */
export type PhotoFit = 'cover' | 'contain' | 'natural';

const FIT_CLASS: Record<PhotoFit, string> = {
  cover: 'h-full w-full object-cover',
  contain: 'h-full w-full object-contain',
  natural: 'block h-auto w-full',
};

/** Responsive brand photo: serves the 600px or 1200px WebP depending on the viewport. */
export function BrandPhoto({
  name,
  alt,
  sizes = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw',
  className = '',
  fit = 'cover',
}: {
  name: BrandImage;
  alt: string;
  sizes?: string;
  className?: string;
  fit?: PhotoFit;
}) {
  return (
    <img
      src={brandImageUrl(name, 1200)}
      srcSet={brandImageSrcSet(name)}
      sizes={sizes}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`${FIT_CLASS[fit]} ${className}`.trim()}
    />
  );
}

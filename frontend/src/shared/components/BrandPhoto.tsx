import { brandImageSrcSet, brandImageUrl, type BrandImage } from '../lib/media';

/** Responsive brand photo: serves the 600px or 1200px WebP depending on the viewport. */
export function BrandPhoto({
  name,
  alt,
  sizes = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw',
  className = '',
}: {
  name: BrandImage;
  alt: string;
  sizes?: string;
  className?: string;
}) {
  return (
    <img
      src={brandImageUrl(name, 1200)}
      srcSet={brandImageSrcSet(name)}
      sizes={sizes}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

import type { ReactNode } from 'react';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';
import type { BrandImage } from '../../../shared/lib/media';

/** Gradient used on one highlighted word of a headline. */
export const ACCENT_TEXT = 'bg-gradient-to-r from-sky-300 via-teal-300 to-emerald-300 bg-clip-text text-transparent';

/** White rectangular call-to-action, styled after the Bayer site. */
export const CTA_BUTTON =
  'inline-flex w-fit items-center gap-3 bg-white px-5 py-3 text-xs font-bold uppercase italic tracking-wide text-slate-900 transition hover:bg-slate-100';

interface SlantedFeatureProps {
  image: BrandImage;
  eyebrow: string;
  /** Headline. Wrap the highlighted part in a span with ACCENT_TEXT. */
  title: ReactNode;
  children: ReactNode;
  /** Photo on the right instead of the left. */
  reverse?: boolean;
  headingId?: string;
}

/**
 * Dark band with a photo on one side and text on the other. On large screens the photo's
 * inner edge is slanted, so the text panel overlaps the picture diagonally (Bayer-style).
 */
export function SlantedFeature({ image, eyebrow, title, children, reverse = false, headingId }: SlantedFeatureProps) {
  const slant = reverse
    ? 'lg:[clip-path:polygon(14%_0,100%_0,100%_100%,0_100%)]'
    : 'lg:[clip-path:polygon(0_0,100%_0,86%_100%,0_100%)]';
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-3xl bg-slate-900 text-white">
      <div className="grid lg:min-h-[30rem] lg:grid-cols-2">
        <div className={`relative min-h-[16rem] ${reverse ? 'lg:order-2' : ''}`}>
          <BrandPhoto
            name={image}
            alt=""
            sizes="(min-width: 1024px) 50vw, 100vw"
            className={`absolute inset-0 ${slant}`}
          />
        </div>
        <div className={`flex items-center px-6 py-12 sm:px-12 lg:px-16 ${reverse ? 'lg:order-1' : ''}`}>
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky-300">{eyebrow}</p>
            <h2 id={headingId} className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
              {title}
            </h2>
            <div className="mt-6 space-y-4 leading-relaxed text-slate-200">{children}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

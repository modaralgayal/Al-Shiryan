import { useTranslation } from 'react-i18next';

const POSTER = '/media/hero-poster.webp';
const VIDEO = '/media/hero.mp4';

/**
 * Full-viewport hero. A muted video loops continuously over a poster image.
 * No playback controls. Users who prefer reduced motion get the static poster only.
 * The header is transparent over this section (see Layout), so the content sits
 * behind it and the text is pushed down to clear the header.
 */
export function HomeHero() {
  const { t } = useTranslation();
  const reduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <section
      aria-labelledby="hero-title"
      className="relative h-[100svh] min-h-[560px] w-screen overflow-hidden bg-slate-900 text-white [inset-inline-start:50%] [margin-inline-start:-50vw]"
    >
      {reduced ? (
        <img src={POSTER} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src={VIDEO}
          poster={POSTER}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        />
      )}

      <div className="absolute inset-0 bg-gradient-to-b from-slate-900/70 via-slate-900/30 to-slate-900/80" aria-hidden="true" />

      <div className="relative z-10 mx-auto flex h-full max-w-6xl items-end px-6 pb-16 sm:px-10 lg:px-14">
        <div className="max-w-2xl">
          <h1 id="hero-title" className="text-4xl font-bold tracking-tight sm:text-6xl">
            {t('heroTitle')}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-100 sm:text-lg">{t('heroSubtitle')}</p>
        </div>
      </div>
    </section>
  );
}

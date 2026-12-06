import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';
import type { BrandImage } from '../../../shared/lib/media';
import { useAuth } from '../../../shared/lib/useAuth';

const POSTER = '/media/hero-poster.webp';
/** Candidate clips, in play order. Missing files are skipped when the page loads. */
const CANDIDATES = ['/media/newhero1.mp4', '/media/newhero2.mp4'];

/** Doctors and pharmacists see a fixed photo for their role instead of the video. */
const STAFF_PHOTO: Partial<Record<string, BrandImage>> = {
  doctor: 'hero-doctor',
  pharmacist: 'hero-pharmacist',
};

/** Result of the clip check, kept for the whole session so returning to the page does not repeat it. */
let cachedClips: string[] | null = null;

/** Returns the candidate clips that actually exist as video files. */
async function availableClips(urls: string[]): Promise<string[]> {
  const checks = await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { method: 'HEAD' });
        // Dev servers may answer a missing file with the HTML page, so require a video type.
        return res.ok && (res.headers.get('content-type') ?? '').startsWith('video/');
      } catch {
        return false;
      }
    }),
  );
  return urls.filter((_, i) => checks[i]);
}

/**
 * Full-viewport hero. Muted video clips play in turn over a poster image.
 * One clip loops on its own. Several clips play one after another and then start again.
 * Doctors and pharmacists get a still photo for their role instead (no video).
 * No playback controls. Users who prefer reduced motion get the static poster only.
 * The header is transparent over this section (see Layout), so the content sits
 * behind it and the text is pushed down to clear the header.
 */
export function HomeHero() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const staffPhoto = user ? STAFF_PHOTO[user.role] ?? null : null;
  const videoRef = useRef<HTMLVideoElement>(null);
  // null = still checking which clips exist. Nothing is shown then except the dark background,
  // so the logo never flashes while the page loads.
  const [clips, setClips] = useState<string[] | null>(cachedClips);
  const [index, setIndex] = useState(0);
  const reduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (cachedClips || staffPhoto) return;
    let alive = true;
    availableClips(CANDIDATES).then((found) => {
      cachedClips = found;
      if (alive) setClips(found);
    });
    return () => {
      alive = false;
    };
  }, [staffPhoto]);

  const current = !staffPhoto && clips && clips.length ? clips[index % clips.length] : undefined;

  // Start each clip when it becomes the current one (browsers do not always restart on src change).
  useEffect(() => {
    const el = videoRef.current;
    if (!el || reduced) return;
    el.play().catch(() => {});
  }, [current, reduced]);

  // Browsers may pause or drop frames of a background tab. Resume when the tab is shown again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') videoRef.current?.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  return (
    <section
      aria-labelledby="hero-title"
      className="relative h-[100svh] min-h-[560px] w-screen overflow-hidden bg-slate-900 text-white [inset-inline-start:50%] [margin-inline-start:-50vw]"
    >
      {staffPhoto ? (
        <>
          <BrandPhoto name={staffPhoto} alt="" sizes="100vw" className="absolute inset-0" />
          {/* Darkens the bottom of the photo so the headline stays readable. */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/85 via-slate-900/35 to-transparent" aria-hidden="true" />
        </>
      ) : reduced || (clips !== null && !current) ? (
        <img src={POSTER} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : current ? (
        <video
          ref={videoRef}
          key={current}
          className="absolute inset-0 h-full w-full object-cover"
          src={current}
          autoPlay
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          loop={clips!.length === 1}
          onEnded={() => setIndex((i) => (i + 1) % clips!.length)}
        />
      ) : null}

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

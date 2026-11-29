import { useTranslation } from 'react-i18next';

// Thumbnails for the video placeholders. Images come from frontend/public/media (see CREDITS.md).
const VIDEO_THUMBS = [
  { src: '/media/section-9628974.webp', title: 'phLearnTitleA', body: 'phLearnBodyA' },
  { src: '/media/section-2019420.webp', title: 'phLearnTitleB', body: 'phLearnBodyB' },
  { src: '/media/section-563423.webp', title: 'cardMedicalAdviceVideos', body: 'phVideosBody' },
] as const;

/** "Learn about" heading directly under the hero, followed by the videos section (placeholders for now). */
export function LearnAbout() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="learn-about-title" className="space-y-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('learnMore')}</p>
        <h2 id="learn-about-title" className="mt-2 text-2xl font-bold text-slate-900">
          {t('learnAbout')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">{t('phLearnBody')}</p>
      </div>

      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {VIDEO_THUMBS.map((v) => (
          <li key={v.src} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
            <div className="relative aspect-video overflow-hidden bg-slate-200">
              <img src={v.src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-brand-700 shadow">
                  <svg viewBox="0 0 24 24" className="h-6 w-6 translate-x-0.5" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </span>
            </div>
            <div className="p-5">
              <h3 className="font-semibold text-slate-900">{t(v.title)}</h3>
              <p className="mt-1 text-sm text-slate-500">{t(v.body)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

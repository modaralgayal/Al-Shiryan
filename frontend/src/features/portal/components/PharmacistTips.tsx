import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../../shared/lib/api';
import { useCopy } from '../../../shared/lib/bilingual';
import { Reveal } from './Reveal';

interface TipVideo {
  id: string;
  title: { en: string; ar: string };
  /** Short-lived signed link from the API. */
  url: string;
}

const COPY = {
  en: { heading: 'Pharmacist’s tips', error: 'The videos could not be loaded. Please refresh the page.' },
  ar: { heading: 'نصائح للصيادلة', error: 'تعذر تحميل المقاطع. يرجى تحديث الصفحة.' },
};

/** Pharmacist's tips: short videos served through the API as private, signed links. */
export function PharmacistTips() {
  const copy = useCopy(COPY);
  const { i18n } = useTranslation();
  const isAr = (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('ar');

  const { data, isError, isPending } = useQuery({
    queryKey: ['pharmacist-videos'],
    queryFn: () => api.get<{ videos: TipVideo[] }>('/api/videos'),
    // Links are valid for an hour; reuse them for most of that window.
    staleTime: 20 * 60 * 1000,
  });

  return (
    <Reveal>
      <section aria-labelledby="pharmacist-tips-title" className="space-y-6">
        <h2 id="pharmacist-tips-title" className="text-2xl font-bold text-slate-900">
          {copy.heading}
        </h2>

        {isError && (
          <p role="alert" className="text-sm text-red-600">
            {copy.error}
          </p>
        )}

        {!isError && (
          <ul className="grid gap-6 sm:grid-cols-2">
            {isPending &&
              [0, 1, 2, 3, 4].map((i) => (
                <li key={i} className="aspect-video animate-pulse rounded-2xl bg-slate-200" aria-hidden="true" />
              ))}
            {data?.videos.map((v) => (
              <li key={v.id} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                {/* preload="metadata": fetches only the header, so the first frame shows
                    without downloading the whole video. */}
                <video
                  controls
                  preload="metadata"
                  playsInline
                  src={v.url}
                  aria-label={isAr ? v.title.ar : v.title.en}
                  className="aspect-video w-full rounded-xl bg-black"
                />
                <h3 className="text-sm font-semibold leading-relaxed text-slate-900" dir={isAr ? 'rtl' : 'ltr'}>
                  {isAr ? v.title.ar : v.title.en}
                </h3>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Reveal>
  );
}

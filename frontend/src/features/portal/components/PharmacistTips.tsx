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
  en: {
    heading: 'Pharmacist’s tips',
    credit: 'Videos by Dr. Hayder Al-tukmagi, Clinical pharmacy consultant',
    hint: 'Short videos for pharmacists. Select to expand.',
    error: 'The videos could not be loaded. Please refresh the page.',
    empty: 'No videos yet.',
  },
  ar: {
    heading: 'نصائح للصيادلة',
    credit: 'مقاطع للدكتور حيدر الطكماجي، استشاري الصيدلة السريرية',
    hint: 'مقاطع قصيرة للصيادلة. اضغط للعرض.',
    error: 'تعذر تحميل المقاطع. يرجى تحديث الصفحة.',
    empty: 'لا توجد مقاطع بعد.',
  },
};

/**
 * Pharmacist's tips: short portrait (9:16) videos, served through the API as signed links.
 * Public: visible to everyone, with or without an account. Collapsed by default.
 */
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
      <section aria-labelledby="pharmacist-tips-title" className="space-y-4">
        <details className="group rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600">
            <span>
              <span role="heading" aria-level={2} id="pharmacist-tips-title" className="block text-xl font-bold text-slate-900">
                {copy.heading}
              </span>
              <span className="mt-1 block text-sm font-medium text-brand-700">{copy.credit}</span>
              <span className="mt-1 block text-sm text-slate-500">{copy.hint}</span>
            </span>
            <span
              aria-hidden="true"
              className="shrink-0 text-2xl leading-none text-brand-700 transition-transform group-open:rotate-45"
            >
              +
            </span>
          </summary>

          <div className="mt-6">
            {isError && (
              <p role="alert" className="text-sm text-red-600">
                {copy.error}
              </p>
            )}

            {!isError && (
              <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {isPending &&
                  [0, 1, 2, 3].map((i) => (
                    <li key={i} className="aspect-[9/16] animate-pulse rounded-2xl bg-slate-200" aria-hidden="true" />
                  ))}
                {data?.videos.map((v) => (
                  <li key={v.id} className="flex min-w-0 flex-col gap-2">
                    <h3 className="text-sm font-semibold leading-relaxed text-slate-900" dir={isAr ? 'rtl' : 'ltr'}>
                      {isAr ? v.title.ar : v.title.en}
                    </h3>
                    {/* 9:16 frame. object-cover crops any other ratio to fill it without distortion. */}
                    <div className="aspect-[9/16] overflow-hidden rounded-2xl bg-black">
                      <video
                        controls
                        preload="metadata"
                        playsInline
                        src={v.url}
                        aria-label={isAr ? v.title.ar : v.title.en}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!isPending && !isError && data?.videos.length === 0 && (
              <p className="text-sm text-slate-500">{copy.empty}</p>
            )}
          </div>
        </details>
      </section>
    </Reveal>
  );
}

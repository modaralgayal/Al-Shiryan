import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BrandImage } from '../lib/media';
import { BrandPhoto } from './BrandPhoto';

/** Stand-in for content the client hasn't supplied yet. Same footprint as a real card. */
export function PlaceholderCard({
  title,
  body,
  icon,
  image,
  fit = 'cover',
}: {
  title: string;
  body: string;
  icon?: ReactNode;
  image?: BrandImage;
  /** 'contain' shows the whole picture (no cropping) for screenshots. */
  fit?: 'cover' | 'contain';
}) {
  const { t } = useTranslation();
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      {image ? (
        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-50">
          <BrandPhoto name={image} alt={title} fit={fit} className="transition duration-500 group-hover:scale-105" />
          <span className="absolute start-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium text-brand-700 backdrop-blur">
            {t('comingSoon')}
          </span>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3 p-5 pb-0">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
            {icon ?? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M3 9h18M8 4v5" />
              </svg>
            )}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
            {t('comingSoon')}
          </span>
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-semibold text-slate-900">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-500">{body}</p>
        {!image && (
          <div className="mt-4 space-y-2" aria-hidden="true">
            <div className="h-2.5 w-11/12 rounded bg-slate-100" />
            <div className="h-2.5 w-8/12 rounded bg-slate-100" />
          </div>
        )}
      </div>
    </div>
  );
}

/** Full-width empty state for lists that have no entries yet. */
export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <p className="font-semibold text-slate-700">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{body}</p>
    </div>
  );
}

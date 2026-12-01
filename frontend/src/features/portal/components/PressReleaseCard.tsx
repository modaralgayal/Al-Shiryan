import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';
import type { PressRelease } from '../../../shared/lib/pressReleases';

/** Press release teaser. The whole card opens the full article page. */
export function PressReleaseCard({ article }: { article: PressRelease }) {
  const { t } = useTranslation();
  return (
    <Link
      to={`/press-releases/${article.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <BrandPhoto name={article.image} alt="" sizes="(min-width: 768px) 50vw, 100vw" fit="natural" />
      <div className="flex flex-1 flex-col p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{article.dateline}</p>
        <h3 className="mt-2 text-lg font-bold leading-snug text-slate-900">{article.title}</h3>
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">{article.body[0]}</p>
        <span className="mt-4 self-start text-sm font-semibold text-brand-700 underline">{t('readMore')}</span>
      </div>
    </Link>
  );
}

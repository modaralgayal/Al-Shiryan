import { Link, Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';
import { getPressRelease } from '../../../shared/lib/pressReleases';

/** Full text of one press release. */
export default function PressReleaseDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const article = getPressRelease(id);
  if (!article) return <Navigate to="/press-releases" replace />;

  return (
    <article className="mx-auto max-w-3xl">
      <Link to="/press-releases" className="text-sm font-semibold text-brand-700 underline">
        ← {t('backToPressReleases')}
      </Link>
      <div className="mt-6 overflow-hidden rounded-2xl shadow-sm">
        <BrandPhoto name={article.image} alt="" sizes="(min-width: 768px) 768px, 100vw" fit="natural" />
      </div>
      <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-brand-600">{article.dateline}</p>
      <h1 className="mt-2 text-2xl font-bold leading-snug text-slate-900 sm:text-3xl">{article.title}</h1>
      <div className="mt-6 space-y-4 text-base leading-relaxed text-slate-700">
        {article.body.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </article>
  );
}

import { useTranslation } from 'react-i18next';
import type { ResearchPaper } from '../../../shared/lib/research';
import { useCopy } from '../../../shared/lib/bilingual';

/**
 * One research paper: large headline with the key phrase in bold on the left,
 * a photo panel on the right, and an underlined "Find out more" link.
 */
export function ResearchPaperRow({ paper }: { paper: ResearchPaper }) {
  const { t } = useTranslation();
  const copy = useCopy({ en: paper.en, ar: paper.ar });
  const { before, strong, after } = copy.headline;
  return (
    <article className="grid overflow-hidden rounded-3xl bg-slate-100 md:grid-cols-2">
      <div className="flex flex-col justify-center gap-5 p-8 sm:p-12">
        <p className="text-sm text-slate-500">{copy.meta}</p>
        <h3 className="text-2xl font-light leading-snug text-slate-900 sm:text-3xl">
          {before}
          <strong className="font-bold">{strong}</strong>
          {after}
        </h3>
        <a
          href={paper.href}
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit border-b-2 border-brand-600 pb-1 text-sm font-semibold uppercase tracking-wide text-slate-900 hover:text-brand-700"
        >
          {t('findOutMore')}
          <span className="sr-only"> ({copy.title})</span>
        </a>
      </div>

      <div className="relative min-h-[14rem] bg-gradient-to-br from-brand-700 to-brand-600 md:min-h-[18rem]">
        {paper.image && (
          <img
            src={paper.image}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </div>
    </article>
  );
}

import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../../shared/lib/api';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';

type GuidelineSummary = { id: string; title: string; updatedAt: string };
type Guideline = GuidelineSummary & { body: string };

/**
 * Clinical guidelines shell (doctors and admins, read-only). Content is placeholder
 * until clinical editors supply guidelines; the list shows an empty state until then.
 */
export default function Guidelines() {
  const { id } = useParams();
  return id ? <GuidelineDetail id={id} /> : <GuidelineList />;
}

function GuidelineList() {
  const { t } = useTranslation();
  const q = useQuery({
    queryKey: ['guidelines'],
    queryFn: () => api.get<{ guidelines: GuidelineSummary[] }>('/api/guidelines'),
  });
  const items = q.data?.guidelines ?? [];
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl shadow-sm">
        <BrandPhoto name="ebmg" alt="" sizes="100vw" fit="natural" />
      </div>
      <h2 className="text-2xl font-semibold">{t('clinicalGuidelines')}</h2>
      <p className="text-sm text-slate-600">{t('guidelinesIntro')}</p>
      {q.isError && <p className="text-sm text-red-600">{(q.error as Error).message}</p>}
      {!q.isLoading && items.length === 0 && (
        <div className="rounded-lg border border-dashed bg-white p-6 text-center text-sm text-slate-500">
          {t('guidelinesEmpty')}
        </div>
      )}
      <ul className="divide-y rounded-lg border bg-white">
        {items.map((g) => (
          <li key={g.id} className="p-4">
            <Link to={`/guidelines/${g.id}`} className="font-medium text-brand-700 underline">{g.title}</Link>
            <div className="text-xs text-slate-500">{new Date(g.updatedAt).toLocaleDateString()}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GuidelineDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const q = useQuery({
    queryKey: ['guideline', id],
    queryFn: () => api.get<{ guideline: Guideline }>(`/api/guidelines/${id}`),
    retry: false,
  });
  if (q.isLoading) return <p className="text-sm text-slate-500">{t('loading')}</p>;
  if (q.isError || !q.data) return <p className="text-sm text-red-600">{t('notFound')}</p>;
  const g = q.data.guideline;
  return (
    <article className="space-y-4">
      <Link to="/guidelines" className="text-sm text-brand-700 underline">{t('backToGuidelines')}</Link>
      <h2 className="text-2xl font-semibold">{g.title}</h2>
      <button onClick={() => setOpen((o) => !o)} className="text-sm underline">
        {open ? t('collapse') : t('expand')}
      </button>
      {open && <div className="whitespace-pre-wrap rounded-lg border bg-white p-4 text-sm leading-relaxed">{g.body}</div>}
    </article>
  );
}

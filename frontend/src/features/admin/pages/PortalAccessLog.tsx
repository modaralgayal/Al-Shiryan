import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../../shared/lib/api';

type Portal = 'medbase' | 'duodecim';
type Entry = {
  id: string;
  ts: string;
  portal: Portal;
  outcome: 'launched' | 'failed';
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string | null;
};

const INPUT = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20';

const PORTAL_BADGE: Record<Portal, string> = {
  medbase: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  duodecim: 'bg-teal-50 text-teal-700 ring-teal-200',
};

/**
 * Admin oversight of the Medbase and Duodecim launch buttons. Lists who opened each portal and
 * when, and which Duodecim sign-in attempts failed. Read-only: the log cannot be edited here.
 */
export default function PortalAccessLog() {
  const { t } = useTranslation();
  const [portal, setPortal] = useState<'' | Portal>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const params = new URLSearchParams();
  if (portal) params.set('portal', portal);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();

  const log = useQuery({
    queryKey: ['admin-portal-access-log', qs],
    queryFn: () => api.get<{ entries: Entry[] }>(`/api/admin/portal-access-log${qs ? `?${qs}` : ''}`),
  });

  const entries = log.data?.entries ?? [];
  const hasFilter = !!(portal || from || to);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('portalAccessLog')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('portalAccessIntro')}</p>
      </div>

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-4">
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="pal-portal">{t('portal')}</label>
          <select id="pal-portal" value={portal} onChange={(e) => setPortal(e.target.value as '' | Portal)} className={INPUT}>
            <option value="">{t('portalAll')}</option>
            <option value="medbase">Medbase</option>
            <option value="duodecim">Duodecim</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="pal-from">{t('logFrom')}</label>
          <input id="pal-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="pal-to">{t('logTo')}</label>
          <input id="pal-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={INPUT} />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            disabled={!hasFilter}
            onClick={() => { setPortal(''); setFrom(''); setTo(''); }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {t('clearFilters')}
          </button>
        </div>
      </section>

      {log.isError && (
        <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {(log.error as Error).message}
        </p>
      )}

      {log.isLoading ? (
        <p className="text-sm text-slate-500">{t('loading')}</p>
      ) : entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">
          {t('noPortalAccess')}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-start">{t('logTime')}</th>
                <th scope="col" className="px-4 py-2.5 text-start">{t('portal')}</th>
                <th scope="col" className="px-4 py-2.5 text-start">{t('logResult')}</th>
                <th scope="col" className="px-4 py-2.5 text-start">{t('name')}</th>
                <th scope="col" className="px-4 py-2.5 text-start">{t('email')}</th>
                <th scope="col" className="px-4 py-2.5 text-start">{t('role')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700" dir="ltr">{new Date(e.ts).toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${PORTAL_BADGE[e.portal]}`}>
                      {e.portal === 'medbase' ? 'Medbase' : 'Duodecim'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium ${e.outcome === 'failed' ? 'text-red-600' : 'text-slate-600'}`}>
                      {e.outcome === 'failed' ? t('logFailed') : t('logOpened')}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{e.actorName ?? '—'}</td>
                  <td className="break-all px-4 py-3 text-slate-600">{e.actorEmail ?? '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{e.actorRole ? t(`role_${e.actorRole}`, { defaultValue: e.actorRole }) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

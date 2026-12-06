import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../../shared/lib/api';

type AccessRequest = {
  id: string;
  name: string;
  company: string | null;
  email: string;
  phone: string | null;
  role: string;
  professionalId: string;
  message: string | null;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
};

export default function AccessRequests() {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const requests = useQuery({
    queryKey: ['admin-access-requests'],
    queryFn: () => api.get<{ requests: AccessRequest[] }>('/api/admin/access-requests'),
  });

  const approve = useMutation({
    mutationFn: (id: string) => api.post<{ ok: boolean }>(`/api/admin/access-requests/${id}/approve`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-access-requests'] }),
    // A failed approve (409/502/404) leaves the list as it was; refresh it so the status is current.
    onError: () => qc.invalidateQueries({ queryKey: ['admin-access-requests'] }),
  });

  const errorMessage = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.status === 409) return t('approveNotPending');
      if (err.status === 502) return t('approveEmailFailed');
      if (err.status === 404) return t('approveNotFound');
    }
    return (err as Error).message;
  };

  const statusLabel = (status: string) =>
    ({ pending: t('pending'), sending: t('sending'), approved: t('approved') })[status] ?? status;

  const rows = requests.data?.requests ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('accessRequests')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('accessRequestsIntro')}</p>
      </div>

      {approve.isError && (
        <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage(approve.error)}
        </p>
      )}

      {requests.isLoading && <p className="text-sm text-slate-500">…</p>}
      {requests.data && rows.length === 0 && <p className="text-sm text-slate-500">{t('noAccessRequests')}</p>}

      <ul className="space-y-4">
        {rows.map((r) => {
          const busy = approve.isPending && approve.variables === r.id;
          const canApprove = r.status === 'pending' && !busy;
          return (
            <li key={r.id} className="rounded-lg border bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-lg font-semibold">{r.name}</p>
                  <p className="text-sm text-slate-500">
                    {t('role')}: {r.role} · {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                    {statusLabel(r.status)}
                  </span>
                  {canApprove && (
                    <button
                      type="button"
                      onClick={() => approve.mutate(r.id)}
                      className="rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
                    >
                      {t('approve')}
                    </button>
                  )}
                  {busy && <span className="text-sm text-slate-500">{t('approving')}</span>}
                </div>
              </div>

              <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <Field label={t('email')} value={r.email} />
                <Field label={t('phone')} value={r.phone} />
                <Field label={t('company')} value={r.company} />
                <Field label={t('professionalId')} value={r.professionalId} />
              </dl>
              {r.message && (
                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('message')}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{r.message}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="break-all">{value || '—'}</dd>
    </div>
  );
}

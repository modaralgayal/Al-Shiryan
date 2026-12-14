import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { patientCreateSchema, ageFromDateOfBirth, type PatientCreate } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';

const GENDERS = ['male', 'female', 'other', 'unknown'] as const;

/** Row shape returned by GET /api/patients (list summary, not the full record). */
type PatientSummary = {
  id: string;
  patientId: string;
  name: string;
  gender: (typeof GENDERS)[number];
  age: number | null;
};

const INPUT_BASE =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20';
const INPUT = `mt-1.5 ${INPUT_BASE}`;

/** White card with a title row. Both columns of the EHR list page use it. */
function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/**
 * Patient records: doctors create and search; admins can search and open records
 * (read-only). The Patient ID is issued by the system and shown after creation.
 */
export default function PatientRecords() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canWrite = user?.role === 'doctor';

  const [search, setSearch] = useState('');
  const list = useQuery({
    queryKey: ['patients', search],
    queryFn: () =>
      api.get<{ patients: PatientSummary[] }>(
        `/api/patients${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`,
      ),
  });

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<PatientCreate>({
    resolver: zodResolver(patientCreateSchema),
    defaultValues: { gender: 'unknown' },
  });
  // Live age preview while the date of birth is typed.
  const liveAge = ageFromDateOfBirth(watch('dateOfBirth'));

  const [issuedId, setIssuedId] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (data: PatientCreate) => api.post<{ patient: { patientId: string } }>('/api/patients', data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['patients'] });
      setIssuedId(res.patient.patientId);
      reset({ gender: 'unknown' });
    },
  });

  const fieldError = (name: keyof PatientCreate) =>
    errors[name] && <p className="mt-1 text-xs text-red-600">{(errors[name] as { message?: string }).message}</p>;

  const patients = list.data?.patients ?? [];

  return (
    <div className="space-y-6">
      <div className={`grid items-start gap-6 ${canWrite ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''}`}>
        {canWrite && (
          <Card title={t('newPatient')}>
            {issuedId && (
              <p role="status" className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
                <span>{t('patientIdNumber')}</span>
                <span className="font-mono font-semibold" dir="ltr">{issuedId}</span>
              </p>
            )}
            <form onSubmit={handleSubmit((d) => create.mutate(d))} className="space-y-5" noValidate>
              <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="pr-name">{t('name')}</label>
                <input id="pr-name" {...register('name')} className={INPUT} />
                {fieldError('name')}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700" htmlFor="pr-dateOfBirth">{t('dateOfBirth')}</label>
                  <input id="pr-dateOfBirth" type="date" {...register('dateOfBirth')} className={INPUT} />
                  {fieldError('dateOfBirth')}
                  <p className="mt-1 text-xs text-slate-500">
                    {t('age')}: <span className="font-medium text-slate-700">{liveAge !== null ? `${liveAge} ${t('yearsShort')}` : '—'}</span>
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700" htmlFor="pr-gender">{t('gender')}</label>
                  <select id="pr-gender" {...register('gender')} className={INPUT}>
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>{t(`gender_${g}`)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="pr-contactNumber">{t('contactNumber')}</label>
                <input id="pr-contactNumber" type="tel" dir="ltr" {...register('contactNumber')} className={INPUT} />
                {fieldError('contactNumber')}
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <button
                  disabled={isSubmitting || create.isPending}
                  className="rounded-lg bg-brand-700 px-5 py-2 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-50"
                >
                  {t('submit')}
                </button>
                {create.isError && <p role="alert" className="text-sm text-red-600">{(create.error as Error).message}</p>}
              </div>
            </form>
          </Card>
        )}

        <Card
          title={t('patients')}
          action={<span className="text-xs text-slate-500">{list.isLoading ? t('loading') : `${patients.length}`}</span>}
        >
          <div className="relative">
            <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400">
              <path fill="currentColor" d="M8.5 3a5.5 5.5 0 1 0 3.45 9.8l3.63 3.63a.75.75 0 1 0 1.06-1.06l-3.63-3.63A5.5 5.5 0 0 0 8.5 3Zm-4 5.5a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPatientsPlaceholder')}
              aria-label={t('searchPatientsPlaceholder')}
              className={`${INPUT_BASE} ps-9`}
            />
          </div>

          {list.isError && <p className="mt-4 text-sm text-red-600">{(list.error as Error).message}</p>}

          {!list.isLoading && patients.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">
              {t('noRecords')}
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-start">{t('name')}</th>
                    <th scope="col" className="px-4 py-2.5 text-start">{t('patientIdNumber')}</th>
                    <th scope="col" className="px-4 py-2.5 text-start">{t('age')}</th>
                    <th scope="col" className="px-4 py-2.5 text-start">{t('gender')}</th>
                    <th scope="col" className="px-4 py-2.5"><span className="sr-only">{t('openRecord')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {patients.map((p) => (
                    <tr key={p.id} className="transition hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600" dir="ltr">{p.patientId}</td>
                      <td className="px-4 py-3 text-slate-700">{p.age ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {t(`gender_${p.gender}`)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Link
                          to={`/patients/${p.id}`}
                          className="inline-flex items-center rounded-md border border-brand-700 px-3 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                        >
                          {t('openRecord')}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

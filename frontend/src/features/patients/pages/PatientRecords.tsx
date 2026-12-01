import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { patientCreateSchema, type PatientCreate } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';

const GENDERS = ['male', 'female', 'other', 'unknown'] as const;

/** Row shape returned by GET /api/patients (list summary, not the full record). */
type PatientSummary = {
  id: string;
  patientId: string;
  name: string;
  gender: (typeof GENDERS)[number];
  age: number | null;
};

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

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<PatientCreate>({
    resolver: zodResolver(patientCreateSchema),
    defaultValues: { gender: 'unknown' },
  });

  const [issuedId, setIssuedId] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (data: PatientCreate) => api.post<{ patient: { patientId: string } }>('/api/patients', data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['patients'] });
      setIssuedId(res.patient.patientId);
      reset({ gender: 'unknown' });
    },
  });

  const field = (label: string, name: keyof PatientCreate, type = 'text') => (
    <div>
      <label className="block text-sm" htmlFor={`pr-${name}`}>{t(label)}</label>
      <input id={`pr-${name}`} type={type} {...register(name)} className="mt-1 w-full rounded border px-3 py-2" />
      {errors[name] && <p className="text-sm text-red-600">{(errors[name] as { message?: string }).message}</p>}
    </div>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="overflow-hidden rounded-2xl shadow-sm lg:col-span-2">
        <BrandPhoto name="ehr" alt="" sizes="100vw" fit="natural" />
      </div>
      {canWrite && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">{t('newPatient')}</h2>
          {issuedId && (
            <p className="mb-4 rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
              {t('patientIdNumber')}: <span className="font-semibold" dir="ltr">{issuedId}</span>
            </p>
          )}
          <form onSubmit={handleSubmit((d) => create.mutate(d))} className="space-y-4">
            {field('name', 'name')}
            {field('dateOfBirth', 'dateOfBirth', 'date')}
            <div>
              <label className="block text-sm" htmlFor="pr-gender">{t('gender')}</label>
              <select id="pr-gender" {...register('gender')} className="mt-1 w-full rounded border px-3 py-2">
                {GENDERS.map((g) => (
                  <option key={g} value={g}>{t(`gender_${g}`)}</option>
                ))}
              </select>
            </div>
            {field('contactNumber', 'contactNumber')}
            <button
              disabled={isSubmitting || create.isPending}
              className="w-full rounded bg-brand-700 px-3 py-2 text-white disabled:opacity-50"
            >
              {t('submit')}
            </button>
            {create.isError && <p className="text-sm text-red-600">{(create.error as Error).message}</p>}
          </form>
        </section>
      )}

      <section className={canWrite ? '' : 'lg:col-span-2'}>
        <h2 className="mb-4 text-xl font-semibold">{t('patients')}</h2>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('searchPatientsPlaceholder')}
          aria-label={t('searchPatientsPlaceholder')}
          className="mb-4 w-full rounded border px-3 py-2"
        />
        {list.isError && <p className="text-sm text-red-600">{(list.error as Error).message}</p>}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2">{t('name')}</th>
              <th>{t('patientIdNumber')}</th>
              <th>{t('age')}</th>
              <th>{t('gender')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(list.data?.patients ?? []).map((p) => (
              <tr key={p.id} className="border-b">
                <td className="py-2">{p.name}</td>
                <td dir="ltr">{p.patientId}</td>
                <td>{p.age ?? '—'}</td>
                <td>{t(`gender_${p.gender}`)}</td>
                <td className="text-end">
                  <Link to={`/patients/${p.id}`} className="text-brand-700 underline">{t('openRecord')}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.isLoading && (list.data?.patients ?? []).length === 0 && (
          <p className="mt-4 text-sm text-slate-500">{t('noRecords')}</p>
        )}
      </section>
    </div>
  );
}

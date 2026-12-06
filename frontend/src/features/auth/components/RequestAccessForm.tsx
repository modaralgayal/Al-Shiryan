import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { accessRequestSchema, type AccessRequest } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';

type Status = 'idle' | 'sent' | 'error' | 'limited';

const inputClass = 'w-full rounded border px-3 py-2';

const EMPTY: AccessRequest = {
  name: '',
  company: '',
  email: '',
  phone: '',
  role: undefined as unknown as AccessRequest['role'],
  professionalId: '',
  message: '',
};

/**
 * "Request access" on the login page. Doctors and pharmacists ask for an invite link; the team
 * verifies the professional ID and sends the link by email. Posts to /api/contact/access.
 */
export function RequestAccessForm() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>('idle');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AccessRequest>({ resolver: zodResolver(accessRequestSchema), defaultValues: EMPTY });

  const onSubmit = async (values: AccessRequest) => {
    setStatus('idle');
    try {
      await api.post('/api/contact/access', values);
      reset(EMPTY);
      setStatus('sent');
    } catch (e) {
      setStatus((e as Error).message === 'rate_limited' ? 'limited' : 'error');
    }
  };

  // Schema messages are translation keys (e.g. 'invalid_email'), so they are translated here.
  const errorText = (key?: string) => (key ? t(key) : undefined);

  return (
    <section aria-labelledby="request-access-title">
      <h2 id="request-access-title" className="text-xl font-semibold text-slate-900">
        {t('requestAccessTitle')}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('requestAccessIntro')}</p>

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="access-name" className="mb-1 block text-sm font-medium">
            {t('contactName')}
          </label>
          <input id="access-name" className={inputClass} autoComplete="name" {...register('name')} />
          {errors.name && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {errorText(errors.name.message)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="access-company" className="mb-1 block text-sm font-medium">
            {t('contactCompany')}
          </label>
          <input id="access-company" className={inputClass} autoComplete="organization" {...register('company')} />
          {errors.company && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {errorText(errors.company.message)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="access-email" className="mb-1 block text-sm font-medium">
            {t('contactEmail')}
          </label>
          <input id="access-email" type="email" dir="ltr" className={inputClass} autoComplete="email" {...register('email')} />
          {errors.email && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {errorText(errors.email.message)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="access-phone" className="mb-1 block text-sm font-medium">
            {t('contactPhone')}
          </label>
          <input id="access-phone" type="tel" dir="ltr" className={inputClass} autoComplete="tel" {...register('phone')} />
          {errors.phone && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {errorText(errors.phone.message)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="access-role" className="mb-1 block text-sm font-medium">
            {t('contactRole')}
          </label>
          <select id="access-role" className={inputClass} {...register('role')}>
            <option value="">—</option>
            <option value="doctor">{t('roleDoctor')}</option>
            <option value="pharmacist">{t('rolePharmacist')}</option>
          </select>
          {errors.role && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {errorText(errors.role.message)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="access-pid" className="mb-1 block text-sm font-medium">
            {t('contactProfessionalId')}
          </label>
          <input id="access-pid" dir="ltr" className={inputClass} {...register('professionalId')} />
          {errors.professionalId && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {errorText(errors.professionalId.message)}
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="access-message" className="mb-1 block text-sm font-medium">
            {t('contactMessage')}
          </label>
          <textarea id="access-message" rows={3} className={inputClass} {...register('message')} />
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded bg-brand-600 px-5 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {isSubmitting ? t('contactSending') : t('requestAccessSend')}
          </button>
          {status === 'sent' && (
            <p role="status" className="text-sm text-green-700">
              {t('contactAccessSent')}
            </p>
          )}
          {status === 'limited' && (
            <p role="alert" className="text-sm text-red-600">
              {t('contactRateLimited')}
            </p>
          )}
          {status === 'error' && (
            <p role="alert" className="text-sm text-red-600">
              {t('contactFailed')}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}

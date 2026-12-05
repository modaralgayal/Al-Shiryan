import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { contactMessageSchema, CONTACT_EMAIL, type ContactMessage } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';

type Status = 'idle' | 'sent' | 'error' | 'limited';

const inputClass = 'w-full rounded border px-3 py-2';

/**
 * Contact and access-request form. Validated with the shared schema; posts to /api/contact.
 * - Default: "Contact us", with a topic choice that can also request an invite link.
 * - `lockedTopic="access"`: "Request access" only (role and professional ID are required).
 */
export function ContactForm({
  id = 'contact',
  title,
  intro,
  lockedTopic,
  sectionClassName = 'rounded-3xl bg-slate-100 px-6 py-12 sm:px-10',
}: {
  id?: string;
  title?: string;
  intro?: string;
  lockedTopic?: 'access';
  sectionClassName?: string;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>('idle');
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ContactMessage>({
    resolver: zodResolver(contactMessageSchema),
    defaultValues: {
      name: '',
      company: '',
      email: '',
      phone: '',
      message: '',
      topic: lockedTopic ?? 'general',
      role: undefined,
      professionalId: '',
    },
  });

  const topic = lockedTopic ?? watch('topic');
  const isAccess = topic === 'access';
  const pid = (suffix: string) => `${id}-${suffix}`;

  const onSubmit = async (values: ContactMessage) => {
    setStatus('idle');
    try {
      await api.post('/api/contact', { ...values, topic: lockedTopic ?? values.topic });
      reset({ ...values, name: '', company: '', email: '', phone: '', message: '', professionalId: '', role: undefined, topic: lockedTopic ?? 'general' });
      setStatus('sent');
    } catch (e) {
      setStatus((e as Error).message === 'rate_limited' ? 'limited' : 'error');
    }
  };

  // Schema messages are translation keys (e.g. 'invalid_email'), so they are translated here.
  const errorText = (key?: string) => (key ? t(key) : undefined);

  return (
    <section aria-labelledby={pid('title')} className={sectionClassName}>
      <div className="grid gap-10 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <h2 id={pid('title')} className="text-2xl font-bold text-slate-900">
            {title ?? t('contactTitle')}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {intro ?? t('contactIntro')}{' '}
            {!intro && (
              <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr" className="text-brand-700 underline">
                {CONTACT_EMAIL}
              </a>
            )}
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2 lg:col-span-3">
          {!lockedTopic && (
            <div className="sm:col-span-2">
              <label htmlFor={pid('topic')} className="mb-1 block text-sm font-medium">
                {t('contactTopic')}
              </label>
              <select id={pid('topic')} className={inputClass} {...register('topic')}>
                <option value="general">{t('topicGeneral')}</option>
                <option value="access">{t('topicAccess')}</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor={pid('name')} className="mb-1 block text-sm font-medium">
              {t('contactName')}
            </label>
            <input id={pid('name')} className={inputClass} autoComplete="name" {...register('name')} />
            {errors.name && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errorText(errors.name.message)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor={pid('company')} className="mb-1 block text-sm font-medium">
              {t('contactCompany')}
            </label>
            <input id={pid('company')} className={inputClass} autoComplete="organization" {...register('company')} />
          </div>

          <div>
            <label htmlFor={pid('email')} className="mb-1 block text-sm font-medium">
              {t('contactEmail')}
            </label>
            <input id={pid('email')} type="email" dir="ltr" className={inputClass} autoComplete="email" {...register('email')} />
            {errors.email && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errorText(errors.email.message)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor={pid('phone')} className="mb-1 block text-sm font-medium">
              {t('contactPhone')}
            </label>
            <input id={pid('phone')} type="tel" dir="ltr" className={inputClass} autoComplete="tel" {...register('phone')} />
            {errors.phone && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errorText(errors.phone.message)}
              </p>
            )}
          </div>

          {isAccess && (
            <>
              <div>
                <label htmlFor={pid('role')} className="mb-1 block text-sm font-medium">
                  {t('contactRole')}
                </label>
                <select id={pid('role')} className={inputClass} {...register('role')}>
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
                <label htmlFor={pid('pid')} className="mb-1 block text-sm font-medium">
                  {t('contactProfessionalId')}
                </label>
                <input id={pid('pid')} dir="ltr" className={inputClass} {...register('professionalId')} />
                {errors.professionalId && (
                  <p role="alert" className="mt-1 text-sm text-red-600">
                    {errorText(errors.professionalId.message)}
                  </p>
                )}
              </div>
            </>
          )}

          <div className="sm:col-span-2">
            <label htmlFor={pid('message')} className="mb-1 block text-sm font-medium">
              {t('contactMessage')}
            </label>
            <textarea id={pid('message')} rows={5} className={inputClass} {...register('message')} />
            {errors.message && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errorText(errors.message.message)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded bg-brand-600 px-5 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSubmitting ? t('contactSending') : isAccess ? t('requestAccessSend') : t('contactSend')}
            </button>
            {status === 'sent' && (
              <p role="status" className="text-sm text-green-700">
                {isAccess ? t('contactAccessSent') : t('contactSent')}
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
      </div>
    </section>
  );
}

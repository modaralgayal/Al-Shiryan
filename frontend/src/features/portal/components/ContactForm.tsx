import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { contactMessageSchema, CONTACT_EMAIL, type ContactMessage } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';

type Status = 'idle' | 'sent' | 'error' | 'limited';

const inputClass = 'w-full rounded border px-3 py-2';

const EMPTY: ContactMessage = { name: '', company: '', email: '', phone: '', message: '' };

/**
 * "Contact us" in the site footer. Validated with the shared schema; posts to /api/contact.
 * `embedded` drops the section's own background so it sits inside the footer.
 */
export function ContactForm({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>('idle');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactMessage>({ resolver: zodResolver(contactMessageSchema), defaultValues: EMPTY });

  const onSubmit = async (values: ContactMessage) => {
    setStatus('idle');
    try {
      await api.post('/api/contact', values);
      reset(EMPTY);
      setStatus('sent');
    } catch (e) {
      setStatus((e as Error).message === 'rate_limited' ? 'limited' : 'error');
    }
  };

  // Schema messages are translation keys (e.g. 'invalid_email'), so they are translated here.
  const errorText = (key?: string) => (key ? t(key) : undefined);

  return (
    <section
      aria-labelledby="contact-title"
      className={embedded ? undefined : 'rounded-3xl bg-slate-100 px-6 py-12 sm:px-10'}
    >
      <div className="grid gap-10 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <h2 id="contact-title" className="text-2xl font-bold text-slate-900">
            {t('contactTitle')}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {t('contactIntro')}{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr" className="text-brand-700 underline">
              {CONTACT_EMAIL}
            </a>
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2 lg:col-span-3">
          <div>
            <label htmlFor="contact-name" className="mb-1 block text-sm font-medium">
              {t('contactName')}
            </label>
            <input id="contact-name" className={inputClass} autoComplete="name" {...register('name')} />
            {errors.name && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errorText(errors.name.message)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="contact-company" className="mb-1 block text-sm font-medium">
              {t('contactCompany')}
            </label>
            <input id="contact-company" className={inputClass} autoComplete="organization" {...register('company')} />
          </div>

          <div>
            <label htmlFor="contact-email" className="mb-1 block text-sm font-medium">
              {t('contactEmail')}
            </label>
            <input id="contact-email" type="email" dir="ltr" className={inputClass} autoComplete="email" {...register('email')} />
            {errors.email && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errorText(errors.email.message)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="contact-phone" className="mb-1 block text-sm font-medium">
              {t('contactPhone')}
            </label>
            <input id="contact-phone" type="tel" dir="ltr" className={inputClass} autoComplete="tel" {...register('phone')} />
            {errors.phone && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errorText(errors.phone.message)}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="contact-message" className="mb-1 block text-sm font-medium">
              {t('contactMessage')}
            </label>
            <textarea id="contact-message" rows={5} className={inputClass} {...register('message')} />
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
              {isSubmitting ? t('contactSending') : t('contactSend')}
            </button>
            {status === 'sent' && (
              <p role="status" className="text-sm text-green-700">
                {t('contactSent')}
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

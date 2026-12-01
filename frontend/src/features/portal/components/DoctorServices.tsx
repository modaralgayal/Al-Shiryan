import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';
import type { BrandImage } from '../../../shared/lib/media';
import { PARTNERS } from '../../../shared/lib/partners';
import { Reveal } from './Reveal';

interface Service {
  title: string;
  body: string;
  /** Descriptive photo shown on the card (not on the destination page). */
  image: BrandImage;
  /** Internal route, or an external URL that opens in a new tab. */
  to: string;
  external?: boolean;
}

const MEDBASE_URL = PARTNERS.find((p) => p.name === 'Medbase')?.href ?? 'https://www.medbase.fi';

const BUTTON = 'inline-flex items-center rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:opacity-90';

/** The doctor's five services, shown on the homepage directly under the hero. */
export function DoctorServices() {
  const { t } = useTranslation();

  const services: Service[] = [
    {
      title: t('dashEPrescriptionTitle'),
      body: t('dashEPrescriptionBody'),
      image: 'eprescription',
      to: '/prescriptions/new',
    },
    { title: t('dashEhrTitle'), body: t('dashEhrBody'), image: 'ehr', to: '/patients' },
    { title: t('dashHealthIdTitle'), body: t('dashHealthIdBody'), image: 'health-id', to: '/patient-prescriptions' },
    { title: t('dashEbmgTitle'), body: t('dashEbmgBody'), image: 'ebmg', to: '/guidelines' },
    {
      title: t('dashMedbaseTitle'),
      body: t('dashMedbaseBody'),
      image: 'medbase',
      to: MEDBASE_URL,
      external: true,
    },
  ];

  return (
    <section aria-labelledby="doctor-services-title" className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('brand')}</p>
        <h2 id="doctor-services-title" className="mt-2 text-2xl font-bold text-slate-900">
          {t('doctorPortalTitle')}
        </h2>
      </div>

      <div className="space-y-5">
        {services.map((s, i) => (
          <Reveal key={s.title} delay={i * 80}>
            <section
              aria-labelledby={`doctor-service-${i}`}
              className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 sm:flex-row"
            >
              <div className="flex flex-1 gap-5 p-6 sm:p-7">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 font-bold text-white"
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 id={`doctor-service-${i}`} className="text-lg font-bold text-slate-900">
                    {s.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-slate-600">{s.body}</p>
                  <div className="mt-4">
                    {s.external ? (
                      <a href={s.to} target="_blank" rel="noopener noreferrer" className={BUTTON}>
                        {t('dashOpen')}
                        <span className="sr-only"> ({s.title})</span>
                      </a>
                    ) : (
                      <Link to={s.to} className={BUTTON}>
                        {t('dashOpen')}
                        <span className="sr-only"> ({s.title})</span>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              {/* Small, inset photo: sized by the column, never full-bleed. */}
              <div className="flex items-center justify-center bg-slate-50 p-4 sm:w-80 sm:shrink-0 sm:p-5">
                <div className="w-full max-w-[16rem] overflow-hidden rounded-xl sm:max-w-none">
                  <BrandPhoto name={s.image} alt="" sizes="(min-width: 640px) 320px, 256px" fit="natural" />
                </div>
              </div>
            </section>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

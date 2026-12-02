import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';

const INTRO = [
  'The Pharmacist Portal is a dedicated digital gateway designed exclusively for pharmacists. It enables pharmacists to securely access patients’ electronic prescriptions using their unique Health ID or personal identification number.',
  'Through the portal, pharmacists can review patients’ prescription history, access previous prescriptions, and identify prescriptions that have not yet been fully dispensed.',
  'The portal also provides access to additional professional services, including reliable, internationally recognized, evidence-based medical and pharmaceutical information. These resources empower pharmacists to make informed clinical decisions and provide patients with accurate, safe, and scientifically supported pharmaceutical advice.',
];

const TAGLINE = ['Empowering pharmacists.', 'Enhancing medication safety.', 'Improving patient care.'];

/** Pharmacist's introduction to the portal, shown under the hero on the home page. */
export function PharmacistPortalIntro() {
  const { t } = useTranslation();
  return (
    <Reveal>
      <section
        aria-labelledby="pharmacist-portal-title"
        className="grid gap-10 rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200 sm:p-12 lg:grid-cols-5"
      >
        <div className="lg:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('brand')}</p>
          <h2 id="pharmacist-portal-title" className="mt-2 text-3xl font-bold text-slate-900">
            {t('fulfill')}
          </h2>
          <Link
            to="/fulfill"
            className="mt-6 inline-flex items-center rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            {t('dashOpen')}
            <span className="sr-only"> ({t('fulfill')})</span>
          </Link>
        </div>

        <div className="space-y-5 leading-relaxed text-slate-600 lg:col-span-3">
          {INTRO.map((p) => (
            <p key={p.slice(0, 24)} className={p === INTRO[0] ? 'text-lg text-slate-800' : undefined}>
              {p}
            </p>
          ))}

          <ul className="flex flex-wrap gap-3 pt-4" aria-label={TAGLINE.join(' ')}>
            {TAGLINE.map((line) => (
              <li key={line} className="rounded-full bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700">
                {line}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </Reveal>
  );
}

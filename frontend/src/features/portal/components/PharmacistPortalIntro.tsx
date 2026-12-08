import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { useCopy } from '../../../shared/lib/bilingual';

const COPY = {
  en: {
    intro: [
      'The Pharmacist Portal is a dedicated digital gateway designed exclusively for pharmacists. It enables pharmacists to securely access patients’ electronic prescriptions using their unique Health ID or personal identification number.',
      'Through the portal, pharmacists can review patients’ prescription history, access previous prescriptions, and identify prescriptions that have not yet been fully delivered.',
      'The portal also provides access to additional professional services, including reliable, internationally recognized, evidence-based medical and pharmaceutical information. These resources empower pharmacists to make informed clinical decisions and provide patients with accurate, safe, and scientifically supported pharmaceutical advice.',
    ],
    tagline: ['Empowering pharmacists.', 'Enhancing medication safety.', 'Improving patient care.'],
  },
  ar: {
    intro: [
      'بوابة الصيدلي هي منصة رقمية مخصصة للصيادلة حصراً. تتيح للصيدلي الوصول بأمان إلى الوصفات الطبية الإلكترونية للمرضى باستخدام رقم الهوية الصحية الخاص به أو رقم هويته الشخصية.',
      'من خلال البوابة، يمكن للصيادلة مراجعة سجل وصفات المريض، والاطلاع على الوصفات السابقة، وتحديد الوصفات التي لم يُصرف جميعها بعد.',
      'كما توفر البوابة الوصول إلى خدمات مهنية إضافية، تشمل معلومات طبية ودوائية موثوقة ومعترفاً بها دولياً ومبنية على الأدلة. تمكّن هذه المصادر الصيادلة من اتخاذ قرارات سريرية مستنيرة، وتقديم استشارات دوائية دقيقة وآمنة ومدعومة علمياً للمرضى.',
    ],
    tagline: ['تمكين الصيادلة.', 'تعزيز سلامة الأدوية.', 'تحسين رعاية المرضى.'],
  },
};

/** Pharmacist's introduction to the portal, shown under the hero on the home page. */
export function PharmacistPortalIntro() {
  const { t } = useTranslation();
  const copy = useCopy(COPY);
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
          {copy.intro.map((p, i) => (
            <p key={i} className={i === 0 ? 'text-lg text-slate-800' : undefined}>
              {p}
            </p>
          ))}

          <ul className="flex flex-wrap gap-3 pt-4" aria-label={copy.tagline.join(' ')}>
            {copy.tagline.map((line) => (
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

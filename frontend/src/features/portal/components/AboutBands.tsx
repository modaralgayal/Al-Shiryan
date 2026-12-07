import { SlantedFeature, ACCENT_TEXT, CTA_BUTTON } from './SlantedFeature';
import { useCopy } from '../../../shared/lib/bilingual';

const NEW_ERA = {
  en: {
    eyebrow: 'Aortaiq',
    before: 'A New Era of ',
    accent: 'Healthcare in Iraq',
    body: 'Connecting patients, doctors, and pharmacists through innovative digital healthcare solutions. Access your prescriptions and medical history more easily, wherever you are.',
    bold: 'One connected healthcare system. A healthier Iraq.',
    cta: 'Contact us',
  },
  ar: {
    eyebrow: 'AORTAIQ',
    before: 'عصر جديد من ',
    accent: 'الرعاية الصحية في العراق',
    body: 'نربط المرضى والأطباء والصيادلة من خلال حلول رعاية صحية رقمية مبتكرة. احصل على وصفاتك الطبية وسجلك الصحي بسهولة أكبر، أينما كنت.',
    bold: 'منظومة رعاية صحية واحدة متصلة. عراق أكثر صحة.',
    cta: 'تواصل معنا',
  },
};

/** Mid-page band: connects patients, doctors and pharmacists. */
export function NewEraBand() {
  const c = useCopy(NEW_ERA);
  return (
    <SlantedFeature
      image="theatre-team"
      eyebrow={c.eyebrow}
      headingId="new-era-title"
      title={
        <>
          {c.before}
          <span className={ACCENT_TEXT}>{c.accent}</span>
        </>
      }
    >
      <p>{c.body}</p>
      <p className="font-semibold text-white">{c.bold}</p>
      <div className="pt-2">
        <a href="#contact-details" className={CTA_BUTTON}>
          {c.cta}
          <span aria-hidden="true">›</span>
        </a>
      </div>
    </SlantedFeature>
  );
}

const WHO = {
  en: {
    eyebrow: 'Aortaiq',
    before: 'Who ',
    accent: 'We Are',
    body: 'We are an Iraqi company combining advanced Finnish technology with global expertise to transform healthcare in Iraq. We are committed to delivering innovative digital solutions that enhance healthcare quality and meet international standards.',
    tagline: 'Iraqi vision. Global innovation. A healthier future.',
  },
  ar: {
    eyebrow: 'AORTAIQ',
    before: 'من ',
    accent: 'نحن',
    body: 'نحن شركة عراقية تجمع بين التقنية الفنلندية المتقدمة والخبرة العالمية لتطوير الرعاية الصحية في العراق. نلتزم بتقديم حلول رقمية مبتكرة ترفع جودة الرعاية الصحية وتلبي المعايير الدولية.',
    tagline: 'رؤية عراقية. ابتكار عالمي. مستقبل أكثر صحة.',
  },
};

/** Closing band at the bottom of the home page. */
export function WhoWeAreBand() {
  const c = useCopy(WHO);
  return (
    <SlantedFeature
      image="hero-surgery"
      eyebrow={c.eyebrow}
      headingId="who-we-are-title"
      reverse
      title={
        <>
          {c.before}
          <span className={ACCENT_TEXT}>{c.accent}</span>
        </>
      }
    >
      <p>{c.body}</p>
      <p className="font-semibold text-white">{c.tagline}</p>
    </SlantedFeature>
  );
}

const CONTACT = {
  en: {
    eyebrow: 'Contact',
    address: 'Address',
    email: 'Email',
    phone: 'Phone',
    addressValue: 'Medwrox\nAl-Kindy Street\nAl-Harthiya, Baghdad\nIraq',
  },
  ar: {
    eyebrow: 'التواصل',
    address: 'العنوان',
    email: 'البريد الإلكتروني',
    phone: 'الهاتف',
    addressValue: 'Medwrox\nشارع الكندي\nالحارثية، بغداد\nالعراق',
  },
};

/** Company contact details, shown just above the closing band. */
/** Plain-text contact lines for the site footer. No card, no heading: the footer supplies the heading. */
export function FooterContactLines() {
  const c = useCopy(CONTACT);
  return (
    <dl className="mt-3 space-y-3 text-sm">
      <div>
        <dt className="sr-only">{c.address}</dt>
        <dd className="whitespace-pre-line text-slate-700">{c.addressValue}</dd>
      </div>
      <div>
        <dt className="sr-only">{c.email}</dt>
        <dd>
          <a href="mailto:aortaiq@aortaiq.com" dir="ltr" className="text-brand-700 underline">
            aortaiq@aortaiq.com
          </a>
        </dd>
      </div>
      <div>
        <dt className="sr-only">{c.phone}</dt>
        <dd>
          <a href="tel:+9647869976989" dir="ltr" className="text-brand-700 underline">
            +9647869976989
          </a>
        </dd>
      </div>
    </dl>
  );
}

/**
 * Address, email and phone as a card. `compact` is the footer variant: smaller, and no page anchor id,
 * so it can sit beside the full version on the home page without a duplicate id.
 */
export function ContactDetails({ compact = false }: { compact?: boolean }) {
  const c = useCopy(CONTACT);
  const items = [
    { label: c.address, value: c.addressValue, href: undefined },
    { label: c.email, value: 'aortaiq@aortaiq.com', href: 'mailto:aortaiq@aortaiq.com' },
    { label: c.phone, value: '+9647869976989', href: 'tel:+9647869976989' },
  ];
  return (
    <section
      id={compact ? undefined : 'contact-details'}
      aria-labelledby={compact ? undefined : 'contact-details-title'}
      className={
        compact
          ? 'grid gap-6 rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-200 sm:p-6 lg:grid-cols-3'
          : 'grid gap-10 rounded-3xl bg-slate-50 p-8 ring-1 ring-slate-200 sm:p-12 lg:grid-cols-3'
      }
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{c.eyebrow}</p>
        <h2 id={compact ? undefined : 'contact-details-title'} className={compact ? 'mt-1 text-xl font-bold text-slate-900' : 'mt-2 text-3xl font-bold text-slate-900'}>
          AORTAIQ
        </h2>
      </div>
      <dl className={compact ? 'grid gap-4 sm:grid-cols-3 lg:col-span-2' : 'grid gap-6 sm:grid-cols-3 lg:col-span-2'}>
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
            <dd className="mt-2 break-words text-base text-slate-900">
              {item.href ? (
                <a href={item.href} dir="ltr" className="font-semibold text-brand-700 underline-offset-4 hover:underline">
                  {item.value}
                </a>
              ) : (
                item.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

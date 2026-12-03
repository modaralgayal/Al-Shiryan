import { SlantedFeature, ACCENT_TEXT, CTA_BUTTON } from './SlantedFeature';

/** Mid-page band: connects patients, doctors and pharmacists. */
export function NewEraBand() {
  return (
    <SlantedFeature
      image="theatre-team"
      eyebrow="Aortaiq"
      headingId="new-era-title"
      title={
        <>
          A New Era of <span className={ACCENT_TEXT}>Healthcare in Iraq</span>
        </>
      }
    >
      <p>
        Connecting patients, doctors, and pharmacists through innovative digital healthcare solutions. Access your
        prescriptions and medical history more easily, wherever you are.
      </p>
      <p className="font-semibold text-white">One connected healthcare system. A healthier Iraq.</p>
      <div className="pt-2">
        <a href="#contact-details" className={CTA_BUTTON}>
          Contact us
          <span aria-hidden="true">›</span>
        </a>
      </div>
    </SlantedFeature>
  );
}

/** Closing band at the bottom of the home page. */
export function WhoWeAreBand() {
  return (
    <SlantedFeature
      image="hero-surgery"
      eyebrow="Aortaiq"
      headingId="who-we-are-title"
      reverse
      title={
        <>
          Who <span className={ACCENT_TEXT}>We Are</span>
        </>
      }
    >
      <p>
        We are an Iraqi company combining advanced Finnish technology with global expertise to transform healthcare in
        Iraq. We are committed to delivering innovative digital solutions that enhance healthcare quality and meet
        international standards.
      </p>
      <p className="font-semibold text-white">Iraqi vision. Global innovation. A healthier future.</p>
    </SlantedFeature>
  );
}

const CONTACT_ITEMS = [
  { label: 'Address', value: 'Iraq-Baghdad-Al-Harthiya-Al-Kindy street-Medwrox', href: undefined },
  { label: 'Email', value: 'aortaiq@aortaiq.com', href: 'mailto:aortaiq@aortaiq.com' },
  { label: 'Phone', value: '+9647869976989', href: 'tel:+9647869976989' },
];

/** Company contact details, shown just above the closing band. */
export function ContactDetails() {
  return (
    <section
      id="contact-details"
      aria-labelledby="contact-details-title"
      className="grid gap-10 rounded-3xl bg-slate-50 p-8 ring-1 ring-slate-200 sm:p-12 lg:grid-cols-3"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">Contact</p>
        <h2 id="contact-details-title" className="mt-2 text-3xl font-bold text-slate-900">
          Aortaiq
        </h2>
      </div>
      <dl className="grid gap-6 sm:grid-cols-3 lg:col-span-2">
        {CONTACT_ITEMS.map((item) => (
          <div key={item.label}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
            <dd className="mt-2 break-words text-base text-slate-900">
              {item.href ? (
                <a href={item.href} className="font-semibold text-brand-700 underline-offset-4 hover:underline">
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

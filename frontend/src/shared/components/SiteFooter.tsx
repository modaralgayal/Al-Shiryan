import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CONTACT_EMAIL } from '@aorta-iq/shared';
import { PARTNERS } from '../lib/partners';
import { ContactForm } from '../../features/portal/components/ContactForm';
import { ContactDetails } from '../../features/portal/components/AboutBands';

/**
 * Site-wide footer. Order: contact details and the contact form first, then the identity,
 * partners and privacy row, then the copyright line. Light background so partner logos stay visible.
 */
export function SiteFooter() {
  const { t } = useTranslation();
  return (
    <footer className="border-t bg-white">
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6">
        <ContactDetails compact />
        <ContactForm embedded />
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 border-t px-4 py-12 sm:px-6 md:grid-cols-3">
        <div>
          <Link to="/" className="inline-flex items-center gap-2 text-lg font-bold">
            <img src="/brand/aorta-logo.png" alt="" className="h-10 w-10 rounded-full bg-white object-contain" />
            {t('brand')}
          </Link>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-slate-900">{t('footerPartners')}</h2>
          <ul className="mt-3 flex flex-wrap items-center gap-6">
            {PARTNERS.map((p) => (
              <li key={p.name}>
                <a href={p.href} target="_blank" rel="noopener noreferrer" className="block">
                  <img src={p.logo} alt={p.name} loading="lazy" className="h-8 w-auto max-w-[10rem] object-contain" />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-slate-900">{t('footerContact')}</h2>
          <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr" className="mt-3 block text-sm text-brand-700 underline">
            {CONTACT_EMAIL}
          </a>
          <Link to="/privacy-statement" className="mt-3 block text-sm text-brand-700 underline">
            {t('footerPrivacy')}
          </Link>
        </div>
      </div>

      <p className="border-t px-4 py-4 text-center text-xs text-slate-500">{t('footerCopyright')}</p>
    </footer>
  );
}

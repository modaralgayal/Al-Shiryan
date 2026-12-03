/** External-link menus shown as dropdowns in the header (and as lists on their pages). */
export interface NavLink {
  label: string;
  href: string;
}

const site = (domain: string): NavLink => ({ label: domain, href: `https://${domain.toLowerCase()}` });

export const NAV_MENUS: Record<'journals' | 'authorities' | 'links', NavLink[]> = {
  journals: [
    'Nejm.org',
    'academic.oup.com',
    'Science.org',
    'Bmj.com',
    'Nature.com',
    'Tandfonline.com',
    'Sciencedirect.com',
  ].map(site),
  authorities: [
    'Moh.gov.iq',
    'Iqnsg.com',
    'Mohesr.gov.iq',
    'Ima.org.iq',
    'Daman.moh.gov.iq',
    'Iraqipharm.com',
    'Iraqiboard.edu.iq',
  ].map(site),
  links: [
    { label: 'ICD', href: 'https://icd.who.int/browse/2025-01/mms/en#1218729044' },
    { label: 'PubMed', href: 'https://pubmed.ncbi.nlm.nih.gov/' },
    { label: 'WHO', href: 'https://www.who.int/' },
    { label: 'FDA', href: 'https://www.fda.gov/' },
    { label: 'EMA', href: 'https://www.ema.europa.eu/en/homepage' },
  ],
};

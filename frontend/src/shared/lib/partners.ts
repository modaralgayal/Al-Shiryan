export interface Partner {
  name: string;
  href: string;
  logo: string;
}

/** Partner logos shown in the site footer. Add an entry here to show a new partner. */
export const PARTNERS: readonly Partner[] = [
  { name: 'Duodecim', href: 'https://www.duodecim.fi', logo: '/partners/duodecim.svg' },
  { name: 'Medbase', href: 'https://www.medbase.fi', logo: '/partners/medbase.svg' },
];

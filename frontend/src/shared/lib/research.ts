export interface ResearchPaper {
  id: string;
  /** Small line above the headline: study type, journal and year. */
  meta: string;
  /** Headline split so the key phrase can be set in bold, as in the design. */
  headline: { before: string; strong: string; after: string };
  /** Full title, used for screen readers. */
  title: string;
  /** Opens from "Find out more". Files live in frontend/public/research. */
  href: string;
  /** Picture for the right-hand panel, e.g. '/research/img/osteoarthritis-1200.webp'. null = neutral panel until one is added. */
  image: string | null;
}

/** Research papers shown on the home page, one below the other. */
export const RESEARCH_PAPERS: readonly ResearchPaper[] = [
  {
    id: 'osteoarthritis-rct',
    meta: 'Randomized controlled trial · Journal of Medical and Oral Biosciences · 2024',
    headline: {
      before: 'Autologous bone marrow aspirate concentrate injection for the treatment of ',
      strong: 'osteoarthritis',
      after: ': a randomized controlled trial',
    },
    title: 'Autologous bone marrow aspirate concentrate injection for the treatment of osteoarthritis',
    href: '/research/osteoarthritis-bone-marrow-rct.pdf',
    image: '/research/img/osteoarthritis-rct-1200.webp',
  },
  {
    id: 'regenerative-medicine-lecture',
    meta: 'Lecture · Dr. AbdulMajeed Hammadi · ABRM Pharmacy College',
    headline: {
      before: '',
      strong: 'Regenerative medicine is the future of medicine',
      after: '',
    },
    title: 'Regenerative medicine is the future of medicine',
    href: '/research/regenerative-medicine-lecture.pptx',
    image: '/research/img/regenerative-medicine-lecture-1200.webp',
  },
  {
    id: 'palmoplantar-keratoderma',
    meta: 'Case report · Journal of Medical and Oral Biosciences · 2024',
    headline: {
      before: 'Partial healing of congenital palmoplantar keratoderma with ',
      strong: 'autologous bone marrow cells',
      after: '',
    },
    title: 'Partial healing of congenital palmoplantar keratoderma with autologous bone marrow cells',
    href: '/research/palmoplantar-keratoderma-case-report.pdf',
    image: '/research/img/palmoplantar-keratoderma-1200.webp',
  },
  {
    id: 'premature-ovarian-insufficiency',
    meta: 'Research article · Journal of Medical and Oral Biosciences · 2025',
    headline: {
      before: 'Treatment of premature ovarian insufficiency using ',
      strong: 'autologous bone',
      after: '',
    },
    title: 'Treatment of premature ovarian insufficiency using autologous bone',
    href: '/research/premature-ovarian-insufficiency.pdf',
    image: '/research/img/premature-ovarian-insufficiency-1200.webp',
  },
];

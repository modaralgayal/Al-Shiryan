import type { BrandImage } from './media';

export interface PressRelease {
  id: string;
  /** Dateline printed above the headline, e.g. "Baghdad, Iraq – July 2026". */
  dateline: string;
  title: string;
  /** Existing brand photo for the card. Each article uses a different one. */
  image: BrandImage;
  /** Paragraphs in order. The first one shows on the card; the rest expand on "Read more". */
  body: string[];
}

/** Press releases shown on the home page, newest first. */
export const PRESS_RELEASES: readonly PressRelease[] = [
  {
    id: 'ehr-launch',
    dateline: 'Baghdad, Iraq – November 2026',
    title: 'Aorta Introduces Its Advanced Electronic Health Record (EHR) System',
    image: 'hero-surgery',
    body: [
      'Aorta is proud to announce the introduction of its advanced Electronic Health Record (EHR) system, marking a significant milestone in its vision to transform the healthcare landscape in Iraq.',
      'The EHR system is designed to provide healthcare professionals with centralized access to comprehensive patient medical records, including medical history, laboratory results, diagnoses, clinical visits, and electronic prescriptions through a unified digital platform.',
      'By embracing advanced digital technologies and international healthcare standards, Aorta aims to enhance patient safety, improve clinical efficiency, and strengthen connectivity across the healthcare sector.',
      '“Our vision extends beyond the digitalization of medical records. We aspire to build a connected healthcare ecosystem where accurate medical information is accessible to authorized healthcare professionals whenever and wherever it is needed,” said a spokesperson for Aorta.',
      'Aorta remains committed to driving healthcare innovation and contributing to the development of a smarter, safer, and more integrated digital healthcare infrastructure in Iraq.',
      'With an Iraqi Vision and Global Standards, We Shape the Future of Healthcare.',
    ],
  },
  {
    id: 'e-prescription-launch',
    dateline: 'Baghdad, Iraq – July 2026',
    title: 'Aorta Launches a New Electronic Prescription Feature on Its Website',
    image: 'theatre-team',
    body: [
      'Aorta is proud to announce the launch of a new electronic prescription feature on its website, representing a significant step forward in the company’s digital transformation efforts.',
      'The newly introduced electronic prescription system allows users to access services and processes quickly, securely, and efficiently through a modern online platform. This feature is designed to simplify procedures, improve accessibility, and provide a seamless user experience.',
      'By adopting advanced technological solutions, Aorta continues to enhance its digital services and meet the growing needs of its customers and partners. The electronic registration feature reflects the company’s commitment to innovation, efficiency, and customer satisfaction.',
      '“The launch of our electronic registration system is part of our ongoing mission to provide smart and convenient digital solutions,” said a spokesperson for Aorta. “We are dedicated to making our services more accessible and user-friendly through the latest technology.”',
      'Aorta remains committed to continuous development and innovation, ensuring that clients benefit from modern, reliable, and efficient digital services.',
    ],
  },
  {
    id: 'duodecim',
    dateline: 'Baghdad, Iraq – June 2026',
    title: 'Aorta Officially Joins Duodecim and Celebrates International Recognition',
    image: 'pharmacy-vials',
    body: [
      'Aorta is proud to announce its official presence on the Duodecim platform, marking a significant milestone in the company’s commitment to advancing digital healthcare and expanding its international partnerships.',
      'This achievement reflects Aorta’s dedication to meeting global standards in healthcare technology and strengthening its position within the international digital health community.',
      'As part of this collaboration, Duodecim has also published an official press release highlighting Aorta’s inclusion on its platform and recognizing the company’s vision, innovation, and contribution to the advancement of healthcare technology.',
      'This recognition represents an important step in Aorta’s journey toward building trusted international relationships and delivering high-quality technological solutions for the healthcare sector.',
      '“We are honored to become part of the Duodecim ecosystem,” said a spokesperson for Aorta. “This milestone reinforces our commitment to innovation and motivates us to continue developing digital healthcare solutions that create value for healthcare providers and patients alike.”',
      'Aorta remains focused on expanding its international collaborations and introducing advanced technologies that contribute to the digital transformation of healthcare services.',
    ],
  },
  {
    id: 'medbase-collaboration',
    dateline: 'Baghdad, Iraq – May 2026',
    title: 'Aorta Announces Strategic Collaboration with Medbase to Advance Pharmaceutical Technology',
    image: 'research-lab',
    body: [
      'Aorta is pleased to announce a strategic collaboration with Medbase, marking an important step toward advancing pharmaceutical technology and accelerating digital transformation within the healthcare sector.',
      'This collaboration brings together Aorta’s expertise in healthcare technology with Medbase’s capabilities in pharmaceutical information management. Together, the two companies aim to develop innovative digital solutions that improve the management, accessibility, and exchange of pharmaceutical data while supporting healthcare providers with accurate and reliable information.',
      'The partnership is expected to enhance the efficiency of pharmaceutical workflows, strengthen data integration, and contribute to safer, smarter, and more transparent medication management.',
      '“We believe that collaboration is the key to innovation,” said a spokesperson for Aorta. “By working with Medbase, we are taking another step toward building a more connected digital healthcare ecosystem that benefits healthcare professionals, institutions, and patients.”',
      'This collaboration reflects Aorta’s ongoing commitment to adopting cutting-edge technologies and establishing international partnerships that drive innovation in pharmaceutical and healthcare services.',
    ],
  },
];

/** Look up one press release by its URL id. */
export const getPressRelease = (id: string | undefined): PressRelease | undefined =>
  PRESS_RELEASES.find((p) => p.id === id);

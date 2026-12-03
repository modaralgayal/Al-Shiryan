import { SlantedFeature, ACCENT_TEXT, CTA_BUTTON } from './SlantedFeature';
import { useCopy } from '../../../shared/lib/bilingual';

const BROCHURE = '/media/medbase-brochure.pdf';

/** Medbase partner section: short intro, with the brochure to open in a new tab or download. */
const COPY = {
  en: {
    eyebrow: 'Partner',
    title: 'brochure',
    intro:
      'Medbase is an evidence-based source of the latest accurate and clinically relevant drug information. It supports healthcare professionals in making the best possible drug therapy decisions for better patient outcomes.',
    open: 'Open brochure',
    download: 'Download PDF',
  },
  ar: {
    eyebrow: 'شريك',
    title: 'الكتيّب',
    intro:
      'Medbase مصدر موثوق ومبني على الأدلة لأحدث المعلومات الدوائية الدقيقة والملائمة سريرياً. يساعد الكوادر الصحية على اتخاذ أفضل القرارات العلاجية الدوائية الممكنة لتحقيق نتائج أفضل للمرضى.',
    open: 'فتح الكتيّب',
    download: 'تحميل PDF',
  },
};

export function MedbaseBrochure() {
  const c = useCopy(COPY);
  return (
    <SlantedFeature
      image="medbase"
      eyebrow={c.eyebrow}
      headingId="medbase-title"
      title={
        <>
          Medbase <span className={ACCENT_TEXT}>{c.title}</span>
        </>
      }
    >
      <p>{c.intro}</p>
      <div className="flex flex-wrap gap-3 pt-2">
        <a href={BROCHURE} target="_blank" rel="noopener noreferrer" className={CTA_BUTTON}>
          {c.open}
          <span aria-hidden="true">›</span>
        </a>
        <a
          href={BROCHURE}
          download
          className="inline-flex w-fit items-center gap-3 border border-white px-5 py-3 text-xs font-bold uppercase italic tracking-wide text-white transition hover:bg-white/10"
        >
          {c.download}
          <span aria-hidden="true">›</span>
        </a>
      </div>
    </SlantedFeature>
  );
}

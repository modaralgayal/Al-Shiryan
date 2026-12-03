import { SlantedFeature, ACCENT_TEXT, CTA_BUTTON } from './SlantedFeature';

const BROCHURE = '/media/medbase-brochure.pdf';

/** Medbase partner section: short intro, with the brochure to open in a new tab or download. */
export function MedbaseBrochure() {
  return (
    <SlantedFeature
      image="medbase"
      eyebrow="Partner"
      headingId="medbase-title"
      title={
        <>
          Medbase <span className={ACCENT_TEXT}>brochure</span>
        </>
      }
    >
      <p>
        Medbase is an evidence-based source of the latest accurate and clinically relevant drug information. It supports
        healthcare professionals in making the best possible drug therapy decisions for better patient outcomes.
      </p>
      <div className="flex flex-wrap gap-3 pt-2">
        <a href={BROCHURE} target="_blank" rel="noopener noreferrer" className={CTA_BUTTON}>
          Open brochure
          <span aria-hidden="true">›</span>
        </a>
        <a
          href={BROCHURE}
          download
          className="inline-flex w-fit items-center gap-3 border border-white px-5 py-3 text-xs font-bold uppercase italic tracking-wide text-white transition hover:bg-white/10"
        >
          Download PDF
          <span aria-hidden="true">›</span>
        </a>
      </div>
    </SlantedFeature>
  );
}

import { useTranslation } from 'react-i18next';
import { MedbaseBrochure } from './MedbaseBrochure';

const MISSION = [
  'To shape the future of healthcare in Iraq by bridging the gap between medical expertise and advanced digital technology.',
  'We are committed to empowering healthcare professionals with innovative digital solutions, reliable evidence-based medical knowledge, and internationally recognized standards.',
  'Our mission is to build a connected, intelligent, and secure healthcare ecosystem that enhances clinical decision-making, promotes medication safety, and improves the quality of patient care across Iraq.',
];
const MISSION_TAGLINE = 'Rooted in Iraq. Inspired by global excellence. Driven by innovation.';

const DUODECIM_VIDEOS = ['/media/duodecim-1.mp4', '/media/duodecim-2.mp4'];

/** "Learn about" block under the hero: mission, Duodecim videos, then the Medbase brochure. */
export function LearnAbout() {
  const { t } = useTranslation();
  return (
    <div className="space-y-12">
      <section aria-labelledby="learn-about-title" className="space-y-10">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('learnMore')}</p>
          <h2 id="learn-about-title" className="mt-2 text-2xl font-bold text-slate-900">
            {t('learnAbout')}
          </h2>
        </div>

        <div className="grid gap-10 rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200 sm:p-12 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <h3 className="text-3xl font-bold leading-tight text-slate-900">Our Mission</h3>
          </div>
          <div className="space-y-5 text-base leading-relaxed text-slate-700 lg:col-span-3 sm:text-lg">
            {MISSION.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <p className="pt-2 font-semibold text-brand-700">{MISSION_TAGLINE}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="duodecim-title" className="space-y-6">
        <h3 id="duodecim-title" className="text-2xl font-bold text-slate-900">
          Duodecim
        </h3>
        <div className="grid gap-6 lg:grid-cols-2">
          {DUODECIM_VIDEOS.map((src, i) => (
            <video
              key={src}
              src={src}
              controls
              playsInline
              preload="metadata"
              aria-label={`Duodecim video ${i + 1}`}
              className="aspect-video w-full rounded-2xl bg-black shadow-sm"
            />
          ))}
        </div>
      </section>

      <MedbaseBrochure />
    </div>
  );
}

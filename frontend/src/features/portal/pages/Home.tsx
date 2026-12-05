import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../shared/lib/useAuth';
import { HomeHero } from '../components/HomeHero';
import { DoctorServices } from '../components/DoctorServices';
import { PharmacistPortalIntro } from '../components/PharmacistPortalIntro';
import { LearnAbout } from '../components/LearnAbout';
import { ContactForm } from '../components/ContactForm';
import { NewEraBand, WhoWeAreBand, ContactDetails } from '../components/AboutBands';
import { Reveal } from '../components/Reveal';
import { PressReleaseCard } from '../components/PressReleaseCard';
import { ResearchPaperRow } from '../components/ResearchPaperRow';
import { PRESS_RELEASES } from '../../../shared/lib/pressReleases';
import { RESEARCH_PAPERS } from '../../../shared/lib/research';

export default function Home() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div className="space-y-16">
      <HomeHero />

      {user?.role === 'pharmacist' && <PharmacistPortalIntro />}

      {user?.role === 'doctor' && <DoctorServices />}

      {/* Doctors get the DoctorServices section instead of the "Learn about" block. */}
      {user?.role !== 'doctor' && (
        <>
          <Reveal>
            <LearnAbout />
          </Reveal>
          <Reveal>
            <NewEraBand />
          </Reveal>
        </>
      )}

      <Reveal>
        <section>
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('latestContent')}</p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">{t('cardPressReleases')}</h2>
            </div>
            <Link to="/press-releases" className="shrink-0 text-sm font-semibold text-brand-700 underline">
              {t('viewAllPressReleases')}
            </Link>
          </div>
          {/* Masonry columns: each card keeps its own height, so no gaps beside shorter cards. */}
          <div className="columns-1 gap-6 sm:columns-2">
            {PRESS_RELEASES.map((article, i) => (
              <div key={article.id} className="mb-6 break-inside-avoid">
                <Reveal delay={i * 100}>
                  <PressReleaseCard article={article} />
                </Reveal>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="research-title">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('research')}</p>
            <h2 id="research-title" className="mt-1 text-2xl font-bold text-slate-900">
              {t('researchHeading')}
            </h2>
          </div>
          {/* One paper per row, stacked vertically. */}
          <div className="space-y-6">
            {RESEARCH_PAPERS.map((paper, i) => (
              <Reveal key={paper.id} delay={i * 100}>
                <ResearchPaperRow paper={paper} />
              </Reveal>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <ContactForm
          id="request-access"
          lockedTopic="access"
          title={t('requestAccessTitle')}
          intro={t('requestAccessIntro')}
        />
      </Reveal>

      <Reveal>
        <ContactForm />
      </Reveal>

      <Reveal>
        <ContactDetails />
      </Reveal>

      <Reveal>
        <WhoWeAreBand />
      </Reveal>
    </div>
  );
}

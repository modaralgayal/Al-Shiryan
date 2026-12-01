import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PlaceholderCard } from '../../../shared/components/PlaceholderCard';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';
import { useAuth } from '../../../shared/lib/useAuth';
import { HomeHero } from '../components/HomeHero';
import { DoctorServices } from '../components/DoctorServices';
import { LearnAbout } from '../components/LearnAbout';
import { ContactForm } from '../components/ContactForm';
import { Reveal } from '../components/Reveal';
import { PressReleaseCard } from '../components/PressReleaseCard';
import { PRESS_RELEASES } from '../../../shared/lib/pressReleases';

export default function Home() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div className="space-y-16">
      <HomeHero />

      {user?.role === 'doctor' && <DoctorServices />}

      {/* Doctors get the DoctorServices section instead of the "Learn about" block. */}
      {user?.role !== 'doctor' && (
        <Reveal>
          <LearnAbout />
        </Reveal>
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
          <div className="grid gap-6 sm:grid-cols-2">
            {PRESS_RELEASES.map((article, i) => (
              <Reveal key={article.id} delay={(i % 2) * 120}>
                <PressReleaseCard article={article} />
              </Reveal>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="rounded-3xl bg-brand-700 px-6 py-12 text-white sm:px-10">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-100">{t('research')}</p>
              <h2 className="mt-2 text-2xl font-bold">{t('phResearchBody')}</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Reveal delay={0}>
                  <PlaceholderCard title={t('phResearchTitleA')} body={t('phResearchBodyA')} />
                </Reveal>
                <Reveal delay={150}>
                  <PlaceholderCard title={t('phResearchTitleB')} body={t('phResearchBodyB')} />
                </Reveal>
              </div>
            </div>
            <Reveal delay={200}>
              <div className="overflow-hidden rounded-2xl shadow-xl">
                <div className="aspect-[4/3]">
                  <BrandPhoto name="research-lab" alt="" sizes="(min-width: 1024px) 45vw, 100vw" />
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <ContactForm />
      </Reveal>
    </div>
  );
}

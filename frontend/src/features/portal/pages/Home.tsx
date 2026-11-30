import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PlaceholderCard } from '../../../shared/components/PlaceholderCard';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';
import { useAuth } from '../../../shared/lib/useAuth';
import { HomeHero } from '../components/HomeHero';
import { LearnAbout } from '../components/LearnAbout';
import { ContactForm } from '../components/ContactForm';
import { Reveal } from '../components/Reveal';

export default function Home() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const showDoctorHeader = pathname === '/dashboard' && user?.role === 'doctor';

  return (
    <div className="space-y-16">
      <HomeHero />

      {showDoctorHeader && (
        <Reveal>
          <section className="rounded-2xl border border-brand-200 bg-brand-50 p-6">
            <h2 className="text-xl font-bold text-brand-800">{t('doctorPortalTitle')}</h2>
            <p className="mt-2 max-w-3xl text-slate-700">{t('doctorPortalDesc')}</p>
          </section>
        </Reveal>
      )}

      <Reveal>
        <LearnAbout />
      </Reveal>

      <Reveal>
        <section>
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('latestContent')}</p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">{t('cardPressReleases')}</h2>
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <Reveal delay={0}>
              <PlaceholderCard image="theatre-team" title={t('cardPressReleases')} body={t('phPressBody')} />
            </Reveal>
            <Reveal delay={120}>
              <PlaceholderCard image="research-lab" title={t('cardGeneralArticles')} body={t('phArticlesBody')} />
            </Reveal>
            <Reveal delay={240}>
              <PlaceholderCard image="hero-surgery" title={t('cardMedicalAdviceVideos')} body={t('phVideosBody')} />
            </Reveal>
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

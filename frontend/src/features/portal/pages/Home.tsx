import { useTranslation } from 'react-i18next';
import { PlaceholderCard } from '../../../shared/components/PlaceholderCard';
import { BrandPhoto } from '../../../shared/components/BrandPhoto';

export default function Home() {
  const { t } = useTranslation();
  return (
    <div className="space-y-16">
      {/* Hero: copy on the left, an overlapping photo collage on the right. */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-50 via-white to-brand-50/40">
        <div className="pointer-events-none absolute -end-24 -top-24 h-80 w-80 rounded-full bg-brand-100/60 blur-3xl" aria-hidden="true" />
        <div className="relative grid items-center gap-10 px-6 py-12 sm:px-10 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:px-14">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-brand-700">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden="true" />
              {t('heroEyebrow')}
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">{t('heroTitle')}</h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg">{t('heroSubtitle')}</p>
          </div>

          <div className="relative mx-auto h-[26rem] w-full max-w-md sm:h-[30rem]">
            <div className="absolute inset-y-0 start-0 w-[62%] overflow-hidden rounded-3xl shadow-xl ring-1 ring-black/5">
              <BrandPhoto name="hero-surgery" alt="" sizes="(min-width: 1024px) 30vw, 60vw" />
            </div>
            <div className="absolute end-0 top-6 w-[46%] -rotate-3 overflow-hidden rounded-2xl border-4 border-white shadow-lg">
              <div className="aspect-[4/5]">
                <BrandPhoto name="pharmacy-vials" alt="" sizes="(min-width: 1024px) 18vw, 30vw" className="object-cover" />
              </div>
            </div>
            <div className="absolute bottom-4 end-4 w-[44%] rotate-2 overflow-hidden rounded-2xl border-4 border-white shadow-lg">
              <div className="aspect-square">
                <BrandPhoto name="research-lab" alt="" sizes="(min-width: 1024px) 18vw, 30vw" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('latestContent')}</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">{t('cardPressReleases')}</h2>
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <PlaceholderCard image="theatre-team" title={t('cardPressReleases')} body={t('phPressBody')} />
          <PlaceholderCard image="research-lab" title={t('cardGeneralArticles')} body={t('phArticlesBody')} />
          <PlaceholderCard image="hero-surgery" title={t('cardMedicalAdviceVideos')} body={t('phVideosBody')} />
        </div>
      </section>

      <section className="grid items-center gap-8 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{t('learnMore')}</p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">{t('phLearnTitleA')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{t('phLearnBody')}</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <PlaceholderCard title={t('phLearnTitleA')} body={t('phLearnBodyA')} />
            <PlaceholderCard title={t('phLearnTitleB')} body={t('phLearnBodyB')} />
          </div>
        </div>
        <div className="overflow-hidden rounded-3xl shadow-lg lg:col-span-3">
          <div className="aspect-[16/10] lg:aspect-[16/11]">
            <BrandPhoto name="pharmacy-vials" alt="" sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-brand-700 px-6 py-12 text-white sm:px-10">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-100">{t('research')}</p>
            <h2 className="mt-2 text-2xl font-bold">{t('phResearchBody')}</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <PlaceholderCard title={t('phResearchTitleA')} body={t('phResearchBodyA')} />
              <PlaceholderCard title={t('phResearchTitleB')} body={t('phResearchBodyB')} />
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl shadow-xl">
            <div className="aspect-[4/3]">
              <BrandPhoto name="research-lab" alt="" sizes="(min-width: 1024px) 45vw, 100vw" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

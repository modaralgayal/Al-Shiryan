import { PortalPage } from '../../../shared/components/PortalPage';
import { PRESS_RELEASES } from '../../../shared/lib/pressReleases';
import { PressReleaseCard } from '../components/PressReleaseCard';
import { Reveal } from '../components/Reveal';

/** All press releases, newest first. Each card opens its full article. */
export default function PressReleases() {
  return (
    <PortalPage titleKey="cardPressReleases">
      <div className="grid gap-6 sm:grid-cols-2">
        {PRESS_RELEASES.map((article, i) => (
          <Reveal key={article.id} delay={(i % 2) * 120}>
            <PressReleaseCard article={article} />
          </Reveal>
        ))}
      </div>
    </PortalPage>
  );
}

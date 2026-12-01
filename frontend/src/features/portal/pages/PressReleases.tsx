import { PortalPage } from '../../../shared/components/PortalPage';
import { PRESS_RELEASES } from '../../../shared/lib/pressReleases';
import { PressReleaseCard } from '../components/PressReleaseCard';
import { Reveal } from '../components/Reveal';

/** All press releases, newest first. Each card opens its full article. */
export default function PressReleases() {
  return (
    <PortalPage titleKey="cardPressReleases">
      <div className="columns-1 gap-6 sm:columns-2">
        {PRESS_RELEASES.map((article, i) => (
          <div key={article.id} className="mb-6 break-inside-avoid">
            <Reveal delay={i * 100}>
              <PressReleaseCard article={article} />
            </Reveal>
          </div>
        ))}
      </div>
    </PortalPage>
  );
}

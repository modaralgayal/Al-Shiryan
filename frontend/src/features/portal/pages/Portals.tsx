import { PortalPage } from '../../../shared/components/PortalPage';
import { PlaceholderCard } from '../../../shared/components/PlaceholderCard';
import { useTranslation } from 'react-i18next';
import { EbmgCard } from '../components/EbmgCard';
import { MedbaseCard } from '../components/MedbaseCard';

export default function Portals() {
  const { t } = useTranslation();
  return (
    <PortalPage titleKey="portals">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MedbaseCard />
        <EbmgCard />
        <PlaceholderCard title={t('phPortalsTitleC')} body={t('phPortalsBodyC')} />
      </div>
    </PortalPage>
  );
}

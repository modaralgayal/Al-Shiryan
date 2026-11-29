import { PortalPage } from '../../../shared/components/PortalPage';
import { PlaceholderCard } from '../../../shared/components/PlaceholderCard';
import { useTranslation } from 'react-i18next';

export default function Portals() {
  const { t } = useTranslation();
  return (
    <PortalPage titleKey="portals">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <PlaceholderCard title={t('phPortalsTitleA')} body={t('phPortalsBodyA')} />
        <PlaceholderCard title={t('phPortalsTitleB')} body={t('phPortalsBodyB')} />
        <PlaceholderCard title={t('phPortalsTitleC')} body={t('phPortalsBodyC')} />
      </div>
    </PortalPage>
  );
}

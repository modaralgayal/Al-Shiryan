import { PortalPage } from '../../../shared/components/PortalPage';
import { PlaceholderCard } from '../../../shared/components/PlaceholderCard';
import { useTranslation } from 'react-i18next';
import { EbmgCard } from '../components/EbmgCard';

export default function Portals() {
  const { t } = useTranslation();
  return (
    <PortalPage titleKey="portals">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Partner portals. Live content comes from the Medbase and Duodecim APIs once provided. */}
        <PlaceholderCard title={t('dashMedbaseTitle')} body={t('portalMedbaseBody')} />
        <EbmgCard />
        <PlaceholderCard title={t('phPortalsTitleA')} body={t('phPortalsBodyA')} />
        <PlaceholderCard title={t('phPortalsTitleB')} body={t('phPortalsBodyB')} />
        <PlaceholderCard title={t('phPortalsTitleC')} body={t('phPortalsBodyC')} />
      </div>
    </PortalPage>
  );
}

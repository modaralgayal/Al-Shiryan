import { PortalPage } from '../../../shared/components/PortalPage';
import { PlaceholderCard } from '../../../shared/components/PlaceholderCard';
import { useTranslation } from 'react-i18next';

export default function Portals() {
  const { t } = useTranslation();
  return (
    <PortalPage titleKey="portals">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Partner portals. Live content comes from the Medbase and Duodecim APIs once provided. */}
        <PlaceholderCard image="medbase" fit="contain" title={t('dashMedbaseTitle')} body={t('portalMedbaseBody')} />
        <PlaceholderCard title={t('portalDuodecimTitle')} body={t('portalDuodecimBody')} />
        <PlaceholderCard title={t('phPortalsTitleA')} body={t('phPortalsBodyA')} />
        <PlaceholderCard title={t('phPortalsTitleB')} body={t('phPortalsBodyB')} />
        <PlaceholderCard title={t('phPortalsTitleC')} body={t('phPortalsBodyC')} />
      </div>
    </PortalPage>
  );
}

import { PortalPage } from '../../../shared/components/PortalPage';
import { EmptyState } from '../../../shared/components/PlaceholderCard';
import { useTranslation } from 'react-i18next';

export default function Events() {
  const { t } = useTranslation();
  return (
    <PortalPage titleKey="events">
      <EmptyState title={t('phEventsTitle')} body={t('phEventsBody')} />
    </PortalPage>
  );
}

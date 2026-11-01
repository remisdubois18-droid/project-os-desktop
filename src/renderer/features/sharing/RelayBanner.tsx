/**
 * Bandeau de la fiche d'un projet (F3) : « Chez Marie jusqu'au … » ou « Prêté par Paul jusqu'au … ». Posé par `modulePanels` (emplacement
 * « project ») : `ProjectPage.tsx` n'est pas touché. **Aucune phrase ne promet un verrou** : le prêt est souple. Sans relais ouvert pour ce
 * projet — une personne seule qui ne partage rien — rien n'est affiché.
 */
import { Button } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { relayBannerHint, relayBannerText } from './relay-messages';
import { useRelays } from './use-relays';

export function RelayBanner({ projectId }: { projectId: string }) {
  const relays = useRelays();
  const nav = useNavigation();
  const text = relayBannerText(relays.data ?? [], projectId);
  if (text === null) return null;
  const hint = relayBannerHint(relays.data ?? [], projectId);
  return (
    <div className="banner banner-warning sharing-banner" role="note" aria-label="Partage de ce projet">
      <span>{text}</span>{' '}
      {hint && <span data-relay-confirm-hint>{hint}</span>}{' '}
      <Button size="sm" onClick={() => nav.navigate({ kind: 'section', key: 'sharing' })}>
        Voir les prêts en cours
      </Button>
    </div>
  );
}

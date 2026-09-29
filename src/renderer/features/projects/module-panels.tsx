/**
 * Hôte des panneaux de module (pré-câblage P3-7 ; `ui.panel` des extensions, chantier N ; revue de l'ADR-N8) : écran d'un
 * projet et accueil de l'espace. Le contexte transmis est minimal (emplacement, projet, navigation) ; chaque panneau est
 * isolé par une barrière d'erreur et **remonté à chaque changement de compte** (défense supplémentaire : rien de ce qu'un
 * panneau a lu sous un compte ne reste affiché pour un autre). Rien n'est affiché tant que le compte actif n'est pas connu.
 */
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { modulePanels } from '../registry';
import type { ModulePanelContext, ModulePanelPlacement } from '../types';
import { ModulePanelList } from './module-panel-list';

/** Clé du compte actif : identifiant du compte en mode équipe, `local` en mode individuel, `null` tant qu'il est inconnu. */
function useAccountKey(): string | null {
  const access = useQuery(
    () => call('access.status'),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (!access.data) return null;
  return access.data.team ? `account:${access.data.currentAccount?.id ?? 'none'}` : 'local';
}

export function ModulePanels({ placement, projectId, openItem }: { placement: ModulePanelPlacement; projectId: string | null; openItem: ModulePanelContext['openItem'] }) {
  const panels = modulePanels(placement);
  const accountKey = useAccountKey();
  return <ModulePanelList accountKey={accountKey} ctx={{ placement, projectId, openItem }} panels={panels} />;
}

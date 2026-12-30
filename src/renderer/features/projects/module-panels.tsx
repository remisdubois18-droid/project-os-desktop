/**
 * Hôte des panneaux de module (pré-câblage P3-7 ; `ui.panel` des extensions, chantier N ; revue de l'ADR-N8) : écran d'un
 * projet et accueil de l'espace. Le contexte transmis est minimal (emplacement, projet, navigation) ; chaque panneau est
 * isolé par une barrière d'erreur.
 */
import { modulePanels } from '../registry';
import type { ModulePanelContext, ModulePanelPlacement } from '../types';
import { ModulePanelList } from './module-panel-list';

/** `without` : panneau que la personne a masqué. */
export function ModulePanels({ placement, projectId, openItem, without }: { placement: ModulePanelPlacement; projectId: string | null; openItem: ModulePanelContext['openItem']; without?: string | undefined }) {
  return <ModulePanelList ctx={{ placement, projectId, openItem }} panels={modulePanels(placement).filter((p) => p.key !== without)} />;
}

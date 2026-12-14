/**
 * Module d'interface « resources » — chantier BAO-5 (ressources : taux, affectations multiples, coût prévu ; UC-18).
 * Onglet « Ressources » d'un projet, groupe « pilotage », ordre 32 (après « Budget » 30 et « Charge » 31), affiché seulement si le
 * bloc `modules.finance` de la méthode configure la charge (même test que l'onglet « Charge »). La fiche ressource s'ouvre en fenêtre
 * depuis l'onglet. **Aucune rubrique au menu** : une rubrique demanderait les modèles de menu (`src/core/ui/templates.ts`, coordination).
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const ResourcesTab = lazyScreen(() => import('./ResourcesTab'), 'ResourcesTab');
import { RESOURCES_TAB_LABEL } from './resources-messages';
import { lazyScreen } from '../../components/lazy-screen';

const hasWorkloadBlock = (modules: Record<string, unknown> | undefined): boolean => {
  const block = modules?.finance;
  return typeof block === 'object' && block !== null && (block as { workload?: unknown }).workload !== undefined;
};

export const resourcesFeature: FeatureModule = {
  id: 'resources',
  projectTabs: [
    {
      key: 'resources',
      label: RESOURCES_TAB_LABEL,
      order: 32,
      group: 'pilotage',
      isAvailable: (ctx) => hasWorkloadBlock(ctx.method.definition.modules),
      render: (ctx) => <ResourcesTab ctx={ctx} />,
    },
  ],
};

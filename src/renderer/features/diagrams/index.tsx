/**
 * Module d'interface « schémas » (chantier SCHEMAS, UC-16 et UC-21) : onglet de projet « Schémas », disponible si la méthode du
 * projet a un type d'usage « document » (même règle que l'onglet Documents : un schéma est un document du projet) ou si le
 * projet a déjà des documents. Page « Modèles de schémas » du Studio (D-687), ouverte depuis « Modèles ».
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { lazyScreen } from '../../components/lazy-screen';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const DiagramsTab = lazyScreen(() => import('./DiagramsTab'), 'DiagramsTab');

const DiagramTemplatesPage = lazyScreen(() => import('./DiagramTemplatesPage'), 'DiagramTemplatesPage');

/** Clé de l'onglet (`ProjectContext.showTab`). */
export const DIAGRAMS_TAB_KEY = 'diagrams';

export const diagramsFeature: FeatureModule = {
  id: 'diagrams',
  // D-687 : dans le Studio, à côté des modèles de documents.
  sections: [{ key: 'diagram-templates', label: 'Modèles de schémas', order: 20.5, render: () => <DiagramTemplatesPage /> }],
  projectTabs: [
    {
      key: DIAGRAMS_TAB_KEY,
      label: 'Schémas',
      order: 21,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'document').length > 0 || ctx.moduleData.documents === true,
      render: (ctx) => <DiagramsTab ctx={ctx} />,
    },
  ],
};

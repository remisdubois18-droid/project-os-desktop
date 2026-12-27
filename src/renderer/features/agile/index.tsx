/**
 * Module d'interface « agile » — responsable : chantier BAO-19 (UC-16, UC-11, UC-07 en partie).
 * Emplacement « Suivi agile » du brouillon de méthode (Studio, onglet « Types d'objets ») : la méthode déclare son bloc
 * `modules.agile`. Onglet « Suivi des sprints » (groupe pilotage ; « Sprints » est souvent déjà le nom d'une vue de la méthode) affiché seulement si ce bloc est valide ; pas d'encart de tableau de bord.
 * Aucun nom de type n'est connu ici : tout vient du bloc de la méthode.
 */
import { resolveAgileConfig } from '../../../core/agile/config';
import type { FeatureModule } from '../types';
import { AgileStudioInsert } from './AgileStudioInsert';
import { lazyScreen } from '../../components/lazy-screen';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const SprintsTab = lazyScreen(() => import('./SprintsTab'), 'SprintsTab');

export const agileFeature: FeatureModule = {
  id: 'agile',
  projectTabs: [
    {
      key: 'agile',
      label: 'Suivi des sprints',
      order: 36,
      group: 'pilotage',
      isAvailable: (ctx) => resolveAgileConfig(ctx.method.definition).config !== null,
      render: (ctx) => <SprintsTab ctx={ctx} />,
      createTypes: (ctx) => {
        const { config } = resolveAgileConfig(ctx.method.definition);
        return config ? [config.sprintType] : [];
      },
    },
  ],
  studioInserts: [{ key: 'agile', target: 'types', order: 40, render: (ctx) => <AgileStudioInsert {...ctx} /> }],
};

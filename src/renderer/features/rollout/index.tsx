/**
 * Module d'interface « rollout » (D-779, D-780 ; UC-11, UC-15, UC-16) : rubrique « Déploiement » d'un projet, encart du tableau de bord et réglage
 * au Studio. Facultatif : rien ne s'affiche sans le bloc `modules.rollout` de la méthode, et tout vient de ce bloc.
 */
import { resolveRolloutConfig } from '../../../core/rollout/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
const RolloutTab = lazyScreen(() => import('./RolloutTab'), 'RolloutTab');
const RolloutCard = lazyScreen(() => import('./RolloutCard'), 'RolloutCard');
const RolloutStudioInsert = lazyScreen(() => import('./RolloutStudioInsert'), 'RolloutStudioInsert');

export const rolloutFeature: FeatureModule = {
  id: 'rollout',
  projectTabs: [
    {
      key: 'rollout',
      label: 'Déploiement',
      order: 35,
      group: 'pilotage',
      isAvailable: (ctx) => resolveRolloutConfig(ctx.method.definition).config !== null,
      createTypes: (ctx) => resolveRolloutConfig(ctx.method.definition).config?.grids.map((g) => g.typeKey) ?? [],
      render: (ctx) => <RolloutTab ctx={ctx} />,
    },
  ],
  cockpitCards: [{ key: 'rollout', order: 26, isAvailable: (ctx) => ctx.method.definition.modules?.rollout !== undefined, render: (ctx) => <RolloutCard ctx={ctx} /> }],
  studioInserts: [{ key: 'rollout', target: 'types', order: 42, render: (ctx) => <RolloutStudioInsert {...ctx} /> }],
};

/**
 * Module d'interface « complements » — responsable : chantier BAO-26 (petits compléments de la boîte à outils ; UC-18, UC-16,
 * UC-09, UC-15). Emplacements du Studio (`studioInserts`, contrat `../types.ts`), onglet « Types d'éléments » :
 * « Estimation à trois points » (étape 1) et « Type Jalon » (étape 2). Les aides pures sont dans `src/core/studio-extras/**`.
 * Onglet « Lissage » (étape 4) : propositions de lissage de la charge, disponible quand la méthode a un bloc de charge (même règle que l'onglet
 * « Charge », `features/finance/index.tsx`) ; l'aide pure est `src/core/leveling/**`.
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const LevelingTab = lazyScreen(() => import('./LevelingTab'), 'LevelingTab');
import { MilestoneTypeInsert } from './MilestoneTypeInsert';
import { ThreePointInsert } from './ThreePointInsert';
import './complements.css';
import { lazyScreen } from '../../components/lazy-screen';

/** Même règle que l'onglet « Charge » (`features/finance/index.tsx`, lue sans la modifier) : la méthode a un bloc `modules.finance.workload`. */
const hasWorkloadBlock = (modules: Record<string, unknown> | undefined): boolean => {
  const block = modules?.finance;
  return typeof block === 'object' && block !== null && (block as { workload?: unknown }).workload !== undefined;
};

export const complementsFeature: FeatureModule = {
  id: 'complements',
  projectTabs: [
    {
      key: 'leveling',
      label: 'Lissage',
      order: 32,
      group: 'pilotage',
      isAvailable: (ctx) => hasWorkloadBlock(ctx.method.definition.modules),
      render: (ctx) => <LevelingTab ctx={ctx} />,
    },
  ],
  studioInserts: [
    { key: 'complements-three-point', target: 'types', order: 40, render: (ctx) => <ThreePointInsert {...ctx} /> },
    { key: 'complements-milestone-type', target: 'types', order: 41, render: (ctx) => <MilestoneTypeInsert {...ctx} /> },
  ],
};

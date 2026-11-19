/**
 * Module d'interface « complements » — responsable : chantier BAO-26 (petits compléments de la boîte à outils ; UC-18, UC-16,
 * UC-09, UC-15). Emplacements du Studio (`studioInserts`, contrat `../types.ts`), onglet « Types d'éléments » :
 * « Estimation à trois points » (étape 1) et « Type Jalon » (étape 2). Les aides pures sont dans `src/core/studio-extras/**`.
 */
import type { FeatureModule } from '../types';
import { MilestoneTypeInsert } from './MilestoneTypeInsert';
import { ThreePointInsert } from './ThreePointInsert';
import './complements.css';

export const complementsFeature: FeatureModule = {
  id: 'complements',
  projectTabs: [],
  studioInserts: [
    { key: 'complements-three-point', target: 'types', order: 40, render: (ctx) => <ThreePointInsert {...ctx} /> },
    { key: 'complements-milestone-type', target: 'types', order: 41, render: (ctx) => <MilestoneTypeInsert {...ctx} /> },
  ],
};

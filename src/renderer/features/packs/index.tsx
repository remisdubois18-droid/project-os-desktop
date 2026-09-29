/**
 * Module d'interface « packs » — responsable : Chantier G — Studio (mission 2, UC-13, écart EC-39 ; ADR G-2).
 * Section d'espace « Packs d'éléments » (bibliothèque) et emplacements « Insérer depuis un pack d'éléments » du Studio
 * (`studioInserts`, contrat `../types.ts`) dans les onglets « Types d'objets » et « Workflows » du brouillon.
 */
import type { FeatureModule } from '../types';
import { LibraryPage } from './LibraryPage';
import { FormInsert, WorkflowInsert } from './StudioInsert';
import './packs.css';

export const packsFeature: FeatureModule = {
  id: 'packs',
  sections: [{ key: 'packs', label: 'Packs d’éléments', order: 11, render: () => <LibraryPage /> }],
  projectTabs: [],
  studioInserts: [
    { key: 'packs-forms', target: 'types', order: 10, render: (ctx) => <FormInsert {...ctx} /> },
    { key: 'packs-workflows', target: 'workflows', order: 10, render: (ctx) => <WorkflowInsert {...ctx} /> },
  ],
};

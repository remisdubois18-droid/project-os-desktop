/**
 * Module d'interface « studio » — responsable : Chantier B — Studio de méthodes (UC-07 à UC-13).
 * Section « Méthodes » du menu latéral : catalogue, éditeur de brouillons, simulation, publication, packs.
 * Audit US-020 (FUN-10) : l'ancien module « packs » y est fusionné. La bibliothèque des packs d'éléments s'ouvre depuis la page
 * « Méthodes », et les emplacements « Insérer depuis un pack d'éléments » restent dans les onglets du brouillon.
 */
import type { FeatureModule } from '../types';
import { FormInsert, WorkflowInsert } from './ElementPackInserts';
import { lazyScreen } from '../../components/lazy-screen';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const StudioPage = lazyScreen(() => import('./StudioPage'), 'StudioPage');

export const studioFeature: FeatureModule = {
  id: 'studio',
  sections: [{ key: 'studio', label: 'Méthodes', order: 10, render: () => <StudioPage /> }],
  projectTabs: [],
  studioInserts: [
    { key: 'packs-forms', target: 'types', order: 10, render: (ctx) => <FormInsert {...ctx} /> },
    { key: 'packs-workflows', target: 'workflows', order: 10, render: (ctx) => <WorkflowInsert {...ctx} /> },
  ],
};

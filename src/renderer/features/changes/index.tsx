/**
 * Module d'interface « changes » — responsable : chantier BAO-15 — Changements (UC-19).
 * Onglet de projet « Impacts et fins réelles » (l'onglet « Changements » de la fiche ; le nom « Changements » est déjà
 * celui de la vue des demandes dans la méthode « par phases »), disponible si la méthode du projet a un type de trait `change` ; emplacement du
 * Studio « Impacts des demandes de changement » (bloc `modules.changes`).
 */
import { changeTypeKeys } from '../../../core/changes/impacts';
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const ChangesTab = lazyScreen(() => import('./ChangesTab'), 'ChangesTab');
import { ChangesStudioInsert } from './StudioInsert';
import './changes.css';
import { lazyScreen } from '../../components/lazy-screen';

export const changesFeature: FeatureModule = {
  id: 'changes',
  sections: [],
  projectTabs: [
    {
      key: 'changes',
      label: 'Impacts et fins réelles',
      order: 26,
      group: 'pilotage',
      isAvailable: (ctx) => changeTypeKeys(ctx.method.definition).length > 0,
      createTypes: (ctx) => changeTypeKeys(ctx.method.definition),
      render: (ctx) => <ChangesTab ctx={ctx} />,
    },
  ],
  studioInserts: [{ key: 'changes-impacts', target: 'types', order: 40, render: (ctx) => <ChangesStudioInsert {...ctx} /> }],
};

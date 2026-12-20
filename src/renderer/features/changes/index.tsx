/**
 * Module d'interface « changes » — responsable : chantier BAO-15 — Changements (UC-19).
 * Audit du 18/12/2026 (REG-07, REG-14) : une seule page « Demandes de changement » dans « Risques et décisions » (la vue liste
 * « Changements » de la méthode y devient un onglet, `registerHolderOf`), et la rubrique « Dates réelles de fin » rangée dans
 * « Planning ». Disponibles si la méthode du projet a un type de trait `change` ; emplacement du Studio « Impacts des demandes de
 * changement » (bloc `modules.changes`).
 */
import { changeTypeKeys } from '../../../core/changes/impacts';
import type { FeatureModule } from '../types';
// Écrans chargés à la demande (US-018, D-327) : déclarés à la place de leur import, pour garder l'ordre des feuilles de style.
const ChangesTab = lazyScreen(() => import('./ChangesTab'), 'ChangesTab');
const ActualEndsSection = lazyScreen(() => import('./ActualEndsSection'), 'ActualEndsSection');
import { ChangesStudioInsert } from './StudioInsert';
import './changes.css';
import { lazyScreen } from '../../components/lazy-screen';

/** Libellé de la page des demandes de changement (rubrique de « Risques et décisions »). */
export const CHANGES_TAB_LABEL = 'Demandes de changement';
/** Libellé de la rubrique des dates réelles de fin (espace « Planning »). */
export const ACTUAL_ENDS_TAB_LABEL = 'Dates réelles de fin';

export const changesFeature: FeatureModule = {
  id: 'changes',
  sections: [],
  projectTabs: [
    {
      key: 'changes',
      label: CHANGES_TAB_LABEL,
      order: 26,
      group: 'pilotage',
      isAvailable: (ctx) => changeTypeKeys(ctx.method.definition).length > 0,
      createTypes: (ctx) => changeTypeKeys(ctx.method.definition),
      render: (ctx) => <ChangesTab ctx={ctx} />,
    },
    {
      key: 'actual-ends',
      label: ACTUAL_ENDS_TAB_LABEL,
      order: 27,
      group: 'pilotage',
      isAvailable: (ctx) => changeTypeKeys(ctx.method.definition).length > 0,
      render: (ctx) => <ActualEndsSection ctx={ctx} />,
    },
  ],
  studioInserts: [{ key: 'changes-impacts', target: 'types', order: 40, render: (ctx) => <ChangesStudioInsert {...ctx} /> }],
};

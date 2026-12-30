/**
 * Module d'interface « procurement » — responsable : chantier BAO-10 — Marchés et contrats, achats détaillés (UC-18).
 * Onglet « Marchés et achats » (groupe pilotage, ordre 34) et encart du tableau de bord (ordre 34) si la méthode a un bloc
 * `modules.procurement` ; réglage guidé et « Partir de l'exemple recommandé » au Studio par un emplacement `studioInserts`
 * (onglet « Types d'objets »). Les échéances de fin entrent dans les rappels existants par le rôle « échéance » du type.
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const ProcurementCockpitCard = lazyScreen(() => import('./ProcurementCockpitCard'), 'ProcurementCockpitCard');
import { ItemPayments } from './ItemPayments';
import { ProcurementStudioInsert } from './ProcurementStudioInsert';
const ProcurementTab = lazyScreen(() => import('./ProcurementTab'), 'ProcurementTab');
import './procurement.css';
import { lazyScreen } from '../../components/lazy-screen';

const hasBlock = (modules: Record<string, unknown> | undefined): boolean => modules?.procurement !== undefined;

export const procurementFeature: FeatureModule = {
  id: 'procurement',
  sections: [],
  projectTabs: [
    {
      key: 'procurement',
      label: 'Marchés et achats',
      order: 34,
      group: 'pilotage',
      isAvailable: (ctx) => hasBlock(ctx.method.definition.modules),
      render: (ctx) => <ProcurementTab ctx={ctx} />,
    },
  ],
  cockpitCards: [{ key: 'procurement', order: 34, isAvailable: (ctx) => hasBlock(ctx.method.definition.modules), render: (ctx) => <ProcurementCockpitCard ctx={ctx} /> }],
  itemFieldMarks: [
    {
      key: 'procurement-payments',
      order: 35,
      placement: 'status',
      render: ({ projectId, item, sheet }) => (item.deletedAt || !sheet ? null : <ItemPayments key={item.id} projectId={projectId} item={item} def={sheet.method.definition} />),
    },
  ],
  studioInserts: [{ key: 'procurement-block', target: 'types', order: 40, render: (ctx) => <ProcurementStudioInsert {...ctx} /> }],
};

/** Module d'interface « deliverables » (D-574, UC-09) : onglet « Suivi des livrables » et réglage dans le Studio. */
import { typesWithTrait } from '../../../core/domain/method-model';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
import { DeliverablesStudioInsert } from './StudioInsert';
import './deliverables.css';

const DeliverablesTab = lazyScreen(() => import('./DeliverablesTab'), 'DeliverablesTab');

export const deliverablesFeature: FeatureModule = {
  id: 'deliverables',
  projectTabs: [
    {
      key: 'deliverables',
      label: 'Suivi des livrables',
      order: 27,
      group: 'pilotage',
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'deliverable').length > 0,
      createTypes: (ctx) => typesWithTrait(ctx.method.definition, 'deliverable').map((t) => t.key),
      render: (ctx) => <DeliverablesTab ctx={ctx} />,
    },
  ],
  studioInserts: [{ key: 'deliverables-acceptance', target: 'types', order: 45, render: (ctx) => <DeliverablesStudioInsert {...ctx} /> }],
};

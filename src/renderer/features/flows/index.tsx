/**
 * Module d'interface « flows » (D-603, UC-16, UC-37) : onglet de projet « Automatismes », rangé dans l'espace « Fiche projet ».
 * Les automatismes d'échéance sont lancés par le cadre (`DueFlows`), quel que soit l'écran ouvert.
 */
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
const MethodFlowsEditor = lazyScreen(() => import('./MethodFlowsEditor'), 'MethodFlowsEditor');
const FlowsTab = lazyScreen(() => import('./FlowsTab'), 'FlowsTab');

export const flowsFeature: FeatureModule = {
  id: 'flows',
  sections: [],
  projectTabs: [{ key: 'flows', label: 'Automatismes', order: 75, group: 'projet', isAvailable: () => true, render: (ctx) => <FlowsTab ctx={ctx} /> }],
  studioInserts: [{ key: 'method-flows', target: 'flows', order: 10, render: (ctx) => <MethodFlowsEditor {...ctx} /> }],
};

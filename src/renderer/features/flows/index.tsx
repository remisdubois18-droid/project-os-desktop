/**
 * Module d'interface « flows » (D-603, UC-16, UC-37) : onglet de projet « Automatismes », rangé dans l'espace « Fiche projet ».
 * Les automatismes d'échéance sont lancés par le cadre (`DueFlows`), quel que soit l'écran ouvert.
 */
import { parentsToFinish } from '../../../core/domain/flows';
import { hasTeamRight } from '../../../core/domain/project-writable';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
const MethodFlowsEditor = lazyScreen(() => import('./MethodFlowsEditor'), 'MethodFlowsEditor');
const ParentDoneOffer = lazyScreen(() => import('../projects/parent-done/ParentDoneOffer'), 'ParentDoneOffer');
const FlowsTab = lazyScreen(() => import('./FlowsTab'), 'FlowsTab');

export const flowsFeature: FeatureModule = {
  id: 'flows',
  sections: [],
  projectTabs: [{ key: 'flows', label: 'Automatismes', order: 75, group: 'projet', isAvailable: () => true, render: (ctx) => <FlowsTab ctx={ctx} /> }],
  // D-781 : proposé là où la personne voit que tout est fini, dans la fiche du parent.
  itemFieldMarks: [{ key: 'parent-done', order: 10, placement: 'status', render: ({ projectId, item, type, sheet }) => (sheet?.writable && parentsToFinish(sheet.method.definition, sheet.items, new Set([item.id])).length > 0 ? <ParentDoneOffer key={item.id} projectId={projectId} item={item} type={type} def={sheet.method.definition} canAutomate={hasTeamRight(sheet, 'pilotage')} /> : null) }],
  studioInserts: [{ key: 'method-flows', target: 'flows', order: 10, render: (ctx) => <MethodFlowsEditor {...ctx} /> }],
};

/** Module d'interface « followups » (D-793, D-794) : onglet, encart du tableau de bord et réglage du Studio ; présents si la méthode porte le bloc. */
import { FOLLOWUPS_MODULE_ID } from '../../../core/followups/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule, ProjectContext } from '../types';
import { FollowupsStudioInsert } from './StudioInsert';
import './followups.css';

const FollowupsTab = lazyScreen(() => import('./FollowupsTab'), 'FollowupsTab');
const FollowupsCard = lazyScreen(() => import('./FollowupsTab'), 'FollowupsCard');
const isAvailable = (ctx: ProjectContext) => ctx.method.definition.modules?.[FOLLOWUPS_MODULE_ID] !== undefined;

export const followupsFeature: FeatureModule = {
  id: 'followups',
  projectTabs: [{ key: 'followups', label: 'Suites du projet', order: 95, group: 'projet', isAvailable, render: (ctx) => <FollowupsTab ctx={ctx} /> }],
  cockpitCards: [{ key: 'followups', order: 46, isAvailable, render: (ctx) => <FollowupsCard ctx={ctx} /> }],
  studioInserts: [{ key: 'followups-block', target: 'types', order: 49, render: (ctx) => <FollowupsStudioInsert {...ctx} /> }],
};

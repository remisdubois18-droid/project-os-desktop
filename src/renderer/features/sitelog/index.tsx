/** Module d'interface « sitelog » (D-1340, D-1341) : onglet, encart du tableau de bord et réglage du Studio ; présents si la méthode porte le bloc. */
import { SITELOG_MODULE_ID } from '../../../core/sitelog/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule, ProjectContext } from '../types';
import { SitelogStudioInsert } from './StudioInsert';
import './sitelog.css';

const SitelogTab = lazyScreen(() => import('./SitelogTab'), 'SitelogTab');
const SitelogCard = lazyScreen(() => import('./SitelogTab'), 'SitelogCard');
const isAvailable = (ctx: ProjectContext) => ctx.method.definition.modules?.[SITELOG_MODULE_ID] !== undefined;

export const sitelogFeature: FeatureModule = {
  id: 'sitelog',
  projectTabs: [{ key: 'sitelog', label: 'Journal de chantier', order: 35.5, group: 'pilotage', isAvailable, render: (ctx) => <SitelogTab ctx={ctx} /> }],
  cockpitCards: [{ key: 'sitelog', order: 45.5, isAvailable, render: (ctx) => <SitelogCard ctx={ctx} /> }],
  studioInserts: [{ key: 'sitelog-block', target: 'types', order: 48.5, render: (ctx) => <SitelogStudioInsert {...ctx} /> }],
};

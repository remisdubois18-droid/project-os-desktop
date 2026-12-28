/** Module d'interface « visits » (D-791, D-792) : onglet, encart du tableau de bord et réglage du Studio ; présents si la méthode porte le bloc. */
import { VISITS_MODULE_ID } from '../../../core/visits/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule, ProjectContext } from '../types';
import { VisitsStudioInsert } from './StudioInsert';
import './visits.css';

const VisitsTab = lazyScreen(() => import('./VisitsTab'), 'VisitsTab');
const VisitsCard = lazyScreen(() => import('./VisitsTab'), 'VisitsCard');
const isAvailable = (ctx: ProjectContext) => ctx.method.definition.modules?.[VISITS_MODULE_ID] !== undefined;

export const visitsFeature: FeatureModule = {
  id: 'visits',
  projectTabs: [{ key: 'visits', label: 'Réserves et visites', order: 35, group: 'pilotage', isAvailable, render: (ctx) => <VisitsTab ctx={ctx} /> }],
  cockpitCards: [{ key: 'visits', order: 45, isAvailable, render: (ctx) => <VisitsCard ctx={ctx} /> }],
  studioInserts: [{ key: 'visits-block', target: 'types', order: 48, render: (ctx) => <VisitsStudioInsert {...ctx} /> }],
};

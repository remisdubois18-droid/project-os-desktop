/** Module d'interface « income » (D-795, D-796) : onglet, encart du tableau de bord et réglage du Studio ; présents si la méthode porte le bloc. */
import { INCOME_MODULE_ID } from '../../../core/income/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule, ProjectContext } from '../types';
import { IncomeStudioInsert } from './StudioInsert';
import './income.css';

const IncomeTab = lazyScreen(() => import('./IncomeTab'), 'IncomeTab');
const IncomeCard = lazyScreen(() => import('./IncomeTab'), 'IncomeCard');
const isAvailable = (ctx: ProjectContext) => ctx.method.definition.modules?.[INCOME_MODULE_ID] !== undefined;

export const incomeFeature: FeatureModule = {
  id: 'income',
  projectTabs: [{ key: 'income', label: 'Argent à recevoir', order: 35, group: 'pilotage', isAvailable, render: (ctx) => <IncomeTab ctx={ctx} /> }],
  cockpitCards: [{ key: 'income', order: 36, isAvailable, render: (ctx) => <IncomeCard ctx={ctx} /> }],
  studioInserts: [{ key: 'income-block', target: 'types', order: 42, render: (ctx) => <IncomeStudioInsert {...ctx} /> }],
};

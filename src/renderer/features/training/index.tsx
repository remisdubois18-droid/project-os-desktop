/** Module d'interface « training » (D-801, D-802) : onglet, encart du tableau de bord et réglage du Studio ; présents si la méthode porte le bloc. */
import { TRAINING_MODULE_ID } from '../../../core/training/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule, ProjectContext } from '../types';
import { TrainingStudioInsert } from './StudioInsert';
import './training.css';

const TrainingTab = lazyScreen(() => import('./TrainingTab'), 'TrainingTab');
const TrainingCard = lazyScreen(() => import('./TrainingTab'), 'TrainingCard');
const isAvailable = (ctx: ProjectContext) => ctx.method.definition.modules?.[TRAINING_MODULE_ID] !== undefined;

export const trainingFeature: FeatureModule = {
  id: 'training',
  projectTabs: [{ key: 'training', label: 'Formations', order: 37, group: 'pilotage', isAvailable, render: (ctx) => <TrainingTab ctx={ctx} /> }],
  cockpitCards: [{ key: 'training', order: 44, isAvailable, render: (ctx) => <TrainingCard ctx={ctx} /> }],
  studioInserts: [{ key: 'training-block', target: 'types', order: 47, render: (ctx) => <TrainingStudioInsert {...ctx} /> }],
};

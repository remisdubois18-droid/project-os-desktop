/** Module d'interface « guests » (D-1110 à D-1112) : onglet, encart du tableau de bord et réglage du Studio ; présents si la méthode porte le bloc. */
import { GUESTS_MODULE_ID } from '../../../core/guests/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule, ProjectContext } from '../types';
import { GuestsStudioInsert } from './StudioInsert';
import './guests.css';

const GuestsTab = lazyScreen(() => import('./GuestsTab'), 'GuestsTab');
const GuestsCard = lazyScreen(() => import('./GuestsTab'), 'GuestsCard');
const isAvailable = (ctx: ProjectContext) => ctx.method.definition.modules?.[GUESTS_MODULE_ID] !== undefined;

export const guestsFeature: FeatureModule = {
  id: 'guests',
  projectTabs: [{ key: 'guests', label: 'Invités et programme', order: 38, group: 'pilotage', isAvailable, render: (ctx) => <GuestsTab ctx={ctx} /> }],
  cockpitCards: [{ key: 'guests', order: 44.5, isAvailable, render: (ctx) => <GuestsCard ctx={ctx} /> }],
  studioInserts: [{ key: 'guests-block', target: 'types', order: 47.5, render: (ctx) => <GuestsStudioInsert {...ctx} /> }],
};

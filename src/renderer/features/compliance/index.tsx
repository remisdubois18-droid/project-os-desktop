/** Module d'interface « compliance » (D-799, D-800) : onglet, encart du tableau de bord et réglage du Studio ; présents si la méthode porte le bloc. */
import { COMPLIANCE_MODULE_ID } from '../../../core/compliance/config';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule, ProjectContext } from '../types';
import { ComplianceStudioInsert } from './StudioInsert';
import './compliance.css';

const ComplianceTab = lazyScreen(() => import('./ComplianceTab'), 'ComplianceTab');
const ComplianceCard = lazyScreen(() => import('./ComplianceTab'), 'ComplianceCard');
const isAvailable = (ctx: ProjectContext) => ctx.method.definition.modules?.[COMPLIANCE_MODULE_ID] !== undefined;

export const complianceFeature: FeatureModule = {
  id: 'compliance',
  projectTabs: [{ key: 'compliance', label: 'Exigences et preuves', order: 36, group: 'pilotage', isAvailable, render: (ctx) => <ComplianceTab ctx={ctx} /> }],
  cockpitCards: [{ key: 'compliance', order: 42, isAvailable, render: (ctx) => <ComplianceCard ctx={ctx} /> }],
  studioInserts: [{ key: 'compliance-block', target: 'types', order: 46, render: (ctx) => <ComplianceStudioInsert {...ctx} /> }],
};

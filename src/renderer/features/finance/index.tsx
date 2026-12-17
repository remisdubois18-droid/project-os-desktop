/**
 * Module d'interface « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Onglet « Budget » si la méthode a un type de trait `cost` ; onglet « Charge » si le bloc `modules.finance`
 * de la méthode configure la charge.
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { BudgetCockpitCard } from './BudgetCockpitCard';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const BudgetTab = lazyScreen(() => import('./BudgetTab'), 'BudgetTab');
const WorkloadTab = lazyScreen(() => import('./WorkloadTab'), 'WorkloadTab');
import './finance.css';
import { lazyScreen } from '../../components/lazy-screen';

const hasWorkloadBlock = (modules: Record<string, unknown> | undefined): boolean => {
  const block = modules?.finance;
  return typeof block === 'object' && block !== null && (block as { workload?: unknown }).workload !== undefined;
};

export const financeFeature: FeatureModule = {
  id: 'finance',
  sections: [],
  projectTabs: [
    {
      key: 'finance',
      label: 'Budget',
      order: 30,
      group: 'pilotage',
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'cost').length > 0,
      // S2 (audit de simplicité) : la page porte son propre bouton de création ; pas de second bouton bleu dans l'en-tête du projet.
      render: (ctx) => <BudgetTab ctx={ctx} />,
    },
    {
      key: 'workload',
      label: 'Charge',
      order: 31,
      group: 'pilotage',
      isAvailable: (ctx) => hasWorkloadBlock(ctx.method.definition.modules),
      render: (ctx) => <WorkloadTab ctx={ctx} />,
    },
  ],
  cockpitCards: [
    {
      key: 'finance',
      order: 30,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'cost').length > 0,
      render: (ctx) => <BudgetCockpitCard ctx={ctx} />,
    },
  ],
};

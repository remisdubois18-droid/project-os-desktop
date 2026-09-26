/**
 * Module d'interface « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Section d'espace « Portefeuille » (indicateurs consolidés, dépendances, charge partagée) et onglet de projet
 * « Dépendances », disponible quand la méthode planifie : un type avec début et échéance (rôles `start` et `due`)
 * ou une vue « timeline ». Les dépendances d'un autre projet restent visibles dans le portefeuille (demande F-7).
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import type { FeatureModule } from '../types';
import { DependenciesTab } from './DependenciesTab';
import { PortfolioPage } from './PortfolioPage';
import './portfolio.css';

const plansWork = (def: MethodDefinition): boolean =>
  def.views.some((v) => v.kind === 'timeline') || def.objectTypes.some((t) => !!t.roles?.start && !!t.roles?.due);

export const portfolioFeature: FeatureModule = {
  id: 'portfolio',
  sections: [{ key: 'portfolio', label: 'Portefeuille', order: 5, render: () => <PortfolioPage /> }],
  projectTabs: [
    {
      key: 'dependencies',
      label: 'Dépendances',
      order: 40,
      group: 'pilotage',
      isAvailable: (ctx) => plansWork(ctx.method.definition),
      render: (ctx) => <DependenciesTab ctx={ctx} />,
    },
  ],
};

/**
 * Module d'interface « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Section d'espace « Portefeuille » (indicateurs consolidés, dépendances, charge partagée) et onglet de projet
 * « Dépendances » (disponible pour toute méthode : les dépendances sont des liens du noyau).
 */
import type { FeatureModule } from '../types';
import { DependenciesTab } from './DependenciesTab';
import { PortfolioPage } from './PortfolioPage';
import './portfolio.css';

export const portfolioFeature: FeatureModule = {
  id: 'portfolio',
  sections: [{ key: 'portfolio', label: 'Portefeuille', order: 5, render: () => <PortfolioPage /> }],
  projectTabs: [
    {
      key: 'dependencies',
      label: 'Dépendances',
      order: 40,
      group: 'pilotage',
      isAvailable: () => true,
      render: (ctx) => <DependenciesTab ctx={ctx} />,
    },
  ],
};

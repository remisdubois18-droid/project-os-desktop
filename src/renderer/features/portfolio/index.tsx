/**
 * Module d'interface « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Section d'espace « Portefeuille » (indicateurs consolidés, dépendances, charge partagée) et onglet de projet
 * « Dépendances », disponible pour toute méthode (demande F-7, réponse révisée le 2026-09-27 dans
 * `docs/coordination/REPONSES.md`) : les dépendances sont des liens du noyau ; quand la méthode ne déclare pas de
 * dates, l'onglet le dit et seuls les conflits d'état (amont supprimé ou annulé) sont détectés.
 */
import type { FeatureModule } from '../types';
import { DependenciesTab } from './DependenciesTab';
import { PortfolioPage } from './PortfolioPage';
import { RequestsPage } from './requests/RequestsPage';
import './portfolio.css';

export const portfolioFeature: FeatureModule = {
  id: 'portfolio',
  sections: [
    { key: 'portfolio', label: 'Portefeuille', order: 5, render: () => <PortfolioPage /> },
    // Audit du 2026-12-11 (FUN-02) : demandes reçues avant tout projet.
    { key: 'requests', label: 'Demandes', order: 4, render: () => <RequestsPage /> },
  ],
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

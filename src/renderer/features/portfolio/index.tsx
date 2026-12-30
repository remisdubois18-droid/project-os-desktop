/**
 * Module d'interface « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Section d'espace « Portefeuille » (indicateurs consolidés, dépendances, charge partagée) et onglet de projet
 * « Dépendances », disponible pour toute méthode (demande F-7, réponse révisée le 2026-09-27 dans
 * `docs/coordination/REPONSES.md`) : les dépendances sont des liens du noyau ; quand la méthode ne déclare pas de
 * dates, l'onglet le dit et seuls les conflits d'état (amont supprimé ou annulé) sont détectés.
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const DependenciesTab = lazyScreen(() => import('./DependenciesTab'), 'DependenciesTab');
const PortfolioPage = lazyScreen(() => import('./PortfolioPage'), 'PortfolioPage');
const RequestsPage = lazyScreen(() => import('./requests/RequestsPage'), 'RequestsPage');
const ReportsPage = lazyScreen(() => import('./reports/ReportsPage'), 'ReportsPage');
import { PORTFOLIO_VIEWS } from './views';
import './portfolio.css';
import { datedType } from '../../../core/portfolio/releases';
import { ItemReleaseAlerts } from './releases/ItemReleaseAlerts';
import { lazyScreen } from '../../components/lazy-screen';

export const portfolioFeature: FeatureModule = {
  id: 'portfolio',
  sections: [
    // Audit du 21/12/2026 (NOV-13, choix du propriétaire du 21/12) : la synthèse s'appelle « Vue d'ensemble » et ouvre la partie.
    { key: 'portfolio', label: 'Vue d’ensemble', order: 5, render: () => <PortfolioPage key="portfolio" /> },
    // D-1287 : chaque vue commune est une rubrique ; le menu, la recherche et les favoris la connaissent.
    ...PORTFOLIO_VIEWS.map((v, i) => ({ key: v.key, label: v.label, order: 7 + i / 10, render: () => <PortfolioPage key={v.key} view={v} /> })),
    // Audit du 2026-12-11 (FUN-02) : demandes reçues avant tout projet.
    { key: 'requests', label: 'Demandes', order: 4, render: () => <RequestsPage /> },
    // D-577 : rapports composés sur tous les projets.
    { key: 'reports', label: 'Rapports', order: 6, render: () => <ReportsPage /> },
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
  itemFieldMarks: [
    {
      key: 'portfolio-release',
      order: 10,
      placement: 'status',
      render: ({ projectId, item, type, sheet }) => (sheet && !item.deletedAt && datedType(type) ? <ItemReleaseAlerts key={item.id} projectId={projectId} itemId={item.id} /> : null),
    },
  ],
};

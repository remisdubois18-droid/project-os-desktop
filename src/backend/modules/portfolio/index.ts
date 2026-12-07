/**
 * Module backend « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Migrations : identifiants `portfolio.NNNN_nom`. Méthodes d'API : `portfolio.*` (contrat : src/core/contracts/api/portfolio.ts).
 * Indicateurs, dépendances et charge partagée sont recalculés à la lecture ; seule la capacité partagée est stockée.
 */
import type { PortfolioApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { exportDependenciesVsdx } from './export-vsdx';
import { portfolioMigrations } from './migrations';
import { archiveCriterion, portfolioPriorities, saveCriterion, setScore } from './priorities';
import { portfolioRoadmap } from './roadmap';
import { PortfolioService } from './service';

function createPortfolioHandlers(ctx: ModuleContext): Handlers<keyof PortfolioApi & string> {
  // Port des invitations (module des réunions), le même que celui du contrôle d'accès (`ctx.app.modules`) : la règle
  // « projet vu » du portefeuille ne tient jamais une lecture d'invité pour une lecture ordinaire (SEC-2a, AC-1).
  const guests = () => ctx.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
  const svc = () => ctx.requireSession().service('portfolio', (s) => new PortfolioService(s, guests()));
  return {
    'portfolio.overview': (p) => svc().overview(p.today, p.includeClosed ?? false),
    'portfolio.dependencies': (p) => svc().dependencies(p.today, p.projectId, p.includeClosed ?? false),
    'portfolio.exportDependenciesVsdx': (p) => exportDependenciesVsdx(ctx, p),
    'portfolio.targets': (p) => svc().targets(p.projectId, p.fromId, p.query, p.limit),
    'portfolio.workload': (p) => svc().workload(p.period, p.includeClosed ?? false, p.scenario),
    'portfolio.capacities': () => svc().capacities(),
    'portfolio.setCapacity': (p) => svc().setCapacity(p.resource, p.unit, p.period, p.capacity),
    // Chantier BAO-17 (D-259) : feuille de route (lecture seule).
    'portfolio.roadmap': (p) => portfolioRoadmap(svc(), p.today, p.includeClosed ?? false),
    // Chantier BAO-17 (D-259) : priorités (critères de l'espace, notes par projet ; le score est recalculé, jamais stocké).
    'portfolio.priorities': (p) => portfolioPriorities(ctx.requireSession(), svc(), p.includeClosed ?? false),
    'portfolio.saveCriterion': (p) => saveCriterion(ctx.requireSession(), p),
    'portfolio.archiveCriterion': (p) => archiveCriterion(ctx.requireSession(), p.id, p.archived),
    'portfolio.setScore': (p) => setScore(ctx.requireSession(), p.projectId, p.criterionId, p.score),
  };
}

export const portfolioModule: BackendModule = {
  id: 'portfolio',
  migrations: portfolioMigrations,
  createHandlers: createPortfolioHandlers,
  /**
   * Réplication (tranche T6 de la fiche `sync-documents` §2.15 ; R-03/D-13, R-12/D-18 capacité partagée) : la capacité
   * partagée est du contenu de l'espace. Seule `portfolio.setCapacity` écrit ; elle est captée telle quelle (mise à jour
   * déterministe par clé naturelle (ressource, unité, période), unité et période étant des paramètres de l'appel — rien
   * n'est relu dans une méthode —, sans identifiant créé ni chemin local, heure et auteur de l'opération ; événement
   * `portfolio.capacity_set` avec ses changements ; saisie de la valeur déjà présente : captée, heure et auteur de cette
   * saisie, défaut R6 de la relecture du tour 2 ; refusée sans conflit au point si un autre poste a écrit sur la même
   * capacité entre-temps, défaut C10, sondes Z3 et Z3b du troisième tour). Indicateurs, dépendances et charge
   * partagée restent recalculés à la lecture. `portfolio.exportDependenciesVsdx` n'écrit rien dans l'espace et porte un
   * chemin local (`targetPath`) : jamais captée (règle commune).
   * Priorités (BAO-17, D-259) : `portfolio_criteria` (critères de l'espace, comme la capacité partagée) et `portfolio_scores`
   * (notes, portée projet : un compte qui ne lit pas le projet ne reçoit pas ses notes) ; écritures captées telles quelles,
   * identifiant d'un critère créé par `newEntityId()` (imposé au rejeu), rang d'affichage passé par l'appel, heure et auteur
   * de l'opération ; le score n'est jamais stocké.
   */
  replication: { replicatedTables: ['portfolio_capacities', 'portfolio_criteria', 'portfolio_scores'] },
  /** Portée de la table (R-48 ; proposée par K au lot L0) : tous les postes de l'équipe (noms de ressources partagés). */
  tableScopes: { portfolio_capacities: { kind: 'workspace' }, portfolio_criteria: { kind: 'workspace' }, portfolio_scores: { kind: 'project', project: { column: 'project_id' } } },
};

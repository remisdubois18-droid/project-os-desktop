/**
 * Module backend « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Migrations : identifiants `portfolio.NNNN_nom`. Méthodes d'API : `portfolio.*` (contrat : src/core/contracts/api/portfolio.ts).
 * Indicateurs, dépendances et charge partagée sont recalculés à la lecture ; la capacité est celle de la fiche de chaque personne (D-328).
 */
import type { PortfolioApi, PortfolioDemandApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import {
  archiveProgram,
  classifyProject,
  convertRequest,
  createRequest,
  decideRequest,
  listArbitrations,
  listPrograms,
  listRequests,
  recordArbitration,
  reopenRequest,
  saveProgram,
  setRequestScore,
  updateRequest,
} from './demand';
import { portfolioDecisions } from './decisions';
import { exportDependenciesVsdx } from './export-vsdx';
import { portfolioMigrations } from './migrations';
import { archiveCriterion, portfolioPriorities, saveCriterion, setScore } from './priorities';
import { purgePortfolioProject } from './purge-project';
import { portfolioRoadmap } from './roadmap';
import { PortfolioService } from './service';

function createPortfolioHandlers(ctx: ModuleContext): Handlers<(keyof PortfolioApi | keyof PortfolioDemandApi) & string> {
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
    // Chantier BAO-17 (D-259) : feuille de route (lecture seule).
    'portfolio.roadmap': (p) => portfolioRoadmap(svc(), p.today, p.includeClosed ?? false),
    // Chantier BAO-17 (D-259) : priorités (critères de l'espace, notes par projet ; le score est recalculé, jamais stocké).
    'portfolio.priorities': (p) => portfolioPriorities(ctx.requireSession(), svc(), p.includeClosed ?? false),
    'portfolio.saveCriterion': (p) => saveCriterion(ctx.requireSession(), p),
    'portfolio.archiveCriterion': (p) => archiveCriterion(ctx.requireSession(), p.id, p.archived),
    'portfolio.setScore': (p) => setScore(ctx.requireSession(), p.projectId, p.criterionId, p.score),
    // Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : demandes, programmes, arbitrages (`demand.ts`).
    'portfolio.requests': () => listRequests(ctx.requireSession()),
    'portfolio.createRequest': (p) => createRequest(ctx.requireSession(), p),
    'portfolio.updateRequest': (p) => updateRequest(ctx.requireSession(), p),
    'portfolio.setRequestScore': (p) => setRequestScore(ctx.requireSession(), p.id, p.criterionId, p.score),
    'portfolio.decideRequest': (p) => decideRequest(ctx.requireSession(), p),
    'portfolio.reopenRequest': (p) => reopenRequest(ctx.requireSession(), p.id, p.rev),
    'portfolio.convertRequest': (p) => convertRequest(ctx.requireSession(), p),
    'portfolio.programs': () => listPrograms(ctx.requireSession()),
    'portfolio.saveProgram': (p) => saveProgram(ctx.requireSession(), p),
    'portfolio.archiveProgram': (p) => archiveProgram(ctx.requireSession(), p.id, p.archived),
    'portfolio.classifyProject': (p) => classifyProject(ctx.requireSession(), p),
    'portfolio.arbitrations': (p) => listArbitrations(ctx.requireSession(), p?.projectId),
    'portfolio.recordArbitration': (p) => recordArbitration(ctx.requireSession(), svc(), p),
  };
}

export const portfolioModule: BackendModule = {
  id: 'portfolio',
  migrations: portfolioMigrations,
  /** Registre unique des décisions (D-317) : arbitrages enregistrés et suites données aux demandes (D-320). */
  readDecisions: (session, scope) => portfolioDecisions(session, scope),
  createHandlers: createPortfolioHandlers,
  purgeProjectData: (session, projectId) => purgePortfolioProject(session, projectId),
  /**
   * Réplication (tranche T6 de la fiche `sync-documents` §2.15) : `portfolio.exportDependenciesVsdx` n'écrit rien dans l'espace et porte
   * un chemin local (`targetPath`) : jamais captée (règle commune). La capacité de chaque personne est sur sa fiche (D-328, module `resources`).
   * Priorités (BAO-17, D-259) : `portfolio_criteria` (critères de l'espace) et `portfolio_scores`
   * (notes, portée projet : un compte qui ne lit pas le projet ne reçoit pas ses notes) ; écritures captées telles quelles,
   * identifiant d'un critère créé par `newEntityId()` (imposé au rejeu), rang d'affichage passé par l'appel, heure et auteur
   * de l'opération ; le score n'est jamais stocké.
   */
  replication: { replicatedTables: ['portfolio_criteria', 'portfolio_scores'] },
  /** Portée des tables (R-48 ; proposée par K au lot L0). */
  tableScopes: {
    portfolio_criteria: { kind: 'workspace' },
    portfolio_scores: { kind: 'project', project: { column: 'project_id' } },
    // Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : demandes, programmes, classement des projets et arbitrages sont le pilotage de
    // l'espace ; ils restent dans l'espace et ne voyagent pas avec le fichier d'un projet.
    portfolio_programs: { kind: 'workspace' },
    portfolio_project_class: { kind: 'workspace' },
    portfolio_requests: { kind: 'workspace' },
    portfolio_request_scores: { kind: 'workspace' },
    portfolio_request_decisions: { kind: 'workspace' },
    portfolio_arbitrations: { kind: 'workspace' },
    portfolio_arbitration_projects: { kind: 'workspace' },
  },
};

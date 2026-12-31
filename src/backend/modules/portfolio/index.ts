/**
 * Module backend « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Migrations : identifiants `portfolio.NNNN_nom`. Méthodes d'API : `portfolio.*` (contrat : src/core/contracts/api/portfolio.ts).
 * Indicateurs, dépendances et charge partagée sont recalculés à la lecture ; la capacité est celle de la fiche de chaque personne (D-328).
 */
import type { PortfolioApi, PortfolioBudgetApi, PortfolioDemandApi, PortfolioGoalApi, PortfolioReleaseApi, PortfolioReportApi, PortfolioSelectionApi } from '../../../core/contracts/api';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { NOT_SHARED, PORTFOLIO_SHARING_SERVICE, type PortfolioSharingOf } from '../../../core/portfolio/sharing';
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
  startQualification,
  updateRequest,
} from './demand';
import { portfolioDecisions } from './decisions';
import { reportDeposits, settleDeposits } from './deposits';
import { portfolioBudgetYears } from './budget-years';
import { exportDependenciesVsdx } from './export-vsdx';
import { archiveGoal, listGoals, measureGoal, recordGain, saveGoal } from './goals';
import { portfolioMigrations } from './migrations';
import { addPortfolioNames } from './person-names';
import { archiveCriterion, portfolioPriorities, saveCriterion, setScore } from './priorities';
import { purgePortfolioProject } from './purge-project';
import { listFreezes, portfolioReleases, releaseAlerts, removeFreeze, saveFreeze, setReleaseTypes } from './releases';
import { archiveReport, computeProjectChartRows, computeProjectCharts, computeReport, computeReportRows, listReports, saveReport } from './reports';
import { portfolioRoadmap } from './roadmap';
import { archiveSelection, followRequest, frozenSelection, listSelections, saveSelection } from './selections';
import { PortfolioService } from './service';

function createPortfolioHandlers(ctx: ModuleContext): Handlers<(keyof PortfolioApi | keyof PortfolioBudgetApi | keyof PortfolioDemandApi | keyof PortfolioGoalApi | keyof PortfolioReleaseApi | keyof PortfolioReportApi | keyof PortfolioSelectionApi) & string> {
  const svc = () => ctx.requireSession().service('portfolio', (s) => new PortfolioService(s));
  const deposits = reportDeposits(ctx);
  return {
    'portfolio.overview': (p) => svc().overview(p.today, p.includeClosed ?? false),
    'portfolio.dependencies': (p) => svc().dependencies(p.today, p.projectId, p.includeClosed ?? false),
    'portfolio.exportDependenciesVsdx': (p) => exportDependenciesVsdx(ctx, p),
    'portfolio.targets': (p) => svc().targets(p.projectId, p.fromId, p.query, p.limit),
    'portfolio.workload': (p) => svc().workload(p.period, p.includeClosed ?? false, p.scenario, p.level),
    // Chantier BAO-17 (D-259) : feuille de route (lecture seule).
    'portfolio.roadmap': (p) => portfolioRoadmap(ctx.requireSession(), svc(), p.today, p.includeClosed ?? false),
    'portfolio.tryShift': (p) => svc().tryShift(p.today, p.projectId, p.days, p.includeClosed ?? false),
    // Chantier BAO-17 (D-259) : priorités (critères de l'espace, notes par projet ; le score est recalculé, jamais stocké).
    'portfolio.priorities': (p) => portfolioPriorities(ctx.requireSession(), svc(), p.includeClosed ?? false),
    'portfolio.saveCriterion': (p) => saveCriterion(ctx.requireSession(), p),
    'portfolio.archiveCriterion': (p) => archiveCriterion(ctx.requireSession(), p.id, p.archived),
    'portfolio.setScore': (p) => setScore(ctx.requireSession(), p.projectId, p.criterionId, p.score),
    // Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : demandes, programmes, arbitrages (`demand.ts`).
    'portfolio.requests': () => listRequests(ctx.requireSession()),
    'portfolio.sharing': () => ctx.requireSession().service<PortfolioSharingOf>(PORTFOLIO_SHARING_SERVICE, () => NOT_SHARED)(),
    'portfolio.createRequest': (p) => createRequest(ctx.requireSession(), p),
    'portfolio.updateRequest': (p) => updateRequest(ctx.requireSession(), p),
    'portfolio.setRequestScore': (p) => setRequestScore(ctx.requireSession(), p.id, p.criterionId, p.score),
    'portfolio.decideRequest': (p) => decideRequest(ctx.requireSession(), p),
    'portfolio.startQualification': (p) => startQualification(ctx.requireSession(), p.id, p.rev),
    'portfolio.reopenRequest': (p) => reopenRequest(ctx.requireSession(), p.id, p.rev),
    'portfolio.convertRequest': (p) => {
      const s = ctx.requireSession();
      return s.tx(() => {
        const r = convertRequest(s, p);
        followRequest(s, r, p.projectId);
        return r;
      });
    },
    'portfolio.programs': () => listPrograms(ctx.requireSession()),
    'portfolio.saveProgram': (p) => saveProgram(ctx.requireSession(), p),
    'portfolio.archiveProgram': (p) => archiveProgram(ctx.requireSession(), p.id, p.archived),
    'portfolio.classifyProject': (p) => classifyProject(ctx.requireSession(), p),
    // D-578 : objectifs mesurés (`goals.ts`).
    'portfolio.goals': () => listGoals(ctx.requireSession()),
    'portfolio.saveGoal': (p) => saveGoal(ctx.requireSession(), p),
    'portfolio.measureGoal': (p) => measureGoal(ctx.requireSession(), p),
    'portfolio.recordGain': (p) => recordGain(ctx.requireSession(), p),
    'portfolio.archiveGoal': (p) => archiveGoal(ctx.requireSession(), p.id, p.archived),
    // D-1062 à D-1064 : mises en production de tous les projets et périodes interdites (`releases.ts`).
    'portfolio.releases': (p) => portfolioReleases(ctx.requireSession(), svc(), p.today),
    'portfolio.releaseAlerts': (p) => releaseAlerts(ctx.requireSession(), svc(), p),
    'portfolio.freezes': () => listFreezes(ctx.requireSession()),
    'portfolio.saveFreeze': (p) => saveFreeze(ctx.requireSession(), p),
    'portfolio.removeFreeze': (p) => removeFreeze(ctx.requireSession(), p),
    'portfolio.setReleaseTypes': (p) => setReleaseTypes(ctx.requireSession(), svc(), p),
    'portfolio.arbitrations': (p) => listArbitrations(ctx.requireSession(), p?.projectId),
    'portfolio.recordArbitration': (p) => recordArbitration(ctx.requireSession(), svc(), p, p.selection ? frozenSelection(ctx.requireSession(), svc(), p.selection.id, p.selection.today) : null),
    // D-576 : choix selon le budget (`selections.ts`).
    'portfolio.selections': (p) => listSelections(ctx.requireSession(), svc(), p.today),
    'portfolio.saveSelection': (p) => saveSelection(ctx.requireSession(), p),
    'portfolio.archiveSelection': (p) => archiveSelection(ctx.requireSession(), p.id, p.archived),
    // D-1535 : budget de tous les projets par année (lecture seule).
    'portfolio.budgetYears': (p) => portfolioBudgetYears(svc(), p.today, p.includeClosed),
    // D-577 : rapports sur tous les projets (`reports.ts`).
    'portfolio.reports': () => listReports(ctx.requireSession()),
    'portfolio.runReport': (p) => computeReport(ctx.requireSession(), svc(), p),
    'portfolio.reportRows': (p) => computeReportRows(ctx.requireSession(), svc(), p),
    'portfolio.projectCharts': (p) => computeProjectCharts(ctx.requireSession(), svc(), p),
    'portfolio.projectChartRows': (p) => computeProjectChartRows(ctx.requireSession(), svc(), p),
    'portfolio.saveReport': (p) => saveReport(ctx.requireSession(), p),
    'portfolio.archiveReport': (p) => archiveReport(ctx.requireSession(), p.id, p.archived),
    // D-1545 : dépôt automatique d'un rapport dans un dossier (`deposits.ts`).
    'portfolio.reportDeposits': () => deposits().list(),
    'portfolio.setReportDeposit': (p) => deposits().set(p),
    'portfolio.stopReportDeposit': (p) => deposits().stop(p.reportId),
    'portfolio.depositReport': (p) => deposits().depositNow(p.reportId),
  };
}

export const portfolioModule: BackendModule = {
  id: 'portfolio',
  migrations: portfolioMigrations,
  /** Registre unique des décisions (D-317) : arbitrages enregistrés et suites données aux demandes (D-320). */
  readDecisions: (session, scope) => portfolioDecisions(session, scope),
  createHandlers: createPortfolioHandlers,
  beforeClose: settleDeposits,
  onSessionOpen: (session) => addPortfolioNames(session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()), session),
  purgeProjectData: (session, projectId) => purgePortfolioProject(session, projectId),
  /**
   * Réplication (tranche T6 de la fiche `sync-documents` §2.15) : `portfolio.exportDependenciesVsdx` n'écrit rien dans l'espace et porte
   * un chemin local (`targetPath`) : jamais captée (règle commune). La capacité de chaque personne est sur sa fiche (D-328, module `resources`).
   * Priorités (BAO-17, D-259) : `portfolio_criteria` (critères de l'espace) et `portfolio_scores`
   * (notes, portée projet) ; écritures captées telles quelles,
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
    portfolio_selections: { kind: 'workspace' },
    portfolio_reports: { kind: 'workspace' },
    portfolio_goals: { kind: 'workspace' },
    portfolio_goal_projects: { kind: 'workspace' },
    portfolio_goal_measures: { kind: 'workspace' },
    portfolio_goal_gains: { kind: 'workspace' },
    portfolio_freezes: { kind: 'workspace' },
    portfolio_freeze_projects: { kind: 'workspace' },
    portfolio_release_types: { kind: 'workspace' },
  },
};

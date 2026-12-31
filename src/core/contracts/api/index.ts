/**
 * Agrégat de l'API interne. Chaque module déclare ses méthodes dans son propre fichier ;
 * ce fichier se contente de les assembler (une ligne par module).
 */
import type { PosErrorData } from '../errors';
import type { ParamSchemas } from './common';
import { coreParams, type CoreApi } from './core';
import { shellParams, type ShellApi } from './shell';
import { backupParams, type BackupApi } from './backup';
import { studioParams, type StudioApi } from './studio';
import { meetingsParams, type MeetingsApi } from './meetings';
import { documentsParams, type DocumentsApi } from './documents';
import { risksParams, type RisksApi } from './risks';
import { financeParams, type FinanceApi } from './finance';
import { procurementParams, type ProcurementApi } from './procurement';
import { portfolioParams, type PortfolioApi } from './portfolio';
// Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : demandes, programmes et arbitrages du portefeuille (même module).
import { portfolioBudgetParams, type PortfolioBudgetApi } from './portfolio-budget';
import { portfolioDemandParams, type PortfolioDemandApi } from './portfolio-demand';
import { portfolioGoalParams, type PortfolioGoalApi } from './portfolio-goals';
import { portfolioReleaseParams, type PortfolioReleaseApi } from './portfolio-releases';
import { portfolioReportParams, type PortfolioReportApi } from './portfolio-reports';
import { portfolioSelectionParams, type PortfolioSelectionApi } from './portfolio-selection';
import { documentsFoldersParams, type DocumentsFoldersApi } from './documents-folders';
import { documentsMergeParams, type DocumentsMergeApi } from './documents-merge';
import { importsParams, type ImportsApi } from './imports';
import { extensionsParams, type ExtensionsApi } from './extensions';
import { connectorsParams, type ConnectorsApi } from './connectors';
import { providersParams, type ProvidersApi } from './providers';
import { recordingsParams, type RecordingsApi } from './recordings';
import { packsParams, type PacksApi } from './packs';
import { techlogParams, type TechlogApi } from './techlog';
import { uiParams, type UiApi } from './ui';
import { vaultParams, type VaultApi } from './vault';
import { communicationsParams, type CommunicationsApi } from './communications';

import { checklistParams, type ChecklistApi } from './checklists';
import { boardParams, type BoardApi } from './boards';
import { labelParams, type LabelApi } from './labels';
import { commentParams, type CommentApi } from './comments';
import { cardfileParams, type CardFileApi } from './cardfiles';
import { dropParams, type DropApi } from './drops';
import { automationParams, type AutomationApi } from './automations';
import { projectfileParams, type ProjectFileApi } from './projectfile';
import { searchParams, type SearchApi } from './search';
import { boardModelParams, type BoardModelApi } from './boardmodels';
import { projectTemplateParams, type ProjectTemplateApi } from './projecttemplates';
import { workTemplateParams, type WorkTemplateApi } from './worktemplates';
import { templateParams, type TemplateApi } from './templates';
import { ruleParams, type RulesApi } from './rules';
import { workcalParams, type WorkcalApi } from './workcal';
import { planningParams, type PlanningApi } from './planning';
import { assistantSettingsParams, type AssistantSettingsApi } from './assistantSettings';
import { assistantFillParams, type AssistantFillApi } from './assistantFill';
import { assistantProposeParams, type AssistantProposeApi } from './assistantPropose';
import { assistantReadingParams, type AssistantReadingApi } from './assistantReading';
import { peopleParams, type PeopleApi } from './people';
import { surveyParams, type SurveysApi } from './surveys';
import { timesheetsParams, type TimesheetsApi } from './timesheets';
import { mydayParams, type MyDayApi } from './myday';
import { resourcesParams, type ResourcesApi } from './resources';
import { suppliersParams, type SuppliersApi } from './suppliers';
import { bookingsParams, type BookingsApi } from './bookings';
import { reportParams, type ReportsApi } from './reports';
// BAO-9 (relance D-264/D-265, R-2) : réglages de la phrase d'envoi du compte rendu.
import { mailsendParams, type MailsendApi } from './mailsend';
import { activityParams, type ActivityApi } from './activity';
import { flowsParams, type FlowsApi } from './flows';
import { formsParams, type FormsApi } from './forms';
import { networkParams, type NetworkApi } from './network';
import { followupsParams, type FollowupsApi } from './followups';
import { remindersParams, type RemindersApi } from './reminders';
import { rolloutParams, type RolloutApi } from './rollout';
import { sitelogParams, type SitelogApi } from './sitelog';
import { visitsParams, type VisitsApi } from './visits';
import { guestsParams, type GuestsApi } from './guests';
import { runsheetParams, type RunsheetsApi } from './runsheets';
import { whatifParams, type WhatifApi } from './whatif';
import { analysisParams, type AnalysesApi } from './analyses';
import { docReviewParams, type DocReviewsApi } from './docReviews';
// Lot atomique de l'écran (audit du 2026-12-11, DATA-01, D-314).
import { batchParams, type BatchApi } from './batch';
// Registre unique des décisions (audit du 2026-12-11, FUN-07, D-317).
import { decisionsParams, type DecisionsApi } from './decisions';
// Corbeille commune et suppression définitive (audit du 2026-12-11, DATA-03, DATA-05, D-326).
import { trashParams, type TrashApi } from './trash';
import { retentionParams, type RetentionApi } from './retention';
import { projectfolderParams, type ProjectfolderApi } from './projectfolder';
import { projectcopyParams, type ProjectcopyApi } from './projectcopy';
// Équipe (D-536) : ce que les écrans demandent ; gestionnaires dans le module `team`.
import { teamParams, type TeamApi } from './team';
// Vie d'équipe (D-540) : présence, fiches ouvertes, éléments confiés ; même module `team`.
import { teamLifeParams, type TeamLifeApi } from './team-life';
import { teamReviewParams, type TeamReviewApi } from './team-review';

export type ApiSpec = CoreApi & ShellApi & BackupApi & StudioApi & MeetingsApi & DocumentsApi & DocumentsMergeApi & DocumentsFoldersApi & RisksApi & FinanceApi & PortfolioApi & PortfolioBudgetApi & PortfolioDemandApi & PortfolioGoalApi & PortfolioReleaseApi & PortfolioReportApi & PortfolioSelectionApi & ImportsApi & ExtensionsApi & ConnectorsApi & ProvidersApi & RecordingsApi & PacksApi & UiApi & VaultApi & CommunicationsApi & ChecklistApi & BoardApi & LabelApi & CommentApi & CardFileApi & DropApi & AutomationApi & ProjectFileApi & SearchApi & BoardModelApi & RulesApi & WorkcalApi & PlanningApi & PeopleApi & TechlogApi & AssistantSettingsApi & AssistantFillApi & AssistantProposeApi & AssistantReadingApi & SurveysApi & TimesheetsApi & MyDayApi & ResourcesApi & ReportsApi & ProcurementApi & ActivityApi & AnalysesApi & MailsendApi & DocReviewsApi & BatchApi & DecisionsApi & TrashApi & RetentionApi & ProjectfolderApi & ProjectcopyApi & RemindersApi & FollowupsApi & FlowsApi & FormsApi & RunsheetsApi & WhatifApi & RolloutApi & VisitsApi & SitelogApi & GuestsApi & TeamApi & TeamLifeApi & TeamReviewApi & ProjectTemplateApi & WorkTemplateApi & TemplateApi & NetworkApi & SuppliersApi & BookingsApi;
export type ApiMethod = keyof ApiSpec & string;
export type ApiParams<M extends ApiMethod> = ApiSpec[M]['params'];
export type ApiParsedParams<M extends ApiMethod> = ApiSpec[M]['parsed'];
export type ApiResult<M extends ApiMethod> = ApiSpec[M]['result'];

export type ApiResponse<T = unknown> = { ok: true; data: T } | { ok: false; error: PosErrorData };

/** Schémas de paramètres par module (validation à la frontière IPC). */
export const API_MODULE_PARAMS: Record<string, ParamSchemas> = {
  core: coreParams,
  shell: shellParams,
  backup: backupParams,
  studio: studioParams,
  meetings: meetingsParams,
  // Génération par lots depuis une liste (audit du 2026-12-11, US-052, D-345) : fichier de contrat propre, module `documents`.
  documents: { ...documentsParams, ...documentsMergeParams, ...documentsFoldersParams },
  risks: risksParams,
  finance: financeParams,
  procurement: procurementParams,
  portfolio: { ...portfolioParams, ...portfolioBudgetParams, ...portfolioDemandParams, ...portfolioGoalParams, ...portfolioReleaseParams, ...portfolioReportParams, ...portfolioSelectionParams },
  imports: importsParams,
  extensions: extensionsParams,
  connectors: connectorsParams,
  providers: providersParams,
  recordings: recordingsParams,
  packs: packsParams,
  // Squelette du lot de contrat K-14 (coordination, 2026-10-02), puis chantier M ; gestionnaires : module `recordings`.
  ui: uiParams,
  // Coffre à mots de passe du poste (CH-87, SEC-01) : méthodes du poste gérées par l'application elle-même.
  vault: vaultParams,
  // Espace « Communications » (COM-1a, UC-23 à UC-25, UC-32).
  communications: communicationsParams,
  // Liste à cocher libre sur une action (P3b, UC-31) : module `checklists`.
  checklist: checklistParams,
  // Colonnes du tableau Kanban (D1B, UC-16, UC-37, UC-42) : module `boards`.
  board: boardParams,
  // Étiquettes d'un projet posées sur les cartes du tableau (D2a, UC-37, UC-42) : module `labels`.
  label: labelParams,
  // Commentaires libres d'une carte (D2B, UC-37, UC-42) : module `comments`.
  comment: commentParams,
  // Pièces jointes d'une carte (D2B, UC-37, UC-42) : module `cardfiles`.
  cardfile: cardfileParams,
  // Fichiers et courriels glissés dans l'application (D-930, D-931, UC-16, UC-25, UC-30) : module `drops`.
  drop: dropParams,
  // Boutons de carte et de tableau du Kanban (T11a, UC-16, UC-37, UC-42) : module `automations`.
  automation: automationParams,
  // Fichier du projet (F1A, UC-42 et UC-03 en partie) : module `projectfile`.
  projectfile: projectfileParams,
  // Recherche globale en lecture seule (T10, sans UC) : module `search`, résultat filtré par les droits.
  search: searchParams,
  // Modèles de tableau du poste et du compte (T9b, UC-04, UC-05 en partie) : module `boardmodels`, propre au poste.
  boardmodel: boardModelParams,
  // Modèles de projet de l'Espace de travail (D-695, UC-04, UC-05) : module `projecttemplates`.
  projecttemplate: projectTemplateParams,
  // Modèles de page, de rapport, de sondage et de tâche (D-714, UC-16, UC-26) : module `worktemplates`.
  worktemplate: workTemplateParams,
  // Versions précédentes et fichiers des modèles (D-738, D-739) : module `templates`.
  template: templateParams,
  // Règles automatiques « Quand… alors… » du Kanban (T12, UC-37, UC-42) : module `rules`.
  rule: ruleParams,
  // Jours de travail de l'équipe et des personnes (CAL-b, D-132, D-136) : module `workcal`.
  workcal: workcalParams,
  // Jours non travaillés des responsables au planning (CAL-h, D-175) : module `planning`, lecture seule.
  planning: planningParams,
  // Liste des personnes de l'espace (RES-PERS, UC-18, UC-16) : module `people`, propre au poste tant que le partage en équipe est en pause.
  people: peopleParams,
  // Journal technique local du poste (SM-05, mission du Studio §47) : module `techlog`, propre au poste.
  techlog: techlogParams,
  // Réglage des données envoyées à l'IA (AP-T15, UC-41) : gestionnaires dans le module `providers`.
  assistantSettings: assistantSettingsParams,
  assistantFill: assistantFillParams,
  assistantPropose: assistantProposeParams,
  assistantReading: assistantReadingParams,
  // Sondages d'un projet (SONDAGES, D-258, UC-22 en partie) : module `surveys` ; bulletins anonymes propres au poste de l'urne.
  survey: surveyParams,
  // Temps passés (BAO-4, UC-18) : module `timesheets`, propre au poste tant que le partage en équipe est en pause.
  timesheets: timesheetsParams,
  // Ma journée (D-562, D-563) : module `myday`, propre au poste.
  myday: mydayParams,
  // Ressources : taux, affectations multiples, coût prévu (BAO-5, UC-18) : module `resources`, propre au poste tant que le partage en équipe est en pause.
  resources: resourcesParams,
  // Météo et points d'avancement d'un projet (BAO-7, UC-15, UC-21, D-259) : module `reports`.
  report: reportParams,
  // Marque « vu » de « Pour vous » dans le centre des rappels (BAO-21, UC-16, UC-37) : module `activity`, propre au poste et au compte.
  activity: activityParams,
  // Analyses d'un projet : SWOT, Pareto, Ishikawa… (BAO-22, D-259) : module `analyses`.
  analysis: analysisParams,
  // Phrase d'envoi du compte rendu, réglée par l'espace et par le projet (BAO-9, relance D-264/D-265, R-2) : module `mailsend`.
  mailsend: mailsendParams,
  // Circuit de visa d'un document (BAO-21 étape 3, UC-27, UC-36, D-274) : module `docreviews`.
  docReview: docReviewParams,
  // Lot atomique de l'écran (audit du 2026-12-11, DATA-01, D-314) : gestionnaires de l'application (`batch-gate.ts`).
  batch: batchParams,
  // Registre unique des décisions, en lecture seule (audit du 2026-12-11, FUN-07, D-317) : module `decisions`.
  decisions: decisionsParams,
  // Corbeille commune et suppression définitive (audit du 2026-12-11, DATA-03, DATA-05, D-326) : module `trash`.
  trash: trashParams,
  // Durée de conservation des projets clos (FDP-09, D-469) : module `retention`, propre au poste.
  retention: retentionParams,
  // Dossier propre à un projet (D-485) : module `projectfolder`, propre au poste.
  projectfolder: projectfolderParams,
  // Copie chiffrée d'un projet dans son dossier (D-485) : module `projectcopy`, propre au poste.
  projectcopy: projectcopyParams,
  // Rappels posés par la personne (D-602) : module `reminders`, propres à l'Espace de travail.
  reminder: remindersParams,
  // Suites du projet après la clôture (D-794) : module `followups`, lecture seule.
  followups: followupsParams,
  // Identification auprès du proxy du réseau (D-749, D-750) : module `network`, propre au poste.
  network: networkParams,
  // Annuaire des fournisseurs (D-786) : module `suppliers`.
  suppliers: suppliersParams,
  // Matériel et salles partagés (D-806 à D-808) : module `bookings`.
  bookings: bookingsParams,
  // Automatismes d'un projet, « Quand… alors… » (D-603) : module `flows`.
  flow: flowsParams,
  // Formulaires à faire remplir par quelqu'un qui n'a pas Project OS (D-702 à D-704) : module `forms`.
  form: formsParams,
  // Notes prises sur un téléphone pendant une visite (D-1131) : module `visits`.
  visits: visitsParams,
  // Journal de chantier rempli sur un téléphone (D-1560) : module `sitelog`.
  sitelog: sitelogParams,
  guests: guestsParams,
  // Déroulé heure par heure d'une opération (D-789, UC-16, UC-18) : module `runsheets`.
  runsheet: runsheetParams,
  // Études du planning : variantes, chance de tenir la date (D-1050, D-1051) : module `whatif`.
  study: whatifParams,
  // Suite d'une vague de déploiement déplacée (D-864, UC-16) : module `rollout`.
  rollout: rolloutParams,
  // Équipe (D-536) : membres, droits, partage d'un projet, échanges ; saisies à vérifier (D-537) : module `team`.
  team: { ...teamParams, ...teamLifeParams, ...teamReviewParams },
};

/** Toutes les méthodes connues → schéma de paramètres. */
export const API_PARAM_SCHEMAS: ParamSchemas = Object.assign({}, ...Object.values(API_MODULE_PARAMS));

export { coreParams, shellParams, backupParams, studioParams, meetingsParams, documentsParams, risksParams, financeParams, portfolioParams, importsParams, extensionsParams, connectorsParams, providersParams, recordingsParams, packsParams, uiParams, vaultParams, communicationsParams, checklistParams, boardParams, labelParams, commentParams, cardfileParams, automationParams, projectfileParams, searchParams, boardModelParams, ruleParams, workcalParams, planningParams, peopleParams, techlogParams, assistantSettingsParams, assistantFillParams, assistantProposeParams, assistantReadingParams, surveyParams, timesheetsParams, mydayParams, resourcesParams, reportParams, procurementParams, activityParams, analysisParams, mailsendParams, docReviewParams, portfolioDemandParams, documentsMergeParams, documentsFoldersParams };
export type { CoreApi, ShellApi, BackupApi, StudioApi, MeetingsApi, DocumentsApi, RisksApi, FinanceApi, PortfolioApi, ImportsApi, ExtensionsApi, ConnectorsApi, ProvidersApi, RecordingsApi, PacksApi, UiApi, VaultApi, CommunicationsApi, ChecklistApi, BoardApi, LabelApi, CommentApi, CardFileApi, DropApi, AutomationApi, ProjectFileApi, SearchApi, BoardModelApi, RulesApi, WorkcalApi, PlanningApi, PeopleApi, TechlogApi, AssistantSettingsApi, AssistantFillApi, AssistantProposeApi, AssistantReadingApi, SurveysApi, TimesheetsApi, MyDayApi, ResourcesApi, ReportsApi, ProcurementApi, ActivityApi, FlowsApi, FormsApi, RunsheetsApi, WhatifApi, RolloutApi, VisitsApi, SitelogApi, GuestsApi, RemindersApi, FollowupsApi, AnalysesApi, MailsendApi, DocReviewsApi, PortfolioBudgetApi, PortfolioDemandApi, PortfolioGoalApi, PortfolioReleaseApi, PortfolioReportApi, PortfolioSelectionApi, DocumentsMergeApi, DocumentsFoldersApi, ProjectTemplateApi, WorkTemplateApi, TemplateApi, SuppliersApi, BookingsApi };

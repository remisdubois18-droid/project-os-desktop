/**
 * Registre des modules backend, dans l'ordre d'application des migrations.
 * Ajouter un module = une ligne ici (responsable : coordination).
 */
import { backupModule } from './backup';
import { coreModule } from './core';
import { meetingsModule } from './meetings';
import { shellModule } from './shell';
import { studioModule } from './studio';
import { documentsModule } from './documents';
import { risksModule } from './risks';
import { financeModule } from './finance';
import { procurementModule } from './procurement';
import { portfolioModule } from './portfolio';
import { importsModule } from './imports';
import { extensionsModule } from './extensions';
import { connectorsModule } from './connectors';
import { providersModule } from './providers';
import { recordingsModule } from './recordings';
import { packsModule } from './packs';
import { uiModule } from './ui';
import { communicationsModule } from './communications';
import { checklistsModule } from './checklists';
import { boardsModule } from './boards';
import { labelsModule } from './labels';
import { commentsModule } from './comments';
import { cardfilesModule } from './cardfiles';
import { dropsModule } from './drops';
import { automationsModule } from './automations';
import { projectfileModule } from './projectfile';
import { searchModule } from './search';
import { boardModelsModule } from './boardmodels';
import { rulesModule } from './rules';
import { workcalModule } from './workcal';
import { planningModule } from './planning';
import { peopleModule } from './people';
import { surveysModule } from './surveys';
import { timesheetsModule } from './timesheets';
import { mydayModule } from './myday';
import { reportsModule } from './reports';
import { raidModule } from './raid';
import { stakeholdersModule } from './stakeholders';
import { qualityModule } from './quality';
import { changesModule } from './changes';
import { deliverablesModule } from './deliverables';
import { complianceModule } from './compliance';
import { visitsModule } from './visits';
import { sitelogModule } from './sitelog';
import { followupsModule } from './followups';
import { trainingModule } from './training';
import { guestsModule } from './guests';
import { incomeModule } from './income';
import { agileModule } from './agile';
import { rolloutModule } from './rollout';
import { activityModule } from './activity';
import { flowsModule } from './flows';
import { formsModule } from './forms';
import { networkModule } from './network';
import { remindersModule } from './reminders';
import { runsheetsModule } from './runsheets';
import { whatifModule } from './whatif';
import { analysesModule } from './analyses';
import { docReviewsModule } from './docreviews';
import { techLogModule } from '../app/tech-log';
import { resourcesModule } from './resources';
// BAO-9 (relance D-264/D-265, R-2) : phrase d'envoi du compte rendu réglée par l'espace et par le projet.
import { mailsendModule } from './mailsend';
// Registre unique des décisions, en lecture seule (audit du 2026-12-11, FUN-07, D-317).
import { decisionsModule } from './decisions';
// Corbeille commune et suppression définitive (audit du 2026-12-11, DATA-03, DATA-05, D-326).
import { trashModule } from './trash';
import { retentionModule } from './retention';
// Dossier propre à un projet (D-485).
import { projectcopyModule } from './projectcopy';
import { projectfolderModule } from './projectfolder';
// Mode équipe (D-531).
import { teamModule } from './team';
// Modèles de projet (D-695).
import { projectTemplatesModule } from './projecttemplates';
// Modèles de page, de rapport, de sondage et de tâche (D-714).
import { workTemplatesModule } from './worktemplates';
// Versions précédentes et fichiers des modèles (D-738, D-739) : après les tables qu'il suit.
import { templatesModule } from './templates';
// Annuaire des fournisseurs (D-786).
import { suppliersModule } from './suppliers';
// Matériel et salles partagés (D-806).
import { bookingsModule } from './bookings';
import type { BackendModule } from './types';

export const BACKEND_MODULES: BackendModule[] = [
  coreModule,
  shellModule,
  backupModule,
  studioModule,
  meetingsModule,
  documentsModule,
  risksModule,
  financeModule,
  procurementModule,
  portfolioModule,
  importsModule,
  extensionsModule,
  connectorsModule,
  providersModule,
  recordingsModule,
  packsModule,
  uiModule,
  communicationsModule,
  checklistsModule,
  boardsModule,
  labelsModule,
  commentsModule,
  cardfilesModule,
  dropsModule,
  automationsModule,
  projectfileModule,
  searchModule,
  boardModelsModule,
  rulesModule,
  workcalModule,
  planningModule,
  peopleModule,
  surveysModule,
  reportsModule,
  raidModule,
  stakeholdersModule,
  qualityModule,
  changesModule,
  deliverablesModule,
  complianceModule,
  visitsModule,
  sitelogModule,
  followupsModule,
  trainingModule,
  guestsModule,
  incomeModule,
  agileModule,
  rolloutModule,
  activityModule,
  analysesModule,
  docReviewsModule,
  techLogModule,
  timesheetsModule,
  mydayModule,
  resourcesModule,
  suppliersModule,
  bookingsModule,
  mailsendModule,
  decisionsModule,
  trashModule,
  retentionModule,
  projectfolderModule,
  projectTemplatesModule,
  workTemplatesModule,
  templatesModule,
  projectcopyModule,
  networkModule,
  remindersModule,
  // Avant les automatismes, comme les réservations : l'un d'eux peut changer encore la date que le déroulé suit (D-833).
  runsheetsModule,
  whatifModule,
  flowsModule,
  formsModule,
  teamModule,
];

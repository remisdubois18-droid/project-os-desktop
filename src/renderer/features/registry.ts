/** Registre des modules d'interface (responsable : coordination). Une ligne par module. */
import { backupFeature } from './backup';
import { historyFeature } from './history';
import { meetingsFeature } from './meetings';
import { studioHomeFeature } from './studio-home';
import { studioFeature } from './studio';
import { documentsFeature } from './documents';
import { diagramsFeature } from './diagrams';
// Modèles de projet (D-695).
import { projectTemplatesFeature } from './projects/project-templates';
// Modèles de page, de rapport, de sondage et de tâche (D-714).
import { workTemplatesFeature } from './work-templates';
import { financeFeature } from './finance';
import { procurementFeature } from './procurement';
import { allRisksFeature } from './all-risks';
import { suppliersFeature } from './suppliers';
import { vatFeature } from './vat';
import { allTasksFeature } from './all-tasks';
import { portfolioFeature } from './portfolio';
import { importsFeature } from './imports';
import { extensionsFeature } from './extensions';
import { connectorsFeature } from './connectors';
import { providersFeature } from './providers';
import { recordingsFeature } from './recordings';
import { networkFeature } from './network';
// Matériel et salles partagés (D-806).
import { bookingsFeature } from './bookings';
import { vaultFeature } from './vault';
import { communicationsFeature } from './communications';
import { flowsFeature } from './flows';
import { trashFeature } from './trash';
import { sharingFeature } from './sharing';
import { workdaysFeature } from './workdays';
import { mountsFeature } from './mounts';
import { appearanceFeature } from './appearance';
import { retentionFeature } from './retention';
import { peopleFeature } from './people';
import { surveysFeature } from './surveys';
import { formsFeature } from './forms';
import { timesheetsFeature } from './timesheets';
import { resourcesFeature } from './resources';
import { reportsFeature } from './reports';
import { raidFeature } from './raid';
import { stakeholdersFeature } from './stakeholders';
import { qualityFeature } from './quality';
import { changesFeature } from './changes';
import { agileFeature } from './agile';
import { rolloutFeature } from './rollout';
import { analysesFeature } from './analyses';
import { complementsFeature } from './complements';
import { mailsendFeature } from './mailsend';
import { docReviewsFeature } from './docreviews';
// Registre unique des décisions (audit du 2026-12-11, FUN-07, D-317).
import { decisionsFeature } from './decisions';
// Mise à jour de l'application (audit du 2026-12-11, SEC-04, D-338).
import { updatesFeature } from './updates';
// Verrouillage de l'espace (audit du 21/12/2026, FDP-04, D-465).
import { lockingFeature } from './locking';
// Dossier de chaque projet (D-485).
import { projectfolderFeature } from './projectfolder';
// Suivi des livrables (D-574).
import { deliverablesFeature } from './deliverables';
import { complianceFeature } from './compliance';
import { visitsFeature } from './visits';
import { sitelogFeature } from './sitelog';
import { followupsFeature } from './followups';
import { trainingFeature } from './training';
import { guestsFeature } from './guests';
import { incomeFeature } from './income';
// Mode équipe (D-536).
import { teamFeature } from './team';
// Rappels posés par la personne (D-602).
import { remindersFeature } from './reminders';
import { everydayFeature } from './everyday';
import { runsheetsFeature } from './runsheets';
// Ajouter une tâche depuis n'importe quel logiciel (D-747).
import { quickAddFeature } from './my-work/quick-window';
import type { ReactNode } from 'react';
import type { Project } from '../../core/contracts/entities';
import type { AnalysisRenderer, CockpitCard, DocumentGenerator, FeatureModule, ItemFieldMarks, MeetingPanel, MeetingRoomGesture, MeetingTranscriber, ModulePanel, ModulePanelPlacement, OpenedByContext, ProjectDaysProps, ProjectSheetPanel, ProjectTab, StudioInsert, StudioInsertTarget, ViewAction, WelcomeAction, WorkspaceSection } from './types';

export const FEATURES: FeatureModule[] = [
  studioHomeFeature,
  studioFeature,
  meetingsFeature,
  documentsFeature,
  diagramsFeature,
  projectTemplatesFeature,
  workTemplatesFeature,
  financeFeature,
  procurementFeature,
  portfolioFeature,
  allTasksFeature,
  allRisksFeature,
  suppliersFeature,
  vatFeature,
  bookingsFeature,
  importsFeature,
  connectorsFeature,
  providersFeature,
  recordingsFeature,
  extensionsFeature,
  historyFeature,
  backupFeature,
  vaultFeature,
  networkFeature,
  communicationsFeature,
  flowsFeature,
  trashFeature,
  sharingFeature,
  workdaysFeature,
  mountsFeature,
  appearanceFeature,
  quickAddFeature,
  retentionFeature,
  peopleFeature,
  surveysFeature,
  formsFeature,
  timesheetsFeature,
  resourcesFeature,
  reportsFeature,
  raidFeature,
  stakeholdersFeature,
  qualityFeature,
  changesFeature,
  agileFeature,
  rolloutFeature,
  analysesFeature,
  complementsFeature,
  mailsendFeature,
  docReviewsFeature,
  decisionsFeature,
  updatesFeature,
  lockingFeature,
  projectfolderFeature,
  deliverablesFeature,
  complianceFeature,
  visitsFeature,
  sitelogFeature,
  followupsFeature,
  trainingFeature,
  guestsFeature,
  incomeFeature,
  teamFeature,
  remindersFeature,
  everydayFeature,
  runsheetsFeature,
];

export function workspaceSections(): WorkspaceSection[] {
  return FEATURES.flatMap((f) => f.sections ?? []).sort((a, b) => a.order - b.order);
}

export function projectTabs(): ProjectTab[] {
  return FEATURES.flatMap((f) => f.projectTabs ?? []).sort((a, b) => a.order - b.order);
}

export function cockpitCards(): CockpitCard[] {
  return FEATURES.flatMap((f) => f.cockpitCards ?? []).sort((a, b) => a.order - b.order);
}

/** Emplacements d'un module dans le brouillon de méthode du Studio (onglet « Types d’objets » ou « Workflows »). */
export function studioInserts(target: StudioInsertTarget): StudioInsert[] {
  return FEATURES.flatMap((f) => f.studioInserts ?? []).filter((i) => i.target === target).sort((a, b) => a.order - b.order);
}

/** Chantier IA-ANON : encarts des modules dans la fiche d'un élément, près de l'historique (marques d'un champ). */
export function itemFieldMarks(): ItemFieldMarks[] {
  return FEATURES.flatMap((f) => f.itemFieldMarks ?? []).sort((a, b) => a.order - b.order);
}

/** Actions des modules dans la barre des vues de la méthode (export des vues). */
export function viewActions(): ViewAction[] {
  return FEATURES.flatMap((f) => f.viewActions ?? []).sort((a, b) => a.order - b.order);
}

/** Partage d'un projet, dans l'en-tête de sa page (D-1363) ; rien si aucun module ne le montre. */
export function projectSharing(project: Project): ReactNode {
  return FEATURES.find((f) => f.projectSharing)?.projectSharing?.(project) ?? null;
}

/** Qui d'autre a ouvert cet élément (D-1205) ; rien quand aucun module ne le sait. */
export function openedBy(ctx: OpenedByContext): ReactNode {
  return FEATURES.find((f) => f.openedBy)?.openedBy?.(ctx) ?? null;
}

/** Panneaux des modules dans l'écran d'une réunion (enregistrement). */
export function meetingPanels(): MeetingPanel[] {
  return FEATURES.flatMap((f) => f.meetingPanels ?? []).sort((a, b) => a.order - b.order);
}

/** Panneaux des modules d'un emplacement : écran d'un projet ou accueil de l'espace (`ui.panel` des extensions, P3-7). */
export function modulePanels(placement: ModulePanelPlacement): ModulePanel[] {
  return FEATURES.flatMap((f) => f.modulePanels ?? []).filter((p) => p.placements.includes(placement)).sort((a, b) => a.order - b.order);
}

/** D-274 : fenêtre de génération d'un document fournie par un module (la première ; `null` sans fournisseur). */
export function analysisRenderer(): AnalysisRenderer | undefined {
  return FEATURES.find((f) => f.renderAnalysis)?.renderAnalysis;
}

export function documentGenerator(): DocumentGenerator | null {
  return FEATURES.find((f) => f.documentGenerator)?.documentGenerator ?? null;
}

/** Geste d'un autre module sur chaque matériel des achats (D-782). Les modules ne changent pas en cours de route : l'ordre des hooks est stable. */
export function useEquipmentGesture(): ReturnType<NonNullable<FeatureModule['equipmentGesture']>> {
  const hook = FEATURES.find((f) => f.equipmentGesture)?.equipmentGesture;
  return hook ? hook() : () => null;
}

/** Salle réservée dès la planification d'une réunion (D-1070). */
export function meetingRoomGesture(): MeetingRoomGesture | null {
  return FEATURES.find((f) => f.meetingRoom)?.meetingRoom ?? null;
}

/** Fenêtre des jours de travail propres à un projet (D-1367). */
export function projectDaysWindow(props: ProjectDaysProps): ReactNode {
  return FEATURES.find((f) => f.projectDays)?.projectDays?.(props) ?? null;
}

/** Éditeur de modèle de page du module des documents (D-736). */
export function pageTemplateEditor(): FeatureModule['pageTemplateEditor'] | null {
  return FEATURES.find((f) => f.pageTemplateEditor)?.pageTemplateEditor ?? null;
}

/** Actions des modules sur l'accueil sans espace ouvert (pré-câblage P-2). */
export function welcomeActions(): WelcomeAction[] {
  return FEATURES.flatMap((f) => f.welcomeActions ?? []).sort((a, b) => a.order - b.order);
}

/** Mandat D-288, r2-source (RD-3a) : transcription par le moteur du poste fournie par un module (la première ; `null` sans fournisseur). */
export function meetingTranscriber(): MeetingTranscriber | null {
  return FEATURES.find((f) => f.meetingTranscriber)?.meetingTranscriber ?? null;
}

/** Mandat D-288, r3-avant (RD-1b) : encarts des modules dans le bloc « Avant la séance » d'une réunion. */
export function meetingPreparationPanels(): MeetingPanel[] {
  return FEATURES.flatMap((f) => f.meetingPreparationPanels ?? []).sort((a, b) => a.order - b.order);
}

/** Mandat D-288, s36a2 (S36-a) : encarts des modules dans la fiche du projet, avant « Clôturer ». */
export function projectSheetPanels(): ProjectSheetPanel[] {
  return FEATURES.flatMap((f) => f.projectSheetPanels ?? []).sort((a, b) => a.order - b.order);
}

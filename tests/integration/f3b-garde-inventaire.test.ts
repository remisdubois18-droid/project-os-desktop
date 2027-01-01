/**
 * F3B — inventaire fermé des écritures (étape 3, R1). Chaque méthode d'écriture d'API (toute méthode hors de la liste figée des lectures `f3b-lectures.ts`,
 * hors méthodes du poste et hors celles qui n'écrivent que le poste) est classée dans UNE des quatre listes ci-dessous ; une
 * méthode nouvelle non classée FAIT ÉCHOUER l'essai (même rôle que `recovery-fields-inventory`).
 *
 *   PROBES      : écriture réelle essayée ici — refusée sans accord (rien d'écrit), passée avec accord ;
 *   TESTED_IN   : essayée réellement dans un autre fichier d'essai nommé ;
 *   BY_SERVICE  : passe par `assertWritable` ou `assertLentConfirmed` dans le service du module : **essai statique de balayage**
 *                 (on lit les sources du module, on n'exécute pas l'écriture) — déclaré comme tel ; la restitution le dit ;
 *   EXCEPTIONS  : liste fermée, chacune avec sa raison écrite.
 *
 * Limite écrite : le balayage statique prouve qu'un appel du garde existe dans le module, pas que CHAQUE méthode listée en
 * BY_SERVICE l'atteint. Écrit dans la même passe que le garde (aucun constat rouge préalable).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';
import { READ_METHODS } from './f3b-lectures';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const REASON = 'lent_confirmation_required';

type Probe = (k: RelayKit) => Promise<unknown>;
const P = (k: RelayKit): string => k.seed.projectId;
const rev = async (k: RelayKit, id: string): Promise<number> => (await call(k.paul.app, 'items.get', { id })).rev;

const PROBES: Record<string, Probe> = {
  'items.update': async (k) => call(k.paul.app, 'items.update', { id: k.seed.items.a1, rev: await rev(k, k.seed.items.a1), title: 'Sonde' }),
  'items.create': (k) => call(k.paul.app, 'items.create', { projectId: P(k), typeKey: 'action', title: 'Sonde', fields: {} }),
  'items.delete': async (k) => call(k.paul.app, 'items.delete', { id: k.seed.items.a2, rev: await rev(k, k.seed.items.a2) }),
  'items.restore': async (k) => call(k.paul.app, 'items.restore', { id: k.seed.items.doomed, rev: await rev(k, k.seed.items.doomed) }),
  'projects.update': async (k) => call(k.paul.app, 'projects.update', { id: P(k), rev: (await call(k.paul.app, 'projects.get', { id: P(k) })).project.rev, name: 'Sonde' }),
  'projects.delete': async (k) => call(k.paul.app, 'projects.delete', { id: P(k), rev: (await call(k.paul.app, 'projects.get', { id: P(k) })).project.rev }),
  'projects.close': async (k) => call(k.paul.app, 'projects.close', { id: P(k), rev: (await call(k.paul.app, 'projects.get', { id: P(k) })).project.rev, kind: 'derogation', comment: 'Bilan' }),
  'links.create': (k) => call(k.paul.app, 'links.create', { projectId: P(k), fromId: k.seed.items.a1, toId: k.seed.items.decision, kind: 'depends_on' }),
  'proposals.create': (k) => call(k.paul.app, 'proposals.create', { projectId: P(k), sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Sonde' } }),
  'checklist.add': (k) => call(k.paul.app, 'checklist.add', { itemId: k.seed.items.a1, text: 'Sonde' }),
  'checklist.addList': (k) => call(k.paul.app, 'checklist.addList', { itemId: k.seed.items.a1, title: 'Sonde' }),
  'comment.add': (k) => call(k.paul.app, 'comment.add', { itemId: k.seed.items.a1, text: 'Sonde' }),
  'label.create': (k) => call(k.paul.app, 'label.create', { projectId: P(k), name: 'Sonde', color: 'bleu' }),
  'board.createColumn': (k) => call(k.paul.app, 'board.createColumn', { projectId: P(k), viewKey: 'kanban', label: 'Sonde', rank: 'zz' }),
  'rule.create': (k) => call(k.paul.app, 'rule.create', { projectId: P(k), viewKey: 'kanban', spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } }),
  'flow.save': (k) => call(k.paul.app, 'flow.save', { projectId: P(k), name: 'Sonde', spec: { typeKey: 'action', when: { kind: 'created' }, only: [], then: [{ kind: 'comment', text: 'Sonde' }] } }),
  'automation.saveButton': (k) => call(k.paul.app, 'automation.saveButton', { projectId: P(k), viewKey: 'kanban', scope: 'card', title: 'Sonde', spec: { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] } }),
  'assistantSettings.setProjectRules': (k) => call(k.paul.app, 'assistantSettings.setProjectRules', { projectId: P(k), onlineForbidden: true, alwaysPreview: false, words: ['Sonde'] }),
  'communications.create': (k) => call(k.paul.app, 'communications.create', { projectId: P(k), title: 'Sonde', subject: 'Sonde', body: 'Sonde' }),
  'meetings.addAgendaPoint': (k) => call(k.paul.app, 'meetings.addAgendaPoint', { meetingId: k.seed.items.meeting, title: 'Sonde' }),
};

/** Sondes dont l'écriture est ensuite jugée par des règles métier propres (la clôture exige ses jalons). */
const RULES_BLOCK = new Set(['projects.close']);

const TESTED_IN: Record<string, string> = {
  'projects.restore': 'f3-gardes-usage.test.ts (restauration d’un projet prêté, geste d’accord compris)',
  'projects.reopen': 'f3b-garde-api.test.ts (réouverture : même fonction `setStatus` que la clôture, balayage ci-dessous)',
  'drop.place': 'd930-fichiers-glisses.test.ts (projet clôturé refusé, rien d’écrit ; remet le fichier à la méthode de l’endroit choisi, qui porte le garde)',
  'people.fillProfile': 'd728-profils.test.ts (projet clôturé refusé, rien de changé ; `assertWritable` avant toute écriture)',
};

/** Modules dont le service appelle le garde : les sources du dossier doivent contenir un appel. */
const MODULE_DIR: Record<string, string> = {
  procurement: 'src/backend/modules/procurement',
  core: 'src/backend/modules/core', bookings: 'src/backend/modules/bookings', meetings: 'src/backend/modules/meetings', documents: 'src/backend/modules/documents', finance: 'src/backend/modules/finance',
  imports: 'src/backend/modules/imports', connectors: 'src/backend/modules/connectors', providers: 'src/backend/modules/providers', recordings: 'src/backend/modules/recordings',
  communications: 'src/backend/modules/communications', checklist: 'src/backend/modules/checklists', board: 'src/backend/modules/boards', label: 'src/backend/modules/labels',
  comment: 'src/backend/modules/comments', cardfile: 'src/backend/modules/cardfiles', automation: 'src/backend/modules/automations', rule: 'src/backend/modules/rules', flow: 'src/backend/modules/flows',
};
const BY_SERVICE: Record<string, string[]> = {
  core: ['projects.archive', 'projects.unarchive', 'baselines.capture', 'phases.decide', 'phases.plan', 'phases.createExpected', 'phases.assignRole', 'items.transition', 'items.reorder', 'links.delete', 'proposals.accept', 'proposals.reject'],
  procurement: ['procurement.confirmAmount'],
  bookings: ['bookings.save', 'bookings.saveSeries', 'bookings.cancel', 'bookings.cancelSeries'],
  meetings: ['meetings.schedule', 'meetings.setAccess', 'meetings.setMeetingType', 'meetings.updateNotes', 'meetings.updateBriefing', 'meetings.updateAgendaPoint', 'meetings.moveAgendaPoint', 'meetings.reorderAgenda', 'meetings.carryOver', 'meetings.repeat', 'meetings.updateFollowing', 'meetings.removeFollowing', 'meetings.removeAgendaPoint', 'meetings.addParticipant', 'meetings.updateParticipant', 'meetings.removeParticipant', 'meetings.addAttachment', 'meetings.removeAttachment', 'meetings.createProposal', 'meetings.acceptProposal', 'meetings.rejectProposal', 'meetings.generateMinutes', 'meetings.saveMinutesDraft', 'meetings.publishMinutes'],
  documents: ['documents.generate', 'documents.fillExpected', 'documents.generateMerged', 'documents.importFile', 'documents.importVersion', 'documents.setArchived', 'documents.applyDivergence', 'documents.addFromLibrary', 'documents.copyTemplate', 'documents.associateTemplate', 'documents.dissociateTemplate', 'documents.setDeliverableTemplate'],
  imports: ['imports.execute', 'imports.executeBoard', 'imports.revert', 'imports.recordDocuments', 'imports.mappings.save', 'imports.mappings.delete'],
  connectors: ['connectors.apply', 'connectors.run', 'connectors.mailPropose', 'connectors.mailSend'],
  providers: ['providers.run'],
  recordings: ['recordings.extractActions'],
  communications: ['communications.copyStandard', 'communications.copyTemplate', 'communications.update', 'communications.archive'],
  checklist: ['checklist.toggle', 'checklist.rename', 'checklist.remove', 'checklist.move', 'checklist.renameList', 'checklist.removeList', 'checklist.moveList', 'checklist.setDetails', 'checklist.markConverted'],
  board: ['board.createColumns', 'board.addStatusColumns', 'board.updateColumn', 'board.removeColumn', 'board.placeCard', 'board.setDisplay', 'board.resetDisplay', 'board.setLimit', 'board.setDone', 'board.archiveCards', 'board.restoreCards', 'board.archiveColumn', 'board.restoreColumn', 'board.archiveColumnCards', 'board.setIntakeColumn', 'board.moveAllCards', 'board.moveCards', 'board.sortColumn', 'board.copyColumn', 'board.saveTemplate', 'board.archiveTemplate', 'board.restoreTemplate', 'board.setStatusChoice', 'board.setColumnLook', 'board.setCover', 'board.saveView', 'board.removeView', 'board.setDefaultView', 'board.addBoard', 'board.updateBoard', 'board.retireBoard', 'board.restoreBoard'],
  label: ['label.update', 'label.remove', 'label.attach', 'label.detach', 'label.setOnCards'],
  comment: ['comment.edit', 'comment.remove', 'comment.settle'],
  cardfile: ['cardfile.add', 'cardfile.remove'],
  rule: ['rule.update', 'rule.archive', 'rule.restore', 'rule.begin', 'rule.finish', 'rule.skip', 'rule.setCap', 'rule.claimFired'],
  flow: ['flow.preview', 'flow.setEnabled', 'flow.remove', 'flow.restore', 'flow.takeOver'],
  automation: ['automation.archiveButton', 'automation.restoreButton', 'automation.setPaused', 'automation.beginRun', 'automation.finishRun', 'automation.markUndone', 'automation.setDueRepeat', 'automation.saveRepeat', 'automation.archiveRepeat', 'automation.restoreRepeat'],
};

// CONN-M365 (2026-11-18, ajout seul) : envois par Microsoft 365 — la trace d'envoi entre dans l'historique du projet ; le service
// (`connectors/microsoft/service.ts`, `deliver`) passe par `assertWritable` avant tout envoi (balayage statique, comme `connectors.mailSend`).
BY_SERVICE.connectors!.push('connectors.m365InviteSend', 'connectors.m365MailSend');
// D-358 (ajout seul) : dépôt d'un document dans OneDrive ou SharePoint (résumé dans l'historique du projet) et reprise de tâches
// Planner comme actions — `microsoft/service-suite.ts` passe par `assertWritable` avant tout envoi ou toute création (essais réels :
// `conn-m365-suite.test.ts`).
BY_SERVICE.connectors!.push('connectors.m365DepositSend', 'connectors.m365PlannerImport');
// D-588 (ajout seul) : relier un canal et reprendre une pièce reçue comme document passent par `assertWritable` (`channels/service.ts`,
// `mail/inbox.ts`).
BY_SERVICE.connectors!.push('connectors.channelCreate', 'connectors.mailFileImport');

// D-587 (ajout seul) : dépôt dans Google Drive ou un dossier WebDAV — `storage/service.ts` passe par `assertWritable` avant
// tout échange (essai : `conn-storage-webdav.test.ts`, « projet clos »).
BY_SERVICE.connectors!.push('connectors.storageDepositSend');

// D-586 (ajout seul) : agenda dans les deux sens — `agenda/service.ts` passe par `assertWritable` avant tout changement.
BY_SERVICE.connectors!.push('connectors.agendaCreate', 'connectors.agendaUpdate', 'connectors.agendaApply');

// D-589 (ajout seul) : renvoi vers l'outil — `writeback/settings.ts` (`save`, `ready`) passe par `assertWritable` avant tout envoi.
BY_SERVICE.connectors!.push('connectors.writebackSet', 'connectors.writebackPrepare', 'connectors.writebackApply');

// Formulaires à remplir sans Project OS (D-702) : toute écriture passe par `writable`, donc par `assertWritable`, dès qu'il y a un projet.
MODULE_DIR.form = 'src/backend/modules/forms';
BY_SERVICE.form = ['form.save', 'form.remove', 'form.restore', 'form.exportFile', 'form.acceptResponse'];
// D-1131 (ajout seul) : import des notes d'une visite — `visits/service.ts` passe par `assertWritable` avant toute écriture.
MODULE_DIR.visits = 'src/backend/modules/visits';
BY_SERVICE.visits = ['visits.importNotes', 'visits.keepTwins'];
// D-1561 (ajout seul) : import du journal rempli sur un téléphone — `sitelog/service.ts` passe par `assertWritable` avant toute écriture.
MODULE_DIR.sitelog = 'src/backend/modules/sitelog';
BY_SERVICE.sitelog = ['sitelog.importNotes', 'sitelog.keepTwins'];
// D-1406 (ajout seul) : import des arrivées d'un événement — `guests/service.ts` passe par `assertWritable` avant toute écriture.
MODULE_DIR.guests = 'src/backend/modules/guests';
BY_SERVICE.guests = ['guests.importArrivals', 'guests.keepTwins'];
// SONDAGES (ajout seul) : sondages d'un projet — chaque écriture du service (`surveys/service.ts`) passe par `assertWritable`
// (`writableProject`), bulletin anonyme compris (classé « propre au poste », donc sauté ici ; essai propre du projet prêté).
MODULE_DIR.survey = 'src/backend/modules/surveys';
BY_SERVICE.survey = ['survey.create', 'survey.update', 'survey.copy', 'survey.open', 'survey.close', 'survey.remove', 'survey.answer', 'survey.removeResponse', 'survey.importResponse'];

// SCHEMAS (ajout seul) : créer un schéma et en enregistrer une version — le service (`documents/service.ts`, `createDiagram` et
// `saveDiagramVersion`) passe par `assertWritable` / `assertDocWritable` avant toute écriture, comme `importFile` et `importVersion`.
BY_SERVICE.documents!.push('documents.createDiagram', 'documents.saveDiagramVersion', 'documents.saveNativeVersion', 'documents.createPage');

// D-591 (ajout seul) : classement en dossiers — chaque geste (`documents/shelves.ts`) passe par `assertWritable`.
BY_SERVICE.documents!.push('documents.createShelf', 'documents.updateShelf', 'documents.removeShelf', 'documents.shelve');

// D-538 (ajout seul) : garder la version en cours devant une version faite en même temps — `service-versions.ts` passe par `assertDocWritable`.
BY_SERVICE.documents!.push('documents.keepCurrentVersion');

// D-881 (ajout seul) : reprendre une version gardée — `documents/service.ts` passe par `assertDocWritable`.
BY_SERVICE.documents!.push('documents.resumeVersion');

// D-1083 (ajout seul) : montrer un document dans tous les projets — `documents/service.ts` passe par `assertWritable`.
BY_SERVICE.documents!.push('documents.setCommon');

// BAO-7 (2026-11-19, D-259, ajout seul) : points d'avancement — le service (`reports/service.ts`) passe par `assertWritable` avant
// toute écriture (création, mise à jour de la météo, suppression).
MODULE_DIR.report = 'src/backend/modules/reports';
BY_SERVICE.report = ['report.create', 'report.update', 'report.remove'];

// BAO-22 (ajout seul, D-259) : analyses d'un projet — chaque écriture du service (`analyses/service.ts`) passe par `assertWritable`.
MODULE_DIR.analysis = 'src/backend/modules/analyses';
BY_SERVICE.analysis = ['analysis.create', 'analysis.update', 'analysis.archive', 'analysis.restore'];

// D-1050 (ajout seul) : études du planning — chaque écriture de `whatif/service.ts` passe par `assertWritable`.
MODULE_DIR.study = 'src/backend/modules/whatif';
BY_SERVICE.study = ['study.create', 'study.update', 'study.remove'];
// D-789 (ajout seul) : déroulés heure par heure — chaque écriture de `runsheets/service.ts` passe par `assertWritable` (`act`, `insert`, `remove`).
MODULE_DIR.runsheet = 'src/backend/modules/runsheets';
BY_SERVICE.runsheet = [
  'runsheet.create', 'runsheet.update', 'runsheet.remove', 'runsheet.duplicate', 'runsheet.addStep', 'runsheet.updateStep', 'runsheet.removeStep', 'runsheet.shift', 'runsheet.start',
  'runsheet.startStep', 'runsheet.endStep', 'runsheet.skipStep', 'runsheet.reopenStep', 'runsheet.correctStep', 'runsheet.decide', 'runsheet.goBack', 'runsheet.close', 'runsheet.reopen',
];

// D-1367 (ajout seul) : jours de travail propres à un projet, `WorkcalService.setProject`.
MODULE_DIR.workcal = 'src/backend/modules/workcal';
BY_SERVICE.workcal = ['workcal.setProject'];

// CORBEILLE-PURGE (D-326, ajout seul) : restauration et suppression définitive depuis la corbeille commune — `trash/purge.ts` passe par
// `assertWritable` avant toute suppression définitive ; `trash.restore` délègue aux restaurations des modules (`restoreReport`,
// `restoreSurvey`), qui passent par `assertWritable` (balayages de `reports` et `surveys` ci-dessus).
MODULE_DIR.trash = 'src/backend/modules/trash';
BY_SERVICE.trash = ['trash.restore', 'trash.purge', 'trash.empty'];
// D-379 (ajout seul) : effacement définitif d'un projet supprimé — `trash/purge-project.ts` appelle `assertLentConfirmed` avant tout effacement.
BY_SERVICE.trash.push('trash.purgeProject');

// GANTT-LIENS (ajout seul) : `links.update` contrôle `assertWritable` dans le service (`core/links.ts`).
BY_SERVICE.core!.push('links.update');

// BAO-2 (ajout seul) : `items.setParent` passe par `assertWritable` dans le service (`ItemService.setParent`).
BY_SERVICE.core!.push('items.setParent');
// D-605 (ajout seul) : `items.undoTransition` passe par `assertWritable` dans le service (`ItemService.undoTransition`).
BY_SERVICE.core!.push('items.undoTransition');

// D-333 (ajout seul) : `items.setProgress` passe par `assertWritable` dans le service (`ItemService.setProgress`).
BY_SERVICE.core!.push('items.setProgress');
// D-555 (ajout seul) : `items.setScheduling` passe par `assertWritable` dans le service (`ItemService.setScheduling`).
BY_SERVICE.core!.push('items.setScheduling');
// D-945 (ajout seul) : `items.setPlanPlace` passe par `assertWritable` dans le service.
BY_SERVICE.core!.push('items.setPlanPlace');

// D-537 (ajout seul) : choisir entre deux saisies et refaire une saisie refusée (`team/review/service.ts`) passent par `assertWritable` ; « C'est vu »
// n'écrit au Journal du projet qu'après le même contrôle.
MODULE_DIR.team = 'src/backend/modules/team/review';
BY_SERVICE.team = ['team.settleReview', 'team.readReview', 'team.proposeAgain'];

const LIBRARY = 'bibliothèque de méthodes du poste : aucun projet n’est écrit';
const EXCEPTIONS: Record<string, string> = {
  ...Object.fromEntries(['methods.createDraft', 'methods.updateDraft', 'methods.deleteDraft', 'methods.archiveDraft', 'methods.restoreDraft', 'methods.publish', 'methods.deprecate', 'methods.reinstate', 'methods.importDefinition'].map((m) => [m, LIBRARY])),
  'projects.create': 'crée un projet neuf : aucun relais ne peut exister pour lui',
  'studio.importPack': 'importe un paquet de méthode dans la bibliothèque : aucun projet n’est écrit',
  'packs.create': 'paquet de méthode : aucun projet n’est écrit',
  'packs.import': 'paquet de méthode : aucun projet n’est écrit',
  'resources.setCapacity': 'capacité d’une personne (fiche de la liste, propre au poste), pas d’une ligne de projet',
  // RCI-02 (audit du 21/12/2026) : erreur d'affichage notée au journal technique du poste, hors de l'espace.
  'techlog.note': 'journal technique du poste (hors de l’espace) : aucune ligne de l’espace ni de projet',
  'workcal.setTeam': 'jours de travail de l’équipe (espace), pas d’une ligne de projet',
  'workcal.setPerson': 'jours de travail d’une personne (espace), pas d’une ligne de projet',
  'workcal.newsSeen': 'avis lu sur cet ordinateur (réglage de l’espace), aucune ligne de projet',
  // BAO-27 (D-259) : demandes d'absence, propres au poste.
  'documents.importTemplate': 'modèles de documents de l’espace (bibliothèque), pas d’un projet',
  'documents.updateTemplate': 'modèles de documents de l’espace (bibliothèque), pas d’un projet',
  'documents.createTemplate': 'modèles de documents de l’espace (D-622), pas d’un projet',
  'documents.saveTemplateContent': 'modèles de documents de l’espace (D-622), pas d’un projet',
  'documents.applyCharter': 'modèles de documents de l’espace (D-691), pas d’un projet',
  'communications.createTemplate': 'modèles de messages de l’espace (D-624), pas d’un projet',
  'communications.updateTemplate': 'modèles de messages de l’espace (D-624), pas d’un projet',
  'communications.archiveTemplate': 'modèles de messages de l’espace (D-624), pas d’un projet',
  'communications.shareTemplate': 'modèles de messages de l’espace (D-660), pas d’un projet',
  'documents.createDiagramTemplate': 'modèles de schémas de l’espace (D-687), pas d’un projet',
  'documents.updateDiagramTemplate': 'modèles de schémas de l’espace (D-687), pas d’un projet',
  'documents.archiveDiagramTemplate': 'modèles de schémas de l’espace (D-687), pas d’un projet',
  'documents.shareDiagramTemplate': 'modèles de schémas de l’espace (D-687), pas d’un projet',
  'documents.saveCharter': 'charte de l’espace (D-690), pas d’un projet',
  'documents.removeCharter': 'charte de l’espace (D-690), pas d’un projet',
  'projecttemplate.create': 'modèles de projet de l’espace (D-695), pas d’un projet',
  'projecttemplate.update': 'modèles de projet de l’espace (D-695), pas d’un projet',
  'projecttemplate.archive': 'modèles de projet de l’espace (D-695), pas d’un projet',
  'projecttemplate.share': 'modèles de projet de l’espace (D-695), pas d’un projet',
  'worktemplate.create': 'modèles de page, de rapport, de sondage et de tâche de l’espace (D-714), pas d’un projet',
  'worktemplate.update': 'modèles de page, de rapport, de sondage et de tâche de l’espace (D-714), pas d’un projet',
  'worktemplate.archive': 'modèles de page, de rapport, de sondage et de tâche de l’espace (D-714), pas d’un projet',
  'worktemplate.share': 'modèles de page, de rapport, de sondage et de tâche de l’espace (D-714), pas d’un projet',
  'template.forgetVersions': 'versions précédentes d’un modèle, gardées sur ce poste (D-738), pas d’un projet',
  'documents.setBindings': 'modèles de documents de l’espace (bibliothèque), pas d’un projet',
  'documents.importTemplateVersion': 'modèles de documents de l’espace (bibliothèque), pas d’un projet',
  'documents.publishTemplateVersion': 'modèles de documents de l’espace (bibliothèque), pas d’un projet',
  'documents.discardTemplateDraft': 'modèles de documents de l’espace (bibliothèque), pas d’un projet',
  'documents.syncExternal': 'écriture de fond de version de document (`syncOne`) : fichier non attribué, Demande 3 de la fiche F3B ; limite écrite',
  'documents.setFolder': 'réglage du poste (Dossier des documents), pas une ligne de projet',
  'cardfile.setPhotoPlace': 'réglage du poste (lieu des photos jointes, D-1430), pas une ligne de projet',
  'projects.migrate': 'écriture de fond de version de méthode (`project-migration.ts`, fichier non attribué) : Demande 3 de la fiche F3B ; limite écrite',
  'projects.addSpaces': 'ajout d’un espace (D-783) : prépare la méthode puis passe par `projects.migrate`, même classement et mêmes refus',
  'projects.addField': 'ajout d’un champ depuis un projet (D-915) : même chemin que `projects.addSpaces`, même classement et mêmes refus',
  'projects.resolveLeftBehind': 'écriture de fond de version de méthode (SM-26, `project-migration.ts`) : même classement que `projects.migrate` (garde de copie rendue, droit « Projets », refus sans jeton)',
  'projects.revertMigration': 'écriture de fond de version de méthode (`project-migration.ts`, fichier non attribué) : Demande 3 de la fiche F3B ; limite écrite',
  ...Object.fromEntries(['extensions.install', 'extensions.disable', 'extensions.enable', 'extensions.uninstall', 'extensions.create', 'extensions.setPolicy'].map((m) => [m, 'gestion des extensions du poste, aucun projet'])),
  'extensions.run': 'opération de service : ses écritures passent par les services (garde au service, refus sans jeton)',
  'extensions.panelAction': 'opération de service : ses écritures passent par les services (garde au service, refus sans jeton)',
  ...Object.fromEntries(['connectors.mailCreate', 'connectors.mailArchive', 'connectors.mailTest', 'connectors.mailMessages', 'connectors.mailPreviewSend', 'connectors.mailTestSend', 'connectors.mailConnect', 'connectors.mailDisconnect', 'connectors.mailSetFolder'].map((m) => [m, 'connexion de messagerie du poste, aucune ligne de projet'])),
  ...Object.fromEntries(['connectors.channelSetAddress', 'connectors.channelArchive', 'connectors.channelSend', 'connectors.channelAutoPreview', 'connectors.channelAutoStart', 'connectors.channelAutoStop', 'connectors.channelAutoFlush'].map((m) => [m, 'canal de discussion du poste (D-588) : table propre au poste, aucune ligne de projet'])),
  ...Object.fromEntries(['ui.setPreferences', 'ui.resetPreferences'].map((m) => [m, 'préférences d’affichage, aucune ligne de projet'])),
  ...Object.fromEntries(['ui.keepUnsaved', 'ui.claimUnsaved', 'ui.discardUnsaved'].map((m) => [m, 'saisie mise à l’abri avant le verrouillage (FDP-04), table propre au poste, aucune ligne de projet'])),
  ...Object.fromEntries(['ui.keepDraft', 'ui.discardDraft'].map((m) => [m, 'brouillon gardé pendant l’écriture, table propre au poste, aucune ligne de projet'])),
};

// BAO-17 (ajout seul, D-259) : priorités du portefeuille — la note d'un projet passe par `assertWritable` (balayage statique du
// module) ; les critères sont une ressource de l'espace, comme la capacité partagée.
MODULE_DIR.portfolio = 'src/backend/modules/portfolio';
BY_SERVICE.portfolio = ['portfolio.setScore'];
// Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08, ajout seul) : rattacher une demande à son projet passe par `assertWritable` ; classer un
// projet et enregistrer un arbitrage écrivent à l'historique du projet et passent par `assertLentConfirmed` (balayage statique de
// `demand.ts`, essai réel : `demandes-programmes-arbitrages.test.ts`). Demandes et programmes sont des ressources de l'espace.
BY_SERVICE.portfolio.push('portfolio.convertRequest', 'portfolio.classifyProject', 'portfolio.recordArbitration');
for (const m of ['portfolio.createRequest', 'portfolio.updateRequest', 'portfolio.setRequestScore', 'portfolio.decideRequest', 'portfolio.reopenRequest', 'portfolio.startQualification'])
  EXCEPTIONS[m] = 'demande reçue avant tout projet (ressource de l’espace), pas une ligne de projet';
for (const m of ['portfolio.saveSelection', 'portfolio.archiveSelection']) EXCEPTIONS[m] = 'essai de choix selon le budget (ressource de l’Espace de travail), aucun projet écrit';
for (const m of ['portfolio.saveReport', 'portfolio.archiveReport']) EXCEPTIONS[m] = 'rapport sur tous les projets (ressource de l’Espace de travail), aucun projet écrit';
for (const m of ['portfolio.saveGoal', 'portfolio.measureGoal', 'portfolio.recordGain', 'portfolio.archiveGoal']) EXCEPTIONS[m] = 'objectif du portefeuille (ressource de l’Espace de travail), aucun projet écrit';
for (const m of ['portfolio.saveFreeze', 'portfolio.removeFreeze', 'portfolio.setReleaseTypes']) EXCEPTIONS[m] = 'période sans mise en production et réglage des types comptés (ressources de l’Espace de travail), aucun projet écrit';
for (const m of ['portfolio.saveProgram', 'portfolio.archiveProgram']) EXCEPTIONS[m] = 'programme du portefeuille (ressource de l’espace), pas une ligne de projet';
EXCEPTIONS['portfolio.saveCriterion'] = 'critère de priorité du portefeuille (ressource de l’espace), pas une ligne de projet';
EXCEPTIONS['portfolio.archiveCriterion'] = 'critère de priorité du portefeuille (ressource de l’espace), pas une ligne de projet';

// D-586 : arrêt de l'envoi vers un agenda.
for (const m of ['connectors.healthCheck', 'connectors.healthWatch', 'connectors.healthSetEnd', 'connectors.healthSeen']) EXCEPTIONS[m] = 'état d’une connexion (D-1020, D-1023) : table propre au poste, aucune ligne de projet';
EXCEPTIONS['connectors.agendaStop'] = 'arrêt d’une mise à jour en cours : aucune ligne écrite, l’application arrêtée est déjà gardée';

// BAO-9 (ajout seul, relance D-264/D-265, R-2) : phrase d'envoi du compte rendu — celle du projet passe par `assertWritable` dans
// le service (`mailsend/service.ts`, balayage statique ; essai réel du projet clos : `bao9-phrase-droits`) ; celle de l'espace
// est un réglage de l'espace, pas une ligne de projet.
MODULE_DIR.mailsend = 'src/backend/modules/mailsend';
BY_SERVICE.mailsend = ['mailsend.setProjectPhrase'];
EXCEPTIONS['mailsend.setWorkspacePhrase'] = 'phrase d’envoi du compte rendu de l’espace (réglage de l’espace), pas une ligne de projet';
// Lot atomique de l'écran (DATA-01, D-314) : ouvre, valide ou annule une transaction ; chaque appel du lot passe par son propre garde.
for (const m of ['batch.begin', 'batch.commit', 'batch.abort']) EXCEPTIONS[m] = 'lot atomique de l’écran : aucune ligne écrite par lui-même, chaque appel du lot est gardé';
// D-334 : modèle de transcription rangé dans le dossier des réglages du poste (jamais l'espace ni un projet) ; essais réels :
// `tests/integration/d334-modele-poste.test.ts`.
for (const m of ['providers.localModelDownload', 'providers.localModelImport', 'providers.localModelCancel'])
  EXCEPTIONS[m] = 'modèle de transcription du poste (dossier des réglages du poste) : aucune ligne de l’espace ni de projet';

// BAO-21 (ajout seul, étape 3, D-274) : circuit de visa d'un document — chaque écriture passe par `assertWritable` dans le service
// (`docreviews/service.ts`, `writable`, balayage statique).
MODULE_DIR.docReview = 'src/backend/modules/docreviews';
BY_SERVICE.docReview = ['docReview.open', 'docReview.changeVisa', 'docReview.inscribeVisa', 'docReview.giveVisa', 'docReview.close', 'docReview.withdraw', 'docReview.renew'];

/**
 * Méthodes d'écriture sans effet sur une ligne de projet transmise : jusqu'à D-313 (retrait du travail en équipe), elles étaient
 * classées « no-replicated-effect » par la liste des champs saisis de la synchronisation (`sync/recovery-fields.ts`, retirée) ;
 * la liste en est figée ici pour que l'inventaire reste fermé (une méthode nouvelle non classée fait toujours échouer l'essai).
 */
const NO_PROJECT_EFFECT: ReadonlySet<string> = new Set([
  'meetings.savePrivateNotes',
  // SAP-01 (audit du 21/12/2026) : copie de secours d'une saisie, table propre au poste, aucune ligne de projet transmise.
  'meetings.saveRecovery',
  'meetings.restoreAttachmentFile',
  'meetings.setMinutesMode',
  'meetings.setSpokenMark',
  'meetings.logSession',
  'extensions.grant',
  'extensions.revoke',
  'extensions.stop',
  'connectors.create',
  'connectors.update',
  'connectors.archive',
  'connectors.setSecret',
  'connectors.clearSecret',
  'connectors.testRemote',
  'connectors.setPolicy',
  'connectors.rekeyLinks',
  'connectors.mailSetSecret',
  'connectors.m365Create',
  'connectors.m365Archive',
  'connectors.m365Connect',
  'connectors.m365Disconnect',
  'connectors.m365Test',
  'connectors.m365Agenda',
  'connectors.m365InvitePreview',
  'connectors.m365MailPreview',
  // D-358 : aperçus (dépôt, tâches Planner) sans écriture ; reprise d'un fichier écrite hors de l'espace, sur ce poste.
  'connectors.m365DepositPreview',
  'connectors.m365PlannerPreview',
  'connectors.m365Fetch',
  // D-587 : vie des comptes de ce poste, relevé et aperçu sans écriture dans un projet, reprise hors de l'espace.
  // D-586 et D-585 : mot de passe au coffre, liaison du poste détachée, connexion par la page de l'outil ; aucune ligne de projet.
  'connectors.agendaSetSecret',
  'connectors.agendaArchive',
  'connectors.toolConnect',
  'connectors.toolDisconnect',
  'connectors.googleCreate',
  'connectors.googleSetSecret',
  'connectors.googleArchive',
  'connectors.googleConnect',
  'connectors.googleDisconnect',
  'connectors.googleTest',
  'connectors.googleAgenda',
  'connectors.storageCreate',
  'connectors.storageSetSecret',
  'connectors.storageArchive',
  'connectors.storageTest',
  'connectors.storageDepositPreview',
  'connectors.storageFetch',
  'providers.create',
  'providers.update',
  'providers.archive',
  'providers.setKey',
  'providers.connectKey',
  'providers.chooseModel',
  'providers.connectChatGpt',
  'providers.cancelChatGpt',
  'providers.connectClaudeCode',
  'providers.clearKey',
  'providers.test',
  'providers.verify',
  'providers.enable',
  'providers.disable',
  'providers.transcribe',
  'providers.dictate',
  'providers.ask',
  'providers.deleteAnswer',
  'recordings.setNotice',
  'recordings.setRetention',
  'recordings.setupRetention',
  'recordings.retentionNoticeShown',
  'recordings.setAutoRetention',
  'recordings.applyRetention',
  'recordings.recordConsent',
  'recordings.importAudio',
  'recordings.importTranscript',
  'recordings.transcribe',
  'recordings.exportAudio',
  'recordings.remove',
  'recordings.cancelTranscription',
  'recordings.setMeasure',
  'recordings.redeemSendConsent',
  'recordings.correctTranscript',
  'recordings.separateVoices',
  'recordings.startCapture',
  'recordings.appendCapture',
  'recordings.pauseCapture',
  'recordings.resumeCapture',
  'recordings.stopCapture',
  'recordings.abortCapture',
  'recordings.testMicrophone',
  'recordings.dictation',
  'recordings.recoverCapture',
  'projectfile.build',
  'projectfile.inspect',
  'projectfile.list',
  'projectfile.deposit',
  'projectfile.relays',
  'projectfile.take',
  'projectfile.givePreview',
  'projectfile.give',
  'projectfile.handBack',
  'projectfile.reclaim',
  'projectfile.extend',
  'projectfile.confirmLentWrite',
  'projectfile.endNotices',
  'projectfile.dismissEndNotice',
  'projectfile.signer',
  'projectfile.createSigner',
  'projectfile.signers',
  'projectfile.recognize',
  'projectfile.retire',
  'projectfile.refreshOwn',
  'projectfile.apply',
  'boardmodel.save',
  'boardmodel.archive',
  'boardmodel.restore',
  'people.add',
  'people.rename',
  'people.remove',
  'people.merge',
  'people.unmerge',
  'people.markDistinct',
  'people.unmarkDistinct',
  // D-319 : la fiche « moi » est propre au poste. (`people.rename` et `people.merge` réécrivent les champs « personne » par le noyau,
  // qui passe par la garde d'un projet donné : `PersonNames.replace`.)
  'people.setMe',
  // D-786 : l'annuaire des fournisseurs est à l'espace ; il n'écrit jamais dans un projet.
  'suppliers.list',
  'suppliers.history',
  'suppliers.changesSeen',
  'suppliers.add',
  'suppliers.update',
  'suppliers.addNames',
  'suppliers.attachName',
  'suppliers.merge',
  'suppliers.remove',
  // D-728, D-729 : la mention « profil à pourvoir » et les compétences sont propres au poste.
  'people.ensureProfile',
  'people.setProfile',
  'people.setSkills',
  // D-806 : la liste des salles et du matériel est à l'espace, jamais à un projet ; les autres lisent.
  'bookings.things',
  'bookings.history',
  'bookings.addThing',
  'bookings.updateThing',
  'bookings.retireThing',
  'bookings.list',
  'bookings.free',
  'bookings.conflicts',
  'bookings.takeMoved',
  'bookings.takeReleased',
  // EQ-6, EQ-8 : avis d'annulation et réservations dans une salle hors service, à l'espace comme le reste des réservations (les autres lisent ; chacun n'écarte que les siens).
  'bookings.cancelledForMe',
  'bookings.dismissCancelNotice',
  'bookings.showToTeam',
  'bookings.inRetired',
  // FDP-08 (D-469) : lecture de l'espace et fichiers écrits hors de lui ; seule écriture, un événement d'espace sans projet.
  'people.everything',
  'people.exportEverything',
  'people.openEverything',
  // FDP-09 (D-469) : règle, gels et rappels du poste, sans écriture dans un projet. `retention.eraseNow` efface un projet clos arrivé à
  // échéance : il refuse un projet prêté, donné ou rendu avant tout effacement (essai fdp09-conservation).
  'retention.state',
  'retention.preview',
  'retention.setRule',
  'retention.clearRule',
  'retention.hold',
  'retention.release',
  'retention.reminderShown',
  'retention.eraseNow',
  'retention.reportSeen',
  // D-1431 : durées propres au poste. `retention.eraseOldData` n'offre rien d'un projet clos, prêté, supprimé ou gelé, réponses de l'assistant
  // comprises, ni les envois d'un projet partagé, et passe par les gestes ordinaires, qui gardent leurs refus (essai donnees-anciennes-d1431).
  'retention.oldData',
  'retention.oldDataList',
  'retention.setOldData',
  'retention.eraseOldData',
  // D-1433 : fichier écrit hors de l'espace, sans écriture dans un projet.
  'retention.exportRegister',
  // D-485 : dossier d'un projet sur ce poste (chemin et fiche), sans écriture dans le projet.
  'projectfolder.state',
  'projectfolder.list',
  'projectfolder.check',
  'projectfolder.issues',
  'projectfolder.move',
  'projectfolder.bringBack',
  'projectfolder.resume',
  'projectfolder.cancel',
  'projectfolder.findFile',
  'projectfolder.settle',
  'projectfolder.recreateAttachment',
  'projectfolder.relocate',
  'projectfolder.accept',
  'projectfolder.restoreMarker',
  'projectfolder.recover',
  // D-485 : copie chiffrée du projet dans son dossier et fichier de clé, sans écriture dans le projet.
  'projectcopy.state',
  'projectcopy.update',
  'projectcopy.leave',
  'projectcopy.acknowledge',
  'projectcopy.adoptKey',
  'projectcopy.restoreKey',
  'projectcopy.clearFormer',
  'projectcopy.setPassword',
  'projectcopy.changeKey',
  // D-485 : dossier montré et ouvert, sans rien écrire. `projectcopy.take` reprend le projet : il est refusé pour un projet prêté, donné,
  // rendu ou à la corbeille avant toute écriture (essai reprise-projet).
  // D-506 : ce que la base sait des clés de dossier, et un avis lu ; rien d'un projet n'est écrit.
  'projectcopy.keys',
  'projectcopy.keysSeen',
  'projectcopy.look',
  'projectcopy.open',
  'projectcopy.take',
  // Même dossier : la copie de travail effacée y est recréée depuis la dernière version, sans changer le document.
  'documents.recreateWorkingCopy',
  'assistantSettings.setDataClasses',
  'assistantSettings.acceptDataClasses',
  'assistantFill.formulaPreview',
  'assistantFill.formula',
  'assistantFill.formulaRuns',
  'assistantPropose.preview',
  'assistantPropose.propose',
  'assistantPropose.cancel',
  'assistantPropose.runs',
  // Lecture seule par Claude ou ChatGPT : aucun de ces gestes n'écrit dans un projet.
  'assistantReading.state',
  'assistantReading.open',
  'assistantReading.change',
  'assistantReading.newCode',
  'assistantReading.saveClaudeFile',
  'assistantReading.connectChatGpt',
  'assistantReading.chatGptText',
  'assistantReading.close',
  'assistantReading.reads',
  'assistantFill.fill',
  'assistantFill.undo',
  'survey.responses',
  'survey.castBallot',
  'survey.exportResponses',
  'survey.exportForm',
  'survey.checkUrn',
  'timesheets.set',
  'timesheets.setFor',
  'timesheets.setRemaining',
  'timesheets.erasePerson',
  'timesheets.setReviewSettings',
  'timesheets.approve',
  'timesheets.unapprove',
  'timesheets.refuse',
  'resources.setRate',
  'resources.assign',
  'resources.takeOver',
  'activity.markSeen',
  // Ma journée (D-562, D-563) : propre au poste, ne modifie aucun élément.
  'myday.addTask',
  'myday.updateTask',
  'myday.setTaskDone',
  'myday.removeTask',
  'myday.plan',
  'myday.unplan',
  'myday.order',
  'myday.setMinutes',
  'myday.setTime',
  'myday.startTimer',
  'myday.clearTimer',
  'myday.follow',
  'myday.seen',
  // D-603 : automatismes d'échéance ; un projet prêté non confirmé est laissé tel quel (`canWrite`).
  'flow.runDue',
  // Rappels posés par la personne (D-602) : personnels, rien n'est écrit dans le projet.
  'reminder.create',
  'reminder.restore',
  'reminder.update',
  'reminder.remove',
  'reminder.markNotified',
  // D-536 : équipe, ordinateurs, profils, accès et passage d'échange : des lignes de l'équipe, jamais celles d'un projet. Ce qu'un échange
  // écrit dans un projet n'arrive pas par ces méthodes ; sa garde, et le sort d'un projet prêté, reviennent aux lots D-532 et D-535.
  'team.create',
  'team.invite',
  'team.cancelInvitation',
  'team.join',
  'team.cancelJoin',
  'team.close',
  'team.sheetPrepare',
  'team.sheetConfirm',
  'team.sheetCancel',
  'team.sheetUse',
  'team.sheetFinish',
  'team.knowReturn',
  'team.answerRequest',
  'team.setAdmin',
  'team.setSuppliersRight',
  'team.removeMember',
  'team.removeDevice',
  'team.rename',
  'team.saveProfile',
  'team.removeProfile',
  'team.shareProject',
  'team.unshareProject',
  'team.dropProjectCopy',
  'team.setAccess',
  'team.setMemberAccess',
  'team.exchangeNow',
  // D-1360 : rejuge ce que ce poste a déjà reçu, sans rien envoyer ni effacer.
  'team.readAgain',
  'team.movePlace',
  'team.here',
  // D-618 : « C'est vu », noté sur ce poste seulement.
  'team.readNotice',
  'team.setPresence',
  // D-548 : met une copie à part ; refuse elle-même un projet prêté ou emprunté (equipe-prendre-copie.test.ts).
  'team.takeTeamCopy',
]);

/** Espaces de méthodes du poste (réglages, espace ouvert, sauvegarde, coffre, proxy du réseau) : aucune n'écrit dans un projet. */
const STATION_METHODS = /^(app|profile|workspace|shell|backup|vault|network)\./;

function writeMethods(): string[] {
  const out: string[] = [];
  for (const schemas of Object.values(API_MODULE_PARAMS)) {
    for (const method of Object.keys(schemas)) {
      if (READ_METHODS.has(method)) continue;
      if (STATION_METHODS.test(method)) continue;
      if (NO_PROJECT_EFFECT.has(method)) continue;
      out.push(method);
    }
  }
  return out;
}

const sources = (dir: string): string => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.ts')).map((e) => readFileSync(join(e.parentPath, e.name), 'utf8')).join('\n');

describe('F3B — inventaire fermé des écritures', () => {
  const classified = [...Object.keys(PROBES), ...Object.keys(TESTED_IN), ...Object.values(BY_SERVICE).flat(), ...Object.keys(EXCEPTIONS)];

  it('toute méthode d’écriture est classée, une seule fois ; aucune classée n’a disparu', () => {
    const all = writeMethods();
    const unclassified = all.filter((m) => !classified.includes(m));
    expect(unclassified, 'méthode d’écriture non classée : essai, balayage ou exception justifiée').toEqual([]);
    const duplicates = classified.filter((m, i) => classified.indexOf(m) !== i);
    expect(duplicates).toEqual([]);
    const gone = classified.filter((m) => !all.includes(m));
    expect(gone, 'méthode classée qui n’est plus une écriture du catalogue').toEqual([]);
  });

  it('chaque exception a sa raison écrite', () => {
    for (const [method, reason] of Object.entries(EXCEPTIONS)) expect(reason.length, method).toBeGreaterThan(15);
  });

  it('balayage statique : chaque module « par le service » appelle le garde, et le noyau l’appelle dans les écritures de statut', () => {
    for (const [mod] of Object.entries(BY_SERVICE)) {
      const dir = MODULE_DIR[mod];
      expect(dir, mod).toBeTruthy();
      expect(sources(dir!), mod).toMatch(/assertWritable\(|assertCommentable\(|assertLentConfirmed\(/);
    }
    const phases = readFileSync('src/backend/modules/core/phases.ts', 'utf8');
    expect(phases.match(/assertLentConfirmed\(/g)?.length).toBeGreaterThanOrEqual(2); // close, setStatus
    const projects = readFileSync('src/backend/modules/core/projects.ts', 'utf8');
    expect(projects.match(/assertLentConfirmed\(/g)?.length).toBeGreaterThanOrEqual(3); // assertWritable, trash, untrash
  });

  for (const [method, probe] of Object.entries(PROBES)) {
    it(`sonde ${method} : refusée sans accord (rien d’écrit), passée avec`, async () => {
      kit = await relayKit();
      await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
      const session = kit.paul.app.requireSession();
      const before = spaceFingerprint(session.db, ['events', 'project_relays']);
      let refused: any;
      try {
        await probe(kit);
      } catch (e) {
        refused = e;
      }
      expect(refused?.details?.reason, `${method} aurait dû être refusée`).toBe(REASON);
      expect(spaceFingerprint(session.db, ['events', 'project_relays'])).toBe(before);
      await call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId: refused.details.projectId, token: refused.details.token });
      if (RULES_BLOCK.has(method)) {
        // La clôture est ensuite jugée par ses propres règles (bilan, jalons) : l'accord a bien été consommé, le garde ne refuse plus.
        const later: any = await probe(kit).catch((e) => e);
        expect(later?.details?.reason).not.toBe(REASON);
        return;
      }
      await probe(kit);
      expect(spaceFingerprint(session.db, ['events', 'project_relays'])).not.toBe(before);
    });
  }
});

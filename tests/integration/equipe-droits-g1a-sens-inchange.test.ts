/**
 * EQUIPE-DROITS, G1a — témoin « sens inchangé » (conception § 3.5 C2 ; fiche, tranche G1a, correction 7). Vert dès le
 * départ : il fige les décisions **d'aujourd'hui** d'un jeu fixe, sur les API réelles, pour que G1b (branchement de la
 * grille) prouve qu'un compte sans accès personnalisé décide exactement comme avant. Sa force est prouvée par la mutation m9
 * (`intersectScope` qui ignore le projet d'un type).
 *
 * Jeu : Marc, propriétaire d'Alpha ; Paul, Modification sur Alpha ; Tom, Lecture sur Alpha ; Nadia, Lecture sur tout
 * l'espace (« lit tout ») ; Sophie, propriétaire de Bêta ; Carla, rôle libre limité au type « action » sur Alpha (avec, en
 * plus, une permission d'un type de Bêta qui ne doit rien ouvrir sur Alpha) ; Lina, rôle libre à règle « @moi » sur Alpha.
 * **Aucun responsable (N+1)** : le témoin ne fige aucune décision d'un N+1 (étape 1c en parallèle, décision de la
 * coordination) ; Carla et Lina n'ont pas de responsable.
 *
 * Pour chaque méthode du catalogue, un motif : pour chaque compte (dans l'ordre ci-dessus), la décision pure (`decide`) sur
 * l'état relu par les API (`access.accounts`, `access.roles`, `access.assignments`) et sur chaque cible (espace ; Alpha ; ses
 * quatre types ; ses trois éléments ; une entité sans type ; Bêta ; son élément), puis, après « / », la réponse du service
 * (`access.effective`) sans projet, sur Alpha, sur Bêta. `a` toujours permise, `g` accordée, `p` partielle, `-` refusée.
 * Une méthode ajoutée au catalogue après G1a n'est pas comparée (elle n'a pas de motif d'avant) ; une méthode retirée non plus.
 *
 * S3a-1b (bascule) : le sens **change** pour les trois comptes à rôle système à profil (Paul, Tom, Nadia), et pour eux seuls : `CHANGED` fige leur
 * instantané d'aujourd'hui, l'essai prouve qu'aucune case ne dépasse celle d'avant et que les méthodes perdues sont celles du tableau du journal.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessAccount } from '../../src/core/contracts/api/access';
import {
  buildRules,
  decide,
  derivedReads,
  profileGrants,
  PROFILE_ASSISTANT_HISTORY_READS,
  PROFILE_DELETE_METHODS,
  PROFILE_WHOLE_PROJECT_METHODS,
  type AccessState,
  type CallTarget,
} from '../../src/core/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const RULES = buildRules(API_MODULE_PARAMS);
const ORDER = ['Marc', 'Paul', 'Tom', 'Nadia', 'Sophie', 'Carla', 'Lina'] as const;
const CHAR = { always: 'a', granted: 'g', partial: 'p', denied: '-', individual: 'i' } as const;

/** Motifs d'aujourd'hui (tête `a851eeaa8`, 2026-11-27), méthode par méthode, rangés par motif. */
const SNAPSHOT: Readonly<Record<string, readonly string[]>> = {
  '-ggggggggg--/pgp -ggggggggg--/pgp ------------/--- ------------/--- ----------gg/ppg ------------/--- ------------/---': [
    'analysis.archive', 'analysis.create', 'analysis.restore', 'analysis.update', 'assistantFill.fill', 'assistantFill.undo',
    'automation.archiveButton', 'automation.archiveRepeat', 'automation.restoreButton', 'automation.restoreRepeat', 'automation.saveButton',
    'automation.saveRepeat', 'automation.setPaused', 'baselines.apply', 'baselines.capture', 'board.archiveColumn', 'board.copyColumn',
    'board.createColumn', 'board.createColumns', 'board.removeColumn', 'board.resetDisplay', 'board.restoreColumn', 'board.setDisplay',
    'board.setIntakeColumn', 'board.setLimit', 'board.updateColumn', 'checklist.add', 'checklist.addList', 'checklist.markConverted',
    'checklist.move', 'checklist.moveList', 'checklist.remove', 'checklist.removeList', 'checklist.rename', 'checklist.renameList',
    'checklist.setDetails', 'checklist.toggle', 'communications.archive', 'communications.copyStandard', 'communications.create',
    'communications.update', 'connectors.apply', 'connectors.archive', 'connectors.create', 'connectors.m365Agenda', 'connectors.m365InvitePreview',
    'connectors.m365InviteSend', 'connectors.m365MailPreview', 'connectors.m365MailSend', 'connectors.run', 'connectors.testRemote',
    'connectors.update', 'docReview.changeVisa', 'docReview.close', 'docReview.giveVisa', 'docReview.inscribeVisa', 'docReview.open',
    'docReview.withdraw', 'documents.addFromLibrary', 'documents.applyDivergence', 'documents.associateTemplate', 'documents.copyTemplate',
    'documents.createDiagram', 'documents.discardTemplateDraft', 'documents.dissociateTemplate', 'documents.generate', 'documents.importFile',
    'documents.importTemplate', 'documents.importTemplateVersion', 'documents.importVersion', 'documents.recordCreation', 'documents.recordTemplate',
    'documents.recordTemplateVersion', 'documents.recordVersion', 'documents.saveDiagramVersion', 'documents.setArchived', 'documents.setBindings',
    'documents.setDeliverableTemplate', 'documents.setFolder', 'documents.syncExternal', 'documents.updateTemplate', 'extensions.create',
    'extensions.panelAction', 'extensions.run', 'extensions.stop', 'finance.setCapacity', 'imports.apply', 'imports.execute',
    'imports.mappings.delete', 'imports.mappings.save', 'imports.recordDocuments', 'imports.revert', 'label.remove', 'label.update', 'links.create',
    'links.delete', 'links.update', 'mailsend.setProjectPhrase', 'meetings.acceptProposal', 'meetings.addAgendaPoint', 'meetings.addAttachment',
    'meetings.addParticipant', 'meetings.createProposal', 'meetings.generateMinutes', 'meetings.moveAgendaPoint', 'meetings.publishMinutes',
    'meetings.rejectProposal', 'meetings.removeAgendaPoint', 'meetings.removeAttachment', 'meetings.removeParticipant',
    'meetings.restoreAttachmentFile', 'meetings.saveMinutesDraft', 'meetings.schedule', 'meetings.setMeetingType', 'meetings.setMinutesMode',
    'meetings.setSpokenMark', 'meetings.updateAgendaPoint', 'meetings.updateNotes', 'meetings.updateParticipant', 'methods.archiveDraft',
    'methods.createDraft', 'methods.deleteDraft', 'methods.restoreDraft', 'methods.updateDraft', 'packs.create', 'packs.import', 'packs.record',
    'phases.assignRole', 'phases.decide', 'phases.plan', 'portfolio.archiveCriterion', 'portfolio.saveCriterion', 'portfolio.setCapacity',
    'portfolio.setScore', 'projects.archive', 'projects.close', 'projects.delete', 'projects.migrate', 'projects.reopen',
    'projects.resolveLeftBehind', 'projects.restore', 'projects.revertMigration', 'projects.unarchive', 'projects.update', 'proposals.accept',
    'proposals.create', 'proposals.reject', 'providers.ask', 'providers.run', 'providers.test', 'recordingShares.preview', 'recordingShares.publish',
    'recordingShares.publishProposals', 'recordingShares.purge', 'recordingShares.requestGrant', 'recordingShares.stop', 'recordings.abortCapture',
    'recordings.appendCapture', 'recordings.correctTranscript', 'recordings.extractActions', 'recordings.importAudio', 'recordings.pauseCapture',
    'recordings.recordConsent', 'recordings.recoverCapture', 'recordings.resumeCapture', 'recordings.startCapture', 'recordings.stopCapture',
    'recordings.transcribe', 'report.create', 'report.record', 'report.remove', 'report.update', 'resources.assign', 'resources.setRate',
    'rule.archive', 'rule.create', 'rule.restore', 'rule.setCap', 'rule.update', 'survey.answer', 'survey.castBallot', 'survey.checkUrn',
    'survey.close', 'survey.copy', 'survey.create', 'survey.exportForm', 'survey.exportResponses', 'survey.importResponse', 'survey.open',
    'survey.recordClosing', 'survey.remove', 'survey.removeResponse', 'survey.responses', 'survey.update', 'timesheets.approve',
    'timesheets.erasePerson', 'timesheets.refuse', 'timesheets.setFor', 'timesheets.setReviewSettings', 'timesheets.unapprove',
  ],
  '-ggggggggg--/pgp -ggggggggg--/pgp -ggggggggg--/pgp gggggggggggg/ggg ----------gg/ppg ------------/--- ------g-----/ppp': [
    'access.projectReaderCount', 'analysis.exportPdf', 'analysis.get', 'analysis.list', 'assistantFill.marks', 'assistantFill.preview',
    'backup.auditExportCsv', 'backup.auditFacets', 'backup.auditIntegrity', 'backup.auditQuery', 'backup.inspect', 'backup.listAutomatic',
    'baselines.compare', 'baselines.list', 'checklist.counts', 'checklist.list', 'communications.copy', 'communications.list', 'connectors.analyse',
    'connectors.get', 'connectors.getSync', 'connectors.inspect', 'connectors.list', 'connectors.m365Sends', 'connectors.mailAccounts',
    'connectors.mailSends', 'connectors.syncs', 'docReview.list', 'documents.checkMethodVersion', 'documents.divergences', 'documents.exportBoardPdf',
    'documents.exportDashboard', 'documents.exportDiagram', 'documents.exportDiagramPng', 'documents.exportOfficeFile', 'documents.exportPdf',
    'documents.exportPlanningPdf', 'documents.exportPortfolio', 'documents.exportProjectXml', 'documents.exportTemplateFile',
    'documents.exportTimelinePdf', 'documents.exportView', 'documents.get', 'documents.list', 'documents.listDiagrams', 'documents.pathToOpen',
    'documents.previewFile', 'documents.previewPdf', 'documents.previewTemplate', 'documents.readDiagram', 'documents.reusePlan',
    'documents.reuseSources', 'documents.reviewTemplate', 'documents.search', 'documents.validateBindings', 'documents.viewVersion',
    'extensions.activity', 'extensions.get', 'extensions.inspect', 'extensions.list', 'extensions.panels', 'extensions.policy', 'finance.budget',
    'finance.capacities', 'finance.config', 'finance.exportBudget', 'finance.validateConfig', 'finance.workload', 'history.list',
    'imports.exportReport', 'imports.get', 'imports.list', 'imports.mappings.list', 'imports.preview', 'imports.scanDocuments', 'links.list',
    'mailsend.phrase', 'meetings.checkProposal', 'meetings.config', 'meetings.exportMinutes', 'meetings.get', 'meetings.list',
    'meetings.minutesSource', 'meetings.preparation', 'meetings.slideDeck', 'meetings.validateConfig', 'methods.validate', 'packs.export',
    'phases.overview', 'portfolio.capacities', 'portfolio.dependencies', 'portfolio.exportDependenciesVsdx', 'portfolio.overview',
    'portfolio.priorities', 'portfolio.roadmap', 'portfolio.targets', 'portfolio.workload', 'procurement.config', 'procurement.summary',
    'procurement.validateConfig', 'projects.closureOverview', 'projects.columnValues', 'projects.get', 'projects.migrationPlan',
    'projects.migrations', 'projects.resolutions', 'proposals.list', 'providers.askPreview', 'providers.askRuns', 'providers.preview',
    'providers.runs', 'recordingShares.content', 'recordingShares.copyFile', 'recordingShares.flagConsentWithdrawn', 'recordingShares.retire',
    'recordings.audioData', 'recordings.captures', 'recordings.list', 'recordings.measures', 'recordings.meeting', 'recordings.previewExtraction',
    'recordings.previewRetention', 'recordings.previewSend', 'recordings.sendAllowed', 'recordings.settings', 'recordings.transcript',
    'report.exportDeck', 'report.exportPdf', 'report.exportWord', 'report.get', 'report.latest', 'report.list', 'resources.project', 'risks.config',
    'risks.register', 'risks.validateConfig', 'studio.exportPack', 'studio.readPack', 'survey.exportResults', 'survey.get', 'survey.list',
    'survey.results', 'sync.contentDeliveries', 'techlog.export', 'workcal.people',
  ],
  '------------/--- ------------/--- ------------/--- ------------/--- ------------/--- ------------/--- ------------/---': [
    'access.accounts', 'access.assign', 'access.assignments', 'access.catalog', 'access.confirmRecoveryKey', 'access.createAccount',
    'access.createRole', 'access.deleteRole', 'access.disableTeam', 'access.effective', 'access.enableTeam', 'access.generateRecoveryKey',
    'access.ownerlessProjects', 'access.presets', 'access.revokeRecoveryKey', 'access.roles', 'access.unassign', 'access.updateAccount',
    'access.updateRole', 'assistantFill.formula', 'assistantFill.formulaPreview', 'assistantFill.formulaRuns', 'assistantSettings.acceptDataClasses',
    'assistantSettings.setDataClasses', 'backup.create', 'backup.exportData', 'backup.freshness', 'backup.restore', 'backup.scheduleClear',
    'backup.scheduleGet', 'backup.scheduleRunNow', 'backup.scheduleSet', 'connectors.clearSecret', 'connectors.mailArchive', 'connectors.mailCreate',
    'connectors.mailMessages', 'connectors.mailPreviewSend', 'connectors.mailPropose', 'connectors.mailSend', 'connectors.mailSetSecret',
    'connectors.mailTest', 'connectors.setPolicy', 'connectors.setSecret', 'documents.publishTemplateVersion', 'extensions.disable',
    'extensions.enable', 'extensions.grant', 'extensions.install', 'extensions.revoke', 'extensions.setPolicy', 'extensions.uninstall',
    'hosting.backupPoint', 'hosting.createLocal', 'hosting.forgetLocal', 'hosting.renewBootstrapToken', 'hosting.restorePoint', 'hosting.startLocal',
    'hosting.stopLocal', 'mailsend.setWorkspacePhrase', 'methods.deprecate', 'methods.importDefinition', 'methods.publish', 'methods.reinstate',
    'projectfile.apply', 'projectfile.build', 'projectfile.confirmLentWrite', 'projectfile.createSigner', 'projectfile.deposit',
    'projectfile.dismissEndNotice', 'projectfile.endNotices', 'projectfile.extend', 'projectfile.give', 'projectfile.givePreview',
    'projectfile.handBack', 'projectfile.inspect', 'projectfile.list', 'projectfile.reclaim', 'projectfile.recognize', 'projectfile.refreshOwn',
    'projectfile.relays', 'projectfile.retire', 'projectfile.signer', 'projectfile.signers', 'projectfile.take', 'providers.archive',
    'providers.clearKey', 'providers.create', 'providers.disable', 'providers.enable', 'providers.setKey', 'providers.update',
    'recordingShares.decideGrant', 'recordingShares.purgeAsManager', 'recordingShares.retireNow', 'recordingShares.setAuthorization',
    'recordingShares.setAutoRetention', 'recordingShares.stopAsManager', 'recordings.applyRetention', 'recordings.setAutoRetention',
    'recordings.setMeasure', 'recordings.setNotice', 'recordings.setRetention', 'studio.importPack', 'sync.configure', 'sync.forget',
    'sync.issueAccountToken', 'sync.leave', 'sync.movePoint', 'sync.revokeAccountToken', 'ui.publishTeamTemplate', 'ui.retireTeamTemplate',
    'workcal.setTeam', 'workspace.rename',
  ],
  'aaaaaaaaaaaa/aaa aaaaaaaaaaaa/aaa aaaaaaaaaaaa/aaa aaaaaaaaaaaa/aaa aaaaaaaaaaaa/aaa aaaaaaaaaaaa/aaa aaaaaaaaaaaa/aaa': [
    'access.claimAccount', 'access.clearAccountCode', 'access.issueInvitation', 'access.leaveAccount', 'access.myPermissions',
    'access.recoverAdministrator', 'access.revokeInvitation', 'access.selectAccount', 'access.setAccountCode', 'access.setStationPolicy',
    'access.status', 'activity.markSeen', 'activity.seen', 'app.info', 'app.startup', 'backup.cancel', 'backup.progress', 'extensions.isolation',
    'meetings.getGuestCopy', 'meetings.listInvited', 'profile.confirmName', 'profile.get', 'profile.nameStatus', 'profile.update',
    'providers.answers', 'providers.deleteAnswer', 'providers.transcribe', 'recordings.cancelTranscription', 'recordings.redeemSendConsent',
    'recordings.transcriptionProgress', 'shell.chooseDirectory', 'shell.chooseFile', 'shell.chooseSaveFile', 'shell.chooseSaveTarget',
    'shell.clearCopiedSecret', 'shell.copySecret', 'shell.getBoardReminderSettings', 'shell.getReminderSettings', 'shell.getShortcutSettings',
    'shell.notifyBoardCards', 'shell.notifyDesktop', 'shell.openExternal', 'shell.setBoardReminderSettings', 'shell.setReminderSettings',
    'shell.setShortcutSettings', 'sync.clearToken', 'sync.conflicts', 'sync.fetchContent', 'sync.fetchCopyAttachment', 'sync.join', 'sync.journal',
    'sync.node', 'sync.operationState', 'sync.operationStates', 'sync.recoveryErase', 'sync.recoveryExport', 'sync.recoveryList', 'sync.recoveryOpen',
    'sync.register', 'sync.remoteHistory', 'sync.resolveConflict', 'sync.setToken', 'sync.syncNow', 'timesheets.reviewSettings', 'timesheets.summary',
    'timesheets.week', 'ui.adoptTemplate', 'ui.getPreferences', 'ui.listTemplates', 'ui.resetPreferences', 'ui.setPreferences',
    'ui.setStationPreferences', 'vault.acceptRisk', 'vault.create', 'vault.declare', 'vault.forget', 'vault.lock', 'vault.migrateSecrets',
    'vault.revokeRisk', 'vault.status', 'vault.unlock', 'workcal.get', 'workcal.leaveDecide', 'workcal.leaveRequest', 'workcal.leaveWithdraw',
    'workcal.leaves', 'workcal.setPerson', 'workspace.cancelOpening', 'workspace.close', 'workspace.create', 'workspace.current',
    'workspace.forgetRecent', 'workspace.open', 'workspace.recent', 'workspace.suggestDirectory',
  ],
  'gggggggggg--/ggp gggggggggg--/ggp gggggggggg--/ggp gggggggggggg/ggg g---------gg/gpg ------------/--- ------g-----/ppp': [
    'assistantSettings.dataClasses', 'connectors.catalog', 'connectors.m365Accounts', 'documents.checkFolder', 'documents.converterStatus',
    'documents.getFolder', 'documents.getTemplate', 'documents.inspectFile', 'documents.library', 'documents.listTemplates', 'documents.oneStatus',
    'documents.sources', 'extensions.origins', 'hosting.localStatus', 'imports.accessStatus', 'imports.odbStatus', 'meetings.examples',
    'methods.archivedDrafts', 'packs.get', 'packs.list', 'packs.read', 'packs.resolveTemplates', 'people.list', 'providers.catalog', 'providers.get',
    'providers.list', 'providers.localEngine', 'recordingShares.authorization', 'recordingShares.autoRetention', 'recordingShares.grants',
    'recordingShares.list', 'recordingShares.received', 'report.latestByProject', 'resources.person', 'shell.openPath', 'shell.showItemInFolder',
    'survey.readForm', 'survey.writeResponseFile', 'sync.profiles', 'sync.status', 'sync.test',
  ],
  '-ggggggggg--/pgp -ggggggggg--/pgp ------------/--- ------------/--- ----------gg/ppg --g---gg----/ppp ------------/---': [
    'automation.beginRun', 'automation.finishRun', 'automation.markUndone', 'automation.setDueRepeat', 'board.archiveCards',
    'board.archiveColumnCards', 'board.archiveTemplate', 'board.moveAllCards', 'board.moveCards', 'board.placeCard', 'board.restoreCards',
    'board.restoreTemplate', 'board.saveTemplate', 'board.setDone', 'board.sortColumn', 'cardfile.add', 'cardfile.remove', 'comment.add',
    'comment.edit', 'comment.remove', 'items.create', 'items.delete', 'items.reorder', 'items.restore', 'items.setParent', 'items.transition',
    'label.attach', 'label.create', 'label.detach', 'label.setOnCards', 'rule.begin', 'rule.claimFired', 'rule.finish', 'rule.skip', 'timesheets.set',
    'timesheets.setRemaining',
  ],
  '-ggggggggg--/pgp -ggggggggg--/pgp -ggggggggg--/pgp gggggggggggg/ggg ----------gg/ppg --g---gg----/ppp ------g-----/ppp': [
    'automation.list', 'board.get', 'board.getArchive', 'board.getDone', 'board.getTemplates', 'cardfile.counts', 'cardfile.list', 'comment.counts',
    'comment.list', 'items.availableTransitions', 'items.get', 'items.list', 'label.get', 'planning.workdays', 'rule.list', 'rule.listFired',
  ],
  'gggggggggg--/ggp gggggggggg--/ggp ------------/--- ------------/--- g---------gg/gpg ------------/--- ------------/---': [
    'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test', 'people.add',
    'people.markDistinct', 'people.merge', 'people.remove', 'people.rename', 'people.setAccount', 'people.unmarkDistinct', 'people.unmerge',
  ],
  'gggggggggg--/ggp gggggggggg--/ggp g-----------/g-- g-----------/g-- g---------gg/gpg g-----------/g-- g-----------/g--': [
    'boardmodel.archive', 'boardmodel.restore', 'boardmodel.save', 'projects.create', 'workspace.allowMount', 'workspace.forgetMount',
  ],
  'gggggggggg--/ggp gggggggggg--/ggp gggggggggg--/ggp gggggggggggg/ggg g---------gg/gpg g-----------/g-- g-----g-----/gpp': [
    'boardmodel.list', 'methods.get', 'methods.list', 'projects.list', 'workspace.mounts',
  ],
  '-ggggggggg--/pgp ------------/--- ------------/--- ------------/--- ----------gg/ppg ------------/--- ------------/---': [
    'access.projectShares', 'access.shareProject', 'access.transferProjectOwner',
  ],
  '-ggggggggg--/pgp -ggggggggg--/pgp ------------/--- ------------/--- ----------gg/ppg --g---gg----/ppp ------g-----/ppp': [
    'items.update',
  ],
  'gggggggggg--/ggp gggggggggg--/ggp gggggggggg--/ggp gggggggggggg/ggg g---------gg/gpg g-g---gg----/gpp g-----g-----/gpp': [
    'search.run',
  ],
};

/**
 * S3a-1b (bascule, D-276) : Paul, Tom et Nadia tiennent un rôle système à profil ; leurs décisions sont désormais calculées. Instantané **nouveau**
 * pour eux seuls, méthode par méthode : [motif d'avant (celui de `SNAPSHOT`), motif d'aujourd'hui, méthodes]. Une méthode absente d'ici n'a pas
 * changé. Marc, Sophie, Carla et Lina gardent `SNAPSHOT` tel quel. Mesuré le 2026-12-03 (relance 2 de S3a-1b).
 */
const CHANGED: Readonly<Record<'Paul' | 'Tom' | 'Nadia', readonly (readonly [string, string, readonly string[]])[]>> = {
  Paul: [
    ['-ggggggggg--/pgp', '------------/---', [
      'analysis.archive', 'analysis.restore', 'assistantFill.marks', 'automation.archiveButton', 'automation.archiveRepeat',
      'automation.restoreButton', 'automation.restoreRepeat', 'board.archiveCards', 'board.archiveColumn', 'board.archiveColumnCards',
      'board.archiveTemplate', 'board.removeColumn', 'board.restoreCards', 'board.restoreColumn', 'board.restoreTemplate', 'cardfile.remove',
      'communications.archive', 'connectors.archive', 'docReview.withdraw', 'documents.addFromLibrary', 'documents.associateTemplate',
      'documents.copyTemplate', 'documents.discardTemplateDraft', 'documents.dissociateTemplate', 'documents.importTemplate',
      'documents.importTemplateVersion', 'documents.recordTemplate', 'documents.recordTemplateVersion', 'documents.setArchived',
      'documents.setBindings', 'documents.setDeliverableTemplate', 'documents.setFolder', 'documents.updateTemplate', 'extensions.create',
      'extensions.panelAction', 'extensions.run', 'extensions.stop', 'imports.revert', 'items.delete', 'items.restore', 'label.remove',
      'links.delete', 'meetings.removeAttachment', 'methods.archiveDraft', 'methods.createDraft', 'methods.deleteDraft', 'methods.restoreDraft',
      'methods.updateDraft', 'packs.create', 'packs.import', 'packs.record', 'portfolio.archiveCriterion', 'portfolio.saveCriterion',
      'portfolio.setCapacity', 'portfolio.setScore', 'projects.archive', 'projects.close', 'projects.delete', 'projects.migrate', 'projects.reopen',
      'projects.resolveLeftBehind', 'projects.restore', 'projects.revertMigration', 'projects.unarchive', 'providers.askRuns', 'providers.runs',
      'providers.test', 'report.remove', 'resources.setRate', 'rule.archive', 'rule.restore', 'survey.remove', 'survey.removeResponse',
      'timesheets.erasePerson',
    ]],
    ['-ggggggggg--/pgp', '-----g------/ppp', [
      'docReview.open', 'documents.applyDivergence', 'documents.createDiagram', 'documents.importFile', 'documents.importVersion',
      'documents.saveDiagramVersion',
    ]],
    ['-ggggggggg--/pgp', '----g-------/ppp', [
      'meetings.addAgendaPoint', 'meetings.addAttachment', 'meetings.addParticipant', 'meetings.createProposal', 'meetings.generateMinutes',
      'meetings.publishMinutes', 'meetings.saveMinutesDraft', 'meetings.schedule', 'meetings.setMeetingType', 'meetings.setMinutesMode',
      'meetings.setSpokenMark', 'meetings.updateNotes', 'recordings.importAudio', 'recordings.recordConsent', 'recordings.startCapture',
    ]],
    ['gggggggggg--/ggp', '------------/---', [
      'assistantSettings.dataClasses', 'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect',
      'connectors.m365Test', 'people.merge', 'people.remove',
    ]],
    ['gggggggggg--/ggp', 'g-----------/g--', [
      'boardmodel.archive', 'boardmodel.restore', 'boardmodel.save', 'projects.create', 'workspace.allowMount', 'workspace.forgetMount',
    ]],
  ],
  Tom: [
    ['-ggggggggg--/pgp', '------------/---', [
      'assistantFill.marks', 'assistantFill.preview', 'providers.askPreview', 'providers.askRuns', 'providers.preview', 'providers.runs',
    ]],
    ['gggggggggg--/ggp', '------------/---', [
      'assistantSettings.dataClasses', 'people.list',
    ]],
  ],
  Nadia: [
    ['gggggggggggg/ggg', '------------/---', [
      'assistantFill.marks', 'assistantFill.preview', 'assistantSettings.dataClasses', 'people.list', 'providers.askPreview', 'providers.askRuns',
      'providers.preview', 'providers.runs',
    ]],
  ],
};
/** Rang d'une case : une case d'aujourd'hui ne dépasse jamais celle d'avant (jamais un droit là où il n'y en avait pas). */
const RANK: Readonly<Record<string, number>> = { '-': 0, i: 1, p: 1, g: 2, a: 3 };
/** Les huit lectures que « Partage : Lecture » ne donne plus (tableau du journal de S3a-1b). */
const READ_LOSSES = ['assistantFill.marks', 'assistantFill.preview', 'assistantSettings.dataClasses', 'people.list', 'providers.askPreview', 'providers.askRuns', 'providers.preview', 'providers.runs'];
/** Les 53 méthodes que « Partage : Modification » ne donne plus (même tableau ; mêmes listes que `tests/unit/equipe-droits-s3a-ecart.test.ts`). */
const WRITE_LOSSES = [
  ...PROFILE_DELETE_METHODS, ...PROFILE_WHOLE_PROJECT_METHODS, ...PROFILE_ASSISTANT_HISTORY_READS, 'people.remove', 'people.merge',
  'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test', 'portfolio.setScore', 'extensions.panelAction',
].sort();

describe('G1a : sens inchangé pour les comptes sans accès personnalisé (témoin pour G1b)', () => {
  it('décisions d’aujourd’hui de Marc, Paul, Tom, Nadia, Sophie, Carla (type) et Lina (« @moi »), sur les API réelles', async () => {
    env = testEnv();
    const app = env.makeApp({
      settingsDir: env.settingsDir,
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Admin',
      modules: BACKEND_MODULES,
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const admin = (await app.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
    const acc: Record<(typeof ORDER)[number], AccessAccount> = {} as never;
    for (const name of ORDER) acc[name] = await app.call('access.createAccount', { name });

    await app.call('access.selectAccount', { accountId: acc.Marc.id });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('access.shareProject', { projectId: alpha.id, accountId: acc.Paul.id, level: 'write' });
    await app.call('access.shareProject', { projectId: alpha.id, accountId: acc.Tom.id, level: 'read' });
    await app.call('access.selectAccount', { accountId: acc.Sophie.id });
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });

    await app.call('access.selectAccount', { accountId: admin.id });
    await app.call('access.assign', { accountId: acc.Nadia.id, roleId: 'systeme-lecture', scope: { kind: 'workspace' } });
    const actionsOnly = await app.call('access.createRole', {
      name: 'Actions seulement',
      permissions: [
        { grant: { kind: 'group', group: 'items' }, scope: { kind: 'type', typeKey: 'action' } },
        // Permission d'un type de Bêta : attribuée sur Alpha, elle ne doit rien ouvrir (m9).
        { grant: { kind: 'capability', method: 'items.delete' }, scope: { kind: 'type', typeKey: 'decision', projectId: beta.id } },
      ],
    });
    await app.call('access.assign', { accountId: acc.Carla.id, roleId: actionsOnly.id, scope: { kind: 'project', projectId: alpha.id } });
    const mine = await app.call('access.createRole', {
      name: 'Mes actions',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
        { grant: { kind: 'capability', method: 'items.update' }, scope: { kind: 'type', typeKey: 'action' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
      ],
    });
    await app.call('access.assign', { accountId: acc.Lina.id, roleId: mine.id, scope: { kind: 'project', projectId: alpha.id } });

    const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Lina', fields: { responsable: 'Lina' } });
    const a2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Tom', fields: { responsable: 'Tom' } });
    const d1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision' });
    const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Bêta', fields: { responsable: 'Lina' } });

    const accounts = await app.call('access.accounts');
    const assignments = await app.call('access.assignments');
    const roles = await app.call('access.roles');
    // S3a-1b : Paul, Tom et Nadia tiennent un rôle système à profil ; calcul avec les types des deux projets.
    const types = (await app.call('methods.get', { key: alpha.methodKey, version: alpha.methodVersion })).definition.objectTypes.map((t) => ({ key: t.key, traits: t.traits }));
    const grants = profileGrants(accounts, roles, assignments, [{ id: alpha.id, types }, { id: beta.id, types }]);
    const state: AccessState = { accounts, roles, assignments, profileGrants: grants, derivedReads: derivedReads(accounts, assignments, roles, RULES, grants) };
    expect(state.derivedReads, 'aucun N+1 dans le jeu').toEqual([]);
    const element = (it: typeof a1): CallTarget => ({ projectId: it.projectId, typeKey: it.typeKey, objectId: it.id, subject: { title: it.title, state: it.state, fields: it.fields } });
    const targets: CallTarget[] = [
      { projectId: null },
      { projectId: alpha.id },
      ...['action', 'decision', 'reunion', 'document'].map((typeKey) => ({ projectId: alpha.id, typeKey })),
      element(a1),
      element(a2),
      element(d1),
      { projectId: alpha.id, objectId: '01JG1A0000000000000ENTITE0' },
      { projectId: beta.id },
      element(b1),
    ];
    const names = (id: string) => (id === alpha.id ? 'Alpha' : id === beta.id ? 'Bêta' : id);

    const effective = new Map<string, Map<string, string>>();
    for (const name of ORDER) {
      const row = new Map<string, string>();
      for (const projectId of [undefined, alpha.id, beta.id]) {
        const view = await app.call('access.effective', projectId ? { accountId: acc[name].id, projectId } : { accountId: acc[name].id });
        for (const c of view.capabilities) row.set(c.method, (row.get(c.method) ?? '') + CHAR[c.decision]);
      }
      effective.set(name, row);
    }
    const motif = (method: string): string => {
      const rule = RULES.get(method)!;
      return ORDER.map((name) => {
        const account = { id: acc[name].id, name, active: true };
        const pure = targets.map((target) => CHAR[decide({ rule, target, account, state, projectName: names }).outcome]).join('');
        return `${pure}/${effective.get(name)!.get(method) ?? '?'}`;
      }).join(' ');
    };

    const expected = new Map<string, string>();
    for (const [m, methods] of Object.entries(SNAPSHOT)) for (const method of methods) expected.set(method, m);
    // S3a-1b : l'instantané d'aujourd'hui = celui d'avant, où seuls les segments de Paul, Tom et Nadia sont remplacés pour les méthodes de `CHANGED`.
    const today = new Map(expected);
    for (const name of ['Paul', 'Tom', 'Nadia'] as const) {
      const at = ORDER.indexOf(name);
      for (const [was, is, methods] of CHANGED[name]) {
        for (const method of methods) {
          const segments = today.get(method)!.split(' ');
          expect(segments[at], `${name} ${method} : motif d'avant`).toBe(was);
          segments[at] = is;
          today.set(method, segments.join(' '));
        }
      }
    }
    const actualOf = new Map<string, string>();
    const actual: Record<string, string[]> = {};
    for (const method of [...RULES.keys()].filter((m) => expected.has(m))) {
      const m = motif(method);
      actualOf.set(method, m);
      (actual[m] ??= []).push(method);
    }
    const wanted: Record<string, string[]> = {};
    for (const [method, m] of today) if (RULES.has(method)) (wanted[m] ??= []).push(method);
    for (const list of Object.values(wanted)) list.sort();
    expect(actual).toEqual(wanted);

    // Marc, Sophie, Carla et Lina : instantané d'avant, inchangé (dit à part, pour que l'essai le prouve sans `CHANGED`).
    // Paul, Tom et Nadia : chaque case est au plus celle d'avant.
    const lostBy: Record<string, string[]> = { Paul: [], Tom: [], Nadia: [] };
    for (const [method, now] of actualOf) {
      const before = expected.get(method)!.split(' ');
      const after = now.split(' ');
      ORDER.forEach((name, at) => {
        if (!(name in lostBy)) {
          expect(after[at], `${name} ${method}`).toBe(before[at]);
          return;
        }
        [...after[at]!].forEach((c, i) => {
          if (c !== '/') expect(RANK[c]!, `${name} ${method}, case ${i} : ${before[at]} -> ${after[at]}`).toBeLessThanOrEqual(RANK[before[at]![i]!]!);
        });
        // Méthode perdue : tenue avant sur une cible qu'un appel réel peut produire, plus tenue sur aucune. Une méthode d'espace ne vise jamais un
        // projet (`resolveTarget`) : seule sa première case (l'espace) compte ; les autres cases sont celles d'Alpha et de Bêta (même règle que
        // l'« écart exact » de `tests/unit/equipe-droits-s3a-ecart.test.ts`).
        const cells = (segment: string) => {
          const pure = segment.split('/')[0]!;
          return RULES.get(method)!.target.kind === 'workspace' ? pure.slice(0, 1) : pure;
        };
        if (/[^-]/.test(cells(before[at]!)) && !/[^-]/.test(cells(after[at]!))) lostBy[name]!.push(method);
      });
    }
    // Les méthodes perdues sont exactement celles du tableau du journal de S3a-1b : les 53 de la Modification (Paul), les 8 de la Lecture (Tom sur
    // Alpha, Nadia sur tout l'espace). Les autres méthodes de `CHANGED.Paul` ne perdent que des cases qu'aucun appel réel ne produit (une méthode
    // d'espace jugée sur Alpha) ou se resserrent sur le type de leur objet (un document, une réunion) : dit au journal de la relance 2.
    expect(lostBy.Paul!.sort()).toEqual(WRITE_LOSSES);
    expect(lostBy.Tom!.sort()).toEqual(READ_LOSSES);
    expect(lostBy.Nadia!.sort()).toEqual(READ_LOSSES);
    expect(expected.size, 'instantané vide').toBeGreaterThan(600);
  });
});

/**
 * Sujets de la grille fine des droits (G0 ; D-274 (1) du propriétaire : « Aucun / Voir / Modifier / Valider, sujet par
 * sujet »). Les clés, les bornes et le format sont au contrat (`src/core/contracts/api/access.ts`) ; ce fichier dit ce que
 * chaque sujet **veut dire** : son libellé, les types d'éléments qui lui sont rattachés, ce que « Valider » y ajoute. La
 * place de chaque méthode du catalogue (une seule ligne, un seul niveau) s'y ajoute à la tranche G1a, avec son instantané.
 * Logique pure : aucune dépendance au backend ni à l'interface.
 */
import type { AccessGridLineKey, AccessLevel } from '../contracts/api/access';
import { ACCESS_GRID_LINES } from '../contracts/api/access';
import type { Trait } from '../contracts/method';

/** Mots montrés à l'écran pour les quatre niveaux (ceux de la décision D-274 (1)). */
export const ACCESS_LEVEL_LABELS: Readonly<Record<AccessLevel, string>> = { none: 'Aucun', view: 'Voir', edit: 'Modifier', validate: 'Valider' };

export interface GridLineDomain {
  label: string;
  /** Ce que le sujet recouvre, en une phrase montrée sous le libellé. */
  summary: string;
  /** Trait des types d'éléments rattachés à cette ligne par la méthode du projet ; absent : ligne sans type d'élément propre. */
  trait?: Trait;
  /** Ce que « Valider » ajoute à « Modifier » sur cette ligne ; absent : la ligne s'arrête plus bas. */
  validates?: string;
}

export const GRID_LINE_DOMAINS: Readonly<Record<AccessGridLineKey, GridLineDomain>> = {
  projet: { label: 'Fiche et pilotage du projet', summary: 'La fiche du projet, sa météo et ses points d’avancement, ses communications, ses analyses, ses sondages, les réglages de son tableau.' },
  phases: { label: 'Étapes, jalons et références', summary: 'Les étapes, les jalons et les références du projet.', trait: 'milestone', validates: 'décider un jalon, prendre une référence, clôturer ou rouvrir le projet' },
  actions: { label: 'Actions et tâches', summary: 'Les actions et les tâches, leurs cartes, commentaires, listes à cocher et pièces jointes.', trait: 'action', validates: 'accepter ou rejeter une proposition' },
  decisions: { label: 'Décisions', summary: 'Le registre des décisions.', trait: 'decision', validates: 'accepter ou rejeter une proposition' },
  risques: { label: 'Risques', summary: 'Le registre des risques.', trait: 'risk', validates: 'accepter ou rejeter une proposition' },
  changements: { label: 'Demandes de changement', summary: 'Les demandes de changement.', trait: 'change', validates: 'accepter ou rejeter une proposition' },
  livrables: { label: 'Livrables', summary: 'Les livrables et leur recette.', trait: 'deliverable', validates: 'accepter ou rejeter une proposition' },
  budget: { label: 'Budget et achats', summary: 'Les lignes du budget, les achats, les totaux et leur export.', trait: 'cost', validates: 'accepter ou rejeter une proposition' },
  temps: { label: 'Temps passés et charge', summary: 'Les temps saisis par l’équipe, les affectations, la charge et les capacités.', validates: 'viser ou refuser les temps d’une autre personne, régler la validation des temps' },
  reunions: { label: 'Réunions', summary: 'Les réunions, leur ordre du jour et leurs comptes rendus.', trait: 'meeting', validates: 'publier un compte rendu, accepter ou rejeter une proposition de réunion' },
  enregistrements: { label: 'Enregistrements et transcriptions', summary: 'Les enregistrements des réunions et leurs transcriptions ; ne dépasse jamais le niveau des réunions.' },
  documents: { label: 'Documents', summary: 'Les documents du projet, leurs versions et leurs exports.', trait: 'document', validates: 'accepter ou rejeter une proposition' },
  autres: { label: 'Autres éléments', summary: 'Les éléments dont le type ne relève d’aucun autre sujet.', validates: 'accepter ou rejeter une proposition' },
  historique: { label: 'Historique', summary: 'L’historique du projet, réduit à ce que le compte lit.' },
  import: { label: 'Importer et connecteurs', summary: 'Les imports de fichiers et les connexions du projet.' },
  ia: { label: 'Utilisation de l’IA', summary: 'Les demandes à un assistant sur ce projet.' },
};

/**
 * Un type, une ligne : la première ligne de cet ordre dont le type porte le trait ; sinon « Autres éléments ». L'ordre est
 * celui de la conception validée en octobre (réunions, documents, décisions, actions, risques, budget), complété par les
 * traits apparus depuis.
 */
export const GRID_ELEMENT_LINE_ORDER = ['reunions', 'documents', 'decisions', 'actions', 'risques', 'budget', 'changements', 'livrables', 'phases'] as const satisfies readonly AccessGridLineKey[];

/** Ligne de la grille d'un type d'élément, d'après ses traits. */
export function gridLineOfTraits(traits: readonly string[]): AccessGridLineKey {
  for (const key of GRID_ELEMENT_LINE_ORDER) {
    const trait = GRID_LINE_DOMAINS[key].trait;
    if (trait && traits.includes(trait)) return key;
  }
  return 'autres';
}

/** Lignes dans l'ordre d'affichage, avec leurs bornes et leur sens. */
export const GRID_LINES = ACCESS_GRID_LINES.map((line) => ({ ...line, ...GRID_LINE_DOMAINS[line.key] }));

/* ------------------------------------------------------------------------------------------------------------------------
 * Tranche G1a — places des capacités (conception § 3.2, règle 1 ; § 3.3 ; fiche EQUIPE-DROITS, corrections du moment A).
 * Ajouts seulement : le texte G0 ci-dessus ne change pas.
 * ------------------------------------------------------------------------------------------------------------------------ */
import type { CapabilityPrecision } from './catalog';

/** Niveaux qu'une place peut demander (une place sur « Aucun » n'accorderait rien). */
export type GridPlaceLevel = Exclude<AccessLevel, 'none'>;

/**
 * Les dix lignes d'éléments, que la méthode du projet leur donne un type ou non (une case absente vaut Aucun) : celles que
 * `gridLineOfTraits` peut rendre. Elles comptent toutes pour les liens (famille K) et pour le resserrement.
 */
export const GRID_ELEMENT_LINES = ['phases', 'actions', 'decisions', 'risques', 'changements', 'livrables', 'budget', 'reunions', 'documents', 'autres'] as const satisfies readonly AccessGridLineKey[];
export type GridElementLine = (typeof GRID_ELEMENT_LINES)[number];

/**
 * Clé d'une place :
 * - `<ligne>:<niveau>` : capacité nommée d'une ligne (ligne de module, ou vue de module d'une ligne d'éléments) ;
 * - `elements:<niveau>` : famille E (lire, modifier, commenter, cocher, étiqueter, déplacer une carte…), compilée type par type
 *   d'après la ligne de chaque type ;
 * - `listes` : famille L (`items.list`, `links.list`, `proposals.list`) ; `liens` : famille K (créer, modifier, retirer un lien) ;
 * - `socle` : lecture de l'espace qui ne rend aucune donnée d'un sujet (projets, méthodes, modèles, convertisseurs), et les
 *   deux écritures de ses propres heures (`GRID_OWN_TIME_WRITES`, D-274 réponse 15) : accordé à toute grille ;
 * - `personnes` : la liste des personnes en lecture seule (`people.list`, D-274 réponse 28), accordée dès qu'une des dix
 *   lignes d'éléments est au moins sur Modifier, pour choisir une personne ; la réponse est réduite aux noms par le service ;
 * - `hors-grille` : jamais accordée par un accès personnalisé.
 */
export type GridPlaceKey = `${AccessGridLineKey}:${GridPlaceLevel}` | `elements:${GridPlaceLevel}` | 'listes' | 'liens' | 'socle' | 'personnes' | 'hors-grille';

export type GridPlace =
  | { kind: 'line'; line: AccessGridLineKey; level: GridPlaceLevel }
  | { kind: 'element'; level: GridPlaceLevel }
  | { kind: 'list' }
  | { kind: 'links' }
  | { kind: 'socle' }
  | { kind: 'people' }
  | { kind: 'outside' };

const PLACE_LEVELS: readonly string[] = ['view', 'edit', 'validate'];

/** Sens d'une clé de place ; une clé incomprise est « hors grille » (rien n'est accordé). */
export function parseGridPlace(key: GridPlaceKey): GridPlace {
  if (key === 'listes') return { kind: 'list' };
  if (key === 'liens') return { kind: 'links' };
  if (key === 'socle') return { kind: 'socle' };
  if (key === 'personnes') return { kind: 'people' };
  const [head, level] = key.split(':');
  if (head === undefined || level === undefined || !PLACE_LEVELS.includes(level)) return { kind: 'outside' };
  if (head === 'elements') return { kind: 'element', level: level as GridPlaceLevel };
  if (Object.prototype.hasOwnProperty.call(GRID_LINE_DOMAINS, head)) return { kind: 'line', line: head as AccessGridLineKey, level: level as GridPlaceLevel };
  return { kind: 'outside' };
}

/**
 * Hors grille **par règle**, sans liste : les méthodes d'administration (dont la liste des accès d'un projet), les méthodes
 * toujours permises et les méthodes à cible espace sans `anyScope` (méthodes, modèles, portefeuille, sauvegardes, réglages…).
 */
export function outsideGridByRule(rule: Pick<CapabilityPrecision, 'nature' | 'always' | 'target' | 'anyScope'>): boolean {
  return rule.nature === 'admin' || rule.always !== undefined || (rule.target.kind === 'workspace' && !rule.anyScope);
}

/**
 * Ses propres heures et son reste à faire (D-274, réponse 15 du propriétaire : « tout le monde doit pouvoir modifier ses
 * propres heures ») : les **seules écritures du socle**, accordées à toute grille sur son projet, quel que soit le niveau de
 * « Temps ». Nommées ici une seule fois ; `grid.ts` et les essais lisent cette constante. Le service garde ses contrôles
 * (la personne liée au compte, l'élément lu, la charge de l'élément pour le reste à faire). Rien ne change pour le partage
 * Lecture ni pour l'Observateur, qui restent en lecture seule (réponse 16) : l'écart est voulu.
 */
export const GRID_OWN_TIME_WRITES = ['timesheets.set', 'timesheets.setRemaining'] as const;

/**
 * Capacités de la ligne `ia` qui partent d'une transcription (préparer et lancer l'extraction des actions, publier les
 * propositions extraites) : compilées seulement si `enregistrements` est aussi au moins sur Voir (relance 1 de G1a, R2 ;
 * au plus prudent, D-267). Nommées ici une seule fois ; `grid.ts` et les essais lisent cette constante.
 */
export const GRID_AI_RECORDING_CAPABILITIES = ['recordingShares.publishProposals', 'recordings.extractActions', 'recordings.previewExtraction'] as const;

/**
 * Place de chaque capacité qui n'est pas hors grille par règle (G1a, relue une à une sur la tête `a851eeaa8` ; les
 * totaux sont au journal de la fiche, plus dans le code). Rangée par place, pour qu'une méthode classée deux fois se voie ; figée par l'instantané
 * de `tests/unit/equipe-droits-g1a-compilation.test.ts`. Une méthode absente n'est accordée par aucune case (règle 1).
 *
 * **Procédure pour les autres chantiers (demande G1a-D1)** : une session qui ajoute une méthode lui donne ici sa place
 * (une ligne ; « hors-grille » si elle ne sait pas), par un passage nommé comme pour `catalog.ts`, ou la coordination le
 * fait au moment C ; EQUIPE-DROITS relit ces places avant G1b. Dans le doute, une capacité est hors grille (D-267).
 *
 * Choix relus (journal de la fiche) : le socle ne garde, en lecture, que ce qui ne rend aucune donnée d'un sujet, et en
 * écriture seulement `GRID_OWN_TIME_WRITES` (réponse 15 ; « Temps : Modifier » = les heures des autres) ; `resources.person`,
 * les écritures `people.*`, `search.run` (accordée à tout compte actif par `anyAccount`, pas par la grille), le portefeuille,
 * les réglages de la synchronisation et du compte Microsoft 365 du poste sont hors grille ; `people.list` a sa place à elle
 * (`personnes`, G1b-1, réponse 28 : lecture seule, dès qu'une ligne d'éléments est au moins sur Modifier) ; le visa d'un document se lit sur
 * Voir et s'écrit sur Valider de `documents` (décision de la coordination) ; une méthode de rejeu (`equivalentTo`) a la
 * place de sa source ; les exports d'une vue, d'un tableau, de la frise et du tableau de bord sont de la famille E (ils
 * mêlent tous les éléments).
 */
export const GRID_CAPABILITY_PLACES: Readonly<Partial<Record<GridPlaceKey, readonly string[]>>> = {
  'projet:view': [
    'analysis.exportPdf', 'analysis.get', 'analysis.list', 'communications.copy', 'communications.list', 'mailsend.phrase', 'projects.columnValues', 'projects.get',
    'report.exportDeck', 'report.exportPdf', 'report.exportWord', 'report.get', 'report.latest', 'report.list', 'survey.exportResults', 'survey.get', 'survey.list', 'survey.results',
  ],
  'projet:edit': [
    'analysis.archive', 'analysis.create', 'analysis.restore', 'analysis.update', 'automation.archiveButton', 'automation.archiveRepeat', 'automation.restoreButton',
    'automation.restoreRepeat', 'automation.saveButton', 'automation.saveRepeat', 'automation.setPaused', 'board.archiveColumn', 'board.copyColumn', 'board.createColumn',
    'board.createColumns', 'board.removeColumn', 'board.resetDisplay', 'board.restoreColumn', 'board.setDisplay', 'board.setIntakeColumn', 'board.setLimit',
    'board.updateColumn', 'communications.archive', 'communications.copyStandard', 'communications.create', 'communications.update', 'label.remove', 'label.update',
    'mailsend.setProjectPhrase', 'projects.update', 'report.create', 'report.record', 'report.remove', 'report.update', 'rule.archive', 'rule.create', 'rule.restore',
    'rule.setCap', 'rule.update', 'survey.answer', 'survey.castBallot', 'survey.checkUrn', 'survey.close', 'survey.copy', 'survey.create', 'survey.exportForm',
    'survey.exportResponses', 'survey.importResponse', 'survey.open', 'survey.recordClosing', 'survey.remove', 'survey.removeResponse', 'survey.responses', 'survey.update',
  ],
  'phases:view': ['baselines.compare', 'baselines.list', 'phases.overview', 'projects.closureOverview'],
  'phases:edit': ['phases.assignRole', 'phases.plan'],
  'phases:validate': ['baselines.apply', 'baselines.capture', 'phases.decide', 'projects.close', 'projects.reopen'],
  'risques:view': ['risks.config', 'risks.register'],
  'budget:view': ['finance.budget', 'finance.config', 'finance.earnedValue', 'finance.exportBudget', 'procurement.config', 'procurement.summary'],
  'temps:view': ['finance.capacities', 'finance.workload', 'planning.workdays', 'resources.project'],
  'temps:edit': ['finance.setCapacity', 'resources.assign', 'timesheets.erasePerson', 'timesheets.setFor'],
  'temps:validate': ['timesheets.approve', 'timesheets.refuse', 'timesheets.setReviewSettings', 'timesheets.unapprove'],
  'reunions:view': [
    'meetings.checkProposal', 'meetings.config', 'meetings.examples', 'meetings.exportMinutes', 'meetings.get', 'meetings.list', 'meetings.minutesSource', 'meetings.preparation',
    'meetings.slideDeck',
  ],
  'reunions:edit': [
    'meetings.addAgendaPoint', 'meetings.addAttachment', 'meetings.addParticipant', 'meetings.createProposal', 'meetings.generateMinutes', 'meetings.moveAgendaPoint',
    'meetings.removeAgendaPoint', 'meetings.removeAttachment', 'meetings.removeParticipant', 'meetings.restoreAttachmentFile', 'meetings.saveMinutesDraft', 'meetings.schedule',
    'meetings.setMeetingType', 'meetings.setMinutesMode', 'meetings.setSpokenMark', 'meetings.updateAgendaPoint', 'meetings.updateNotes', 'meetings.updateParticipant',
  ],
  'reunions:validate': ['meetings.acceptProposal', 'meetings.publishMinutes', 'meetings.rejectProposal'],
  'enregistrements:view': [
    'providers.localEngine', 'recordingShares.authorization', 'recordingShares.autoRetention', 'recordingShares.content', 'recordingShares.copyFile',
    'recordingShares.flagConsentWithdrawn', 'recordingShares.grants', 'recordingShares.list', 'recordingShares.received', 'recordingShares.retire', 'recordings.audioData',
    'recordings.captures', 'recordings.list', 'recordings.meeting', 'recordings.previewSend', 'recordings.sendAllowed', 'recordings.transcript',
  ],
  'enregistrements:edit': [
    'recordingShares.preview', 'recordingShares.publish', 'recordingShares.purge', 'recordingShares.requestGrant', 'recordingShares.stop', 'recordings.abortCapture',
    'recordings.appendCapture', 'recordings.correctTranscript', 'recordings.importAudio', 'recordings.pauseCapture', 'recordings.recordConsent', 'recordings.recoverCapture',
    'recordings.resumeCapture', 'recordings.startCapture', 'recordings.stopCapture', 'recordings.transcribe',
  ],
  'documents:view': [
    'docReview.list', 'documents.checkFolder', 'documents.divergences', 'documents.exportDiagram', 'documents.exportDiagramPng', 'documents.exportOfficeFile',
    'documents.exportPdf', 'documents.exportPlanningPdf', 'documents.exportProjectXml', 'documents.get', 'documents.getFolder', 'documents.inspectFile', 'documents.list',
    'documents.listDiagrams', 'documents.pathToOpen', 'documents.previewFile', 'documents.previewPdf', 'documents.previewTemplate', 'documents.readDiagram',
    'documents.reusePlan', 'documents.reuseSources', 'documents.search', 'documents.sources', 'documents.viewVersion', 'sync.contentDeliveries',
  ],
  'documents:edit': [
    'documents.applyDivergence', 'documents.createDiagram', 'documents.generate', 'documents.importFile', 'documents.importVersion', 'documents.recordCreation',
    'documents.recordVersion', 'documents.saveDiagramVersion', 'documents.setArchived', 'documents.syncExternal',
  ],
  'documents:validate': ['docReview.changeVisa', 'docReview.close', 'docReview.giveVisa', 'docReview.inscribeVisa', 'docReview.open', 'docReview.withdraw'],
  'historique:view': ['backup.auditExportCsv', 'backup.auditQuery', 'history.list'],
  'import:view': [
    'connectors.analyse', 'connectors.catalog', 'connectors.get', 'connectors.getSync', 'connectors.inspect', 'connectors.list', 'connectors.m365Accounts',
    'connectors.m365Sends', 'connectors.mailAccounts', 'connectors.mailSends', 'connectors.syncs', 'imports.exportReport', 'imports.get', 'imports.list',
    'imports.mappings.list', 'imports.preview', 'imports.scanDocuments',
  ],
  'import:edit': [
    'connectors.apply', 'connectors.archive', 'connectors.create', 'connectors.m365Agenda', 'connectors.m365InvitePreview', 'connectors.m365InviteSend',
    'connectors.m365MailPreview', 'connectors.m365MailSend', 'connectors.run', 'connectors.testRemote', 'connectors.update', 'imports.apply', 'imports.execute',
    'imports.mappings.delete', 'imports.mappings.save', 'imports.recordDocuments', 'imports.revert',
  ],
  'ia:view': [
    'assistantFill.marks', 'assistantFill.preview', 'assistantSettings.dataClasses', 'providers.askPreview', 'providers.askRuns', 'providers.catalog', 'providers.get',
    'providers.list', 'providers.preview', 'providers.runs', 'recordings.previewExtraction',
  ],
  'ia:edit': ['assistantFill.fill', 'assistantFill.undo', 'providers.ask', 'providers.run', 'recordingShares.publishProposals', 'recordings.extractActions'],
  'elements:view': [
    'automation.list', 'board.get', 'board.getArchive', 'board.getDone', 'board.getTemplates', 'cardfile.counts', 'cardfile.list', 'checklist.counts', 'checklist.list',
    'comment.counts', 'comment.list', 'documents.exportBoardPdf', 'documents.exportDashboard', 'documents.exportTimelinePdf', 'documents.exportView',
    'items.availableTransitions', 'items.get', 'label.get', 'rule.list', 'rule.listFired', 'shell.openPath', 'shell.showItemInFolder',
  ],
  'elements:edit': [
    'automation.beginRun', 'automation.finishRun', 'automation.markUndone', 'automation.setDueRepeat', 'board.archiveCards', 'board.archiveColumnCards',
    'board.archiveTemplate', 'board.moveAllCards', 'board.moveCards', 'board.placeCard', 'board.restoreCards', 'board.restoreTemplate', 'board.saveTemplate',
    'board.setDone', 'board.sortColumn', 'cardfile.add', 'cardfile.remove', 'checklist.add', 'checklist.addList', 'checklist.markConverted', 'checklist.move',
    'checklist.moveList', 'checklist.remove', 'checklist.removeList', 'checklist.rename', 'checklist.renameList', 'checklist.setDetails', 'checklist.toggle', 'comment.add',
    'comment.edit', 'comment.remove', 'items.create', 'items.delete', 'items.reorder', 'items.restore', 'items.setParent', 'items.transition', 'items.update',
    'label.attach', 'label.create', 'label.detach', 'label.setOnCards', 'proposals.create', 'rule.begin', 'rule.claimFired', 'rule.finish', 'rule.skip',
  ],
  'elements:validate': ['proposals.accept', 'proposals.reject'],
  listes: ['items.list', 'links.list', 'proposals.list'],
  liens: ['links.create', 'links.delete', 'links.update'],
  socle: [
    'boardmodel.list', 'documents.converterStatus', 'documents.getTemplate', 'documents.library', 'documents.listTemplates', 'documents.oneStatus', 'imports.accessStatus',
    'imports.odbStatus', 'methods.get', 'methods.list', 'packs.get', 'packs.list', 'packs.read', 'packs.resolveTemplates', 'projects.list',
    ...GRID_OWN_TIME_WRITES,
  ],
  personnes: ['people.list'],
  'hors-grille': [
    'access.projectReaderCount', 'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test',
    'extensions.origins', 'extensions.panelAction', 'extensions.panels', 'hosting.localStatus', 'methods.archivedDrafts', 'people.add', 'people.markDistinct',
    'people.merge', 'people.remove', 'people.rename', 'people.setAccount', 'people.unmarkDistinct', 'people.unmerge', 'portfolio.dependencies',
    'portfolio.exportDependenciesVsdx', 'portfolio.setScore', 'portfolio.targets', 'projects.archive', 'projects.delete', 'projects.migrate', 'projects.migrationPlan',
    'projects.migrations', 'projects.resolutions', 'projects.resolveLeftBehind', 'projects.restore', 'projects.revertMigration', 'projects.unarchive',
    'report.latestByProject', 'resources.person', 'search.run', 'survey.readForm', 'survey.writeResponseFile', 'sync.profiles', 'sync.status', 'sync.test',
  ],
};

let placeIndex: ReadonlyMap<string, GridPlaceKey> | null = null;

/**
 * Place d'une capacité : celle de la table, sinon « hors-grille » si la règle l'y met, sinon `undefined` (non classée :
 * accordée par aucune case). Une méthode classée deux fois garde la première place lue ; l'instantané la signale.
 */
export function gridPlaceOf(method: string, rule: Pick<CapabilityPrecision, 'nature' | 'always' | 'target' | 'anyScope'> | undefined): GridPlaceKey | undefined {
  if (!placeIndex) {
    const index = new Map<string, GridPlaceKey>();
    for (const [key, methods] of Object.entries(GRID_CAPABILITY_PLACES) as [GridPlaceKey, readonly string[]][]) for (const m of methods) if (!index.has(m)) index.set(m, key);
    placeIndex = index;
  }
  const listed = placeIndex.get(method);
  if (listed) return listed;
  return rule && outsideGridByRule(rule) ? 'hors-grille' : undefined;
}

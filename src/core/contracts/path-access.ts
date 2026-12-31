/**
 * CONTRAT PARTAGÉ — chemins hors de l'espace reçus de l'écran (constat SEC-N11 de l'audit du 16/12/2026, D-425).
 *
 * Règle : la partie locale ne lit ni n'écrit, pour l'écran, un fichier ou un dossier situé **hors de l'espace ouvert** (et
 * hors de son dossier des documents) que s'il a été **choisi par la personne dans une fenêtre du système** pendant la
 * session : fenêtre « Ouvrir », « Enregistrer sous », choix d'un dossier, ou confirmation explicite d'un chemin tapé
 * (`shell.confirmPath`). Ces fenêtres sont posées par le processus principal ; la partie locale note le chemin qu'il
 * rend (accord de courte durée) et refuse tout autre chemin (`FORBIDDEN`, `details.reason = 'path_not_chosen'`). Un
 * fichier qui est un lien symbolique est refusé (`VALIDATION`), même choisi.
 *
 * Les clés de chemin suivent la règle de nommage de `capture.ts` (`LOCAL_PATH_PARAM`) ; chaque méthode qui en porte une
 * est classée ici : gardée (`GUARDED_PATH_PARAMS`, accès demandé par clé) ou laissée hors de la garde avec sa raison
 * (`UNGUARDED_PATH_PARAMS`). Un essai (`tests/unit/sec-n11-chemins.test.ts`) refuse une méthode à chemin non classée.
 */

/**
 * Accès demandé par un paramètre de chemin :
 * - `read` : lire un fichier ; `write` : écrire (créer ou remplacer) un fichier ;
 * - `readDir` : lire un dossier et son contenu ; `writeDir` : écrire dans un dossier (destination réglée, dossier des documents).
 */
export type PathAccess = 'read' | 'write' | 'readDir' | 'writeDir';
export const PATH_ACCESSES: readonly PathAccess[] = ['read', 'write', 'readDir', 'writeDir'];

/** Raison du refus d'un chemin non choisi (`FORBIDDEN`) : l'écran peut demander la confirmation du principal (`shell.confirmPath`). */
export const PATH_NOT_CHOSEN = 'path_not_chosen';

/** Détails du refus d'un chemin non choisi. */
export interface PathNotChosenDetails {
  reason: typeof PATH_NOT_CHOSEN;
  /** Paramètre refusé (`sourcePath`, `targetPath`…). */
  key: string;
  path: string;
  access: PathAccess;
}

/** Durée d'un accord donné par une fenêtre du système : 2 heures après le choix ou le dernier usage (choix du propriétaire, D-461). */
export const PATH_GRANT_TTL_MS = 2 * 60 * 60 * 1000;

/** Plafond d'un accord, quels que soient ses usages : 8 heures après le choix (D-461). Choisir à nouveau donne un nouvel accord. */
export const PATH_GRANT_MAX_MS = 8 * 60 * 60 * 1000;

/** Méthodes du processus principal qui rendent un chemin choisi par la personne (fenêtres du système). */
export const PATH_CHOICE_METHODS = ['shell.chooseFile', 'shell.chooseFiles', 'shell.chooseSaveFile', 'shell.chooseSaveTarget', 'shell.chooseDirectory', 'shell.confirmPath'] as const;

const R = 'read' as const;
const W = 'write' as const;
const RD = 'readDir' as const;
const WD = 'writeDir' as const;

/**
 * Usage d'un dossier choisi par « Parcourir… » (`shell.chooseDirectory`, paramètre `purpose` ; SAP-03, audit du 21/12/2026) :
 * l'accord donné par la fenêtre du système ne vaut que pour les paramètres de ce geste (`méthode.clé`), et seulement avec son
 * accès (lecture du contenu, ou lecture et écriture). Un dossier qui sert à créer, ouvrir ou restaurer un espace, ou à
 * déposer les mises à jour, ne donne aucun accord de contenu (ces méthodes ne passent pas par la garde) ; pour un espace, seul
 * le contrôle « dossier synchronisé, dossier profond » d'un dossier réseau ainsi choisi est permis (`WORKSPACE_LOCATION_PROBE`).
 * Sans `purpose` (ou avec un usage inconnu), aucun accord.
 */
export const DIRECTORY_PURPOSES = {
  /** Dossier des documents de l'espace (réglage, contrôle, ouverture, restauration). */
  documentsFolder: { access: WD, uses: ['documents.setFolder.folderPath', 'documents.checkFolder.folderPath', 'workspace.open.documentsFolderPath', 'workspace.openWithRecovery.documentsFolderPath', 'backup.restore.documentsFolderPath'] },
  /** Dossier propre à un projet (D-485) : contrôle, puis reprise par « Retrouver le dossier… ». */
  projectFolder: { access: WD, uses: ['projectfolder.check.folderPath', 'projectfolder.move.folderPath', 'projectfolder.relocate.folderPath', 'projectcopy.look.folderPath', 'projectcopy.open.folderPath', 'projectcopy.take.folderPath'] },
  /** Dossier partagé d'une équipe (D-536) : contrôle, création, entrée, changement de place. */
  teamFolder: { access: WD, uses: ['team.checkPlace.folderPath', 'team.create.folderPath', 'team.join.folderPath', 'team.movePlace.folderPath', 'team.sheetUse.folderPath'] },
  /** Dossier des copies de l'espace (sauvegarde programmée, copie immédiate). */
  backupDestination: { access: WD, uses: ['backup.scheduleSet.destination', 'backup.create.destination'] },
  /** Dossier où un rapport est déposé tout seul (D-1545). */
  reportDeposit: { access: WD, uses: ['portfolio.setReportDeposit.folderPath'] },
  /** Dossier de documents existants à importer : lu seulement (relevé du dossier, puis ajout de chaque fichier). */
  importDocuments: {
    access: RD,
    uses: ['imports.scanDocuments.directory', 'imports.recordDocuments.directory', 'documents.importFile.sourcePath', 'documents.importVersion.sourcePath'],
  },
  /** Dossier qui contient un modèle de transcription : lu seulement. */
  transcriptionModel: { access: RD, uses: ['providers.localModelImport.directory'] },
  /** Dossier d'un espace à créer, ouvrir ou restaurer : aucun accord. */
  workspaceLocation: { access: null, uses: [] },
  /** Dossier où sont déposées les mises à jour : aucun accord. */
  updatesFolder: { access: null, uses: [] },
} as const satisfies Readonly<Record<string, { access: 'readDir' | 'writeDir' | null; uses: readonly string[] }>>;
export type DirectoryPurpose = keyof typeof DIRECTORY_PURPOSES;
/** Seul usage d'un dossier choisi pour créer, ouvrir ou restaurer un espace : dire s'il est synchronisé (réseau compris). */
export const WORKSPACE_LOCATION_PROBE: readonly string[] = ['backup.checkDirectory.path'];
export const DIRECTORY_PURPOSE_NAMES = Object.keys(DIRECTORY_PURPOSES) as [DirectoryPurpose, ...DirectoryPurpose[]];

/**
 * Méthodes gardées : paramètre de chemin → accès. Lire : documents importés, sauvegardes à contrôler ou restaurer,
 * extensions, imports, packs, pièces jointes, sons, questionnaires. Écrire : tous les exports, sauvegardes, journal technique.
 * Dossiers : dossier des documents, destination de la sauvegarde programmée, dossier de documents à importer, modèle de transcription.
 */
export const GUARDED_PATH_PARAMS: Readonly<Record<string, Readonly<Record<string, PathAccess>>>> = {
  // Documents
  'documents.importFile': { sourcePath: R },
  'documents.importVersion': { sourcePath: R },
  'documents.importTemplate': { sourcePath: R },
  'documents.importTemplateVersion': { sourcePath: R },
  'documents.inspectFile': { sourcePath: R },
  'documents.readMergeList': { sourcePath: R },
  'documents.readPageFile': { sourcePath: R },
  'documents.readVisioFile': { sourcePath: R },
  'documents.prepareFileOpen': { path: R },
  'documents.setFolder': { folderPath: WD },
  'documents.checkFolder': { folderPath: WD },
  'documents.exportBoardPdf': { targetPath: W },
  'documents.exportDashboard': { targetPath: W },
  'documents.exportDiagram': { targetPath: W },
  'documents.exportDiagramPng': { targetPath: W },
  'documents.exportGanttPdf': { targetPath: W },
  'documents.exportMethod': { targetPath: W },
  'documents.exportNative': { targetPath: W },
  'documents.exportOfficeFile': { targetPath: W },
  'documents.exportOriginal': { targetPath: W },
  'documents.exportPdf': { targetPath: W },
  'documents.exportPlanningPdf': { targetPath: W },
  'documents.exportPortfolio': { targetPath: W },
  'documents.exportRegister': { targetPath: W },
  'documents.exportSheet': { targetPath: W },
  'documents.exportProjectPlanXml': { targetPath: W },
  'documents.exportProjectXml': { targetPath: W },
  'documents.exportTemplateFile': { targetPath: W },
  'template.exportFile': { targetPath: W },
  'template.readFile': { filePath: R },
  'documents.exportTimelinePdf': { targetPath: W },
  'documents.exportView': { targetPath: W },
  // Sauvegarde et restauration
  'backup.create': { destination: W },
  'backup.inspect': { path: R },
  'backup.restore': { path: R, documentsFolderPath: WD },
  'backup.exportData': { destination: W },
  'backup.exportProjectDossier': { destination: W },
  'backup.verifyProjectDossier': { path: R, destination: W },
  'backup.openEncryptedExport': { path: R, destination: W },
  'backup.auditExportCsv': { destination: W },
  'people.exportEverything': { destination: W },
  'people.openEverything': { path: R, destination: W },
  'backup.scheduleSet': { destination: WD },
  // `source` : fichier ou sauvegarde de remplacement (nom hors de la règle de nommage, gardé ici explicitement).
  'backup.replaceDamagedFile': { source: R },
  // Fichier à ajouter dans l'application Claude (D-742)
  'assistantReading.saveClaudeFile': { targetPath: W },
  // Extensions, packs, Studio
  'extensions.inspect': { path: R },
  'extensions.install': { path: R },
  'extensions.create': { targetPath: W },
  'packs.read': { path: R },
  'packs.import': { path: R },
  'packs.export': { path: W },
  'studio.readPack': { path: R },
  'studio.importPack': { path: R },
  'studio.exportPack': { path: W },
  // Imports
  'imports.preview': { sourcePath: R },
  'imports.execute': { sourcePath: R },
  'imports.previewBoard': { sourcePath: R },
  'imports.executeBoard': { sourcePath: R },
  'imports.exportReport': { targetPath: W },
  'imports.scanDocuments': { directory: RD },
  'imports.recordDocuments': { directory: RD },
  // Autres lectures et exports
  'cardfile.add': { sourcePath: R },
  'procurement.readInvoice': { sourcePath: R },
  'meetings.addAttachment': { sourcePath: R },
  'meetings.exportMinutes': { targetPath: W },
  'meetings.exportBriefing': { targetPath: W },
  'recordings.importAudio': { sourcePath: R },
  'recordings.importTranscript': { sourcePath: R },
  'recordings.exportAudio': { targetPath: W },
  'providers.transcribe': { localWavPath: R },
  'providers.localModelImport': { directory: RD },
  'survey.readForm': { filePath: R },
  'form.readResponse': { filePath: R },
  'form.acceptResponse': { filePath: R },
  'form.exportFile': { targetPath: W },
  'visits.exportSheet': { targetPath: W },
  'visits.readNotes': { filePath: R },
  'visits.importNotes': { filePath: R },
  'sitelog.exportSheet': { targetPath: W },
  'sitelog.readNotes': { filePath: R },
  'sitelog.importNotes': { filePath: R },
  'guests.exportDoor': { targetPath: W },
  'guests.readArrivals': { filePath: R },
  'guests.importArrivals': { filePath: R },
  'myday.exportPage': { targetPath: W },
  'survey.importResponse': { filePath: R },
  'survey.exportForm': { targetPath: W },
  'survey.exportResponses': { targetPath: W },
  'survey.exportResults': { targetPath: W },
  'survey.writeResponseFile': { targetPath: W },
  'report.exportDeck': { targetPath: W },
  'report.followWrite': { targetPath: W },
  'portfolio.setReportDeposit': { folderPath: WD },
  'report.exportPdf': { targetPath: W },
  'report.exportWord': { targetPath: W },
  'retention.exportRegister': { targetPath: W },
  'analysis.exportPdf': { targetPath: W },
  'finance.exportBudget': { targetPath: W },
  'portfolio.exportDependenciesVsdx': { targetPath: W },
  'projectfile.build': { filePath: W },
  // Fichier du projet reçu (SAP-02, audit du 21/12/2026) : celui que liste la partie locale est dans le dossier partagé, rangé
  // dans le dossier des documents, donc accepté sans question ; tout autre chemin doit avoir été choisi (rien n'est lu avant).
  'projectfile.inspect': { filePath: R },
  'projectfile.recognize': { filePath: R },
  'projectfile.take': { filePath: R },
  'projectfile.apply': { filePath: R },
  // Dossier propre à un projet (D-485)
  'projectfolder.check': { folderPath: WD },
  'projectfolder.move': { folderPath: WD },
  'projectfolder.relocate': { folderPath: WD },
  'projectfolder.findFile': { filePath: R },
  'projectcopy.look': { folderPath: WD },
  'projectcopy.open': { folderPath: WD },
  'projectcopy.take': { folderPath: WD },
  // Dossier partagé d'une équipe (D-536)
  'team.checkPlace': { folderPath: WD },
  'team.create': { folderPath: WD },
  'team.join': { folderPath: WD },
  'team.movePlace': { folderPath: WD },
  'team.sheetUse': { folderPath: WD },
  // Fichier d'échange d'une connexion : choisi par la personne (« Parcourir… » ou chemin tapé puis autorisé), puis lu et
  // écrit par la synchronisation, qui est son rôle ; le fichier déjà réglé d'une connexion est reconnu sans question.
  'connectors.inspect': { filePath: R },
  'connectors.create': { filePath: R },
  'connectors.update': { filePath: R },
  'workspace.open': { documentsFolderPath: WD },
  'workspace.openWithRecovery': { documentsFolderPath: WD },
  'connectors.m365Agenda': { filePath: W },
  'connectors.m365Fetch': { targetPath: W },
  'connectors.googleAgenda': { filePath: W },
  'connectors.storageFetch': { targetPath: W },
  'techlog.export': { path: W },
};

/**
 * Paramètres de chemin laissés hors de la garde, avec leur raison (`méthode` entière ou `méthode.clé`). Les limites sont
 * reprises dans `docs/decisions/D-425.md`.
 */
export const UNGUARDED_PATH_PARAMS: Readonly<Record<string, string>> = {
  'shell.chooseFiles': 'chemin proposé à la fenêtre du système (`defaultPath`), rien n’est lu',
  'shell.chooseFile': 'chemin proposé à la fenêtre du système (`defaultPath`), rien n’est lu',
  'shell.chooseSaveFile': 'chemin proposé à la fenêtre du système (`defaultPath`), rien n’est écrit',
  'shell.chooseSaveTarget': 'chemin proposé à la fenêtre du système (`defaultPath`), rien n’est écrit',
  'shell.chooseDirectory': 'chemin proposé à la fenêtre du système (`defaultPath`)',
  'shell.confirmPath': 'confirmation elle-même, posée par le processus principal',
  'shell.openPath': 'confiné par le processus principal à l’espace ouvert et à son dossier des documents',
  'shell.showItemInFolder': 'confiné par le processus principal à l’espace ouvert, à son dossier des documents et aux aperçus',
  'shell.setUpdateSettings': 'limite : dossier de mise à jour réglé à la main ; l’installateur lu doit porter un avis signé',
  'workspace.create': 'limite : création d’un espace (dossier vide ou nouveau), geste d’entrée de l’accueil',
  'workspace.open.directory': 'limite : ouverture d’un espace, geste d’entrée de l’accueil ; l’espace ouvert devient la zone de confiance',
  'workspace.openWithRecovery.directory': 'limite : ouverture d’un espace, comme `workspace.open.directory`',
  'workspace.forgetRecent': 'retire un chemin de la liste des espaces récents, aucun fichier lu ni écrit',
  'workspace.allowMount': 'autorisation d’un dossier déjà refusé, donnée explicitement par la personne (D-234)',
  'workspace.forgetMount': 'retire une autorisation, aucun fichier lu ni écrit',
  'vault.create': 'limite : coffre à mots de passe du poste (.posvault), créé à l’emplacement choisi',
  'vault.declare': 'limite : coffre à mots de passe du poste (.posvault) déclaré',
  'backup.checkDirectory': 'dit seulement si un dossier est synchronisé (appelé pendant la frappe) ; rien n’est lu ni écrit',
  'backup.declareFileLost': 'pièce de l’espace ouvert, cherchée dans la liste « Fichiers à vérifier »',
  'backup.replaceDamagedFile.path': 'pièce de l’espace ouvert, cherchée dans la liste « Fichiers à vérifier »',
  'backup.restore.directory': 'limite : dossier vide ou nouveau du nouvel espace, comme `workspace.create`',
  'backup.salvage.path': 'limite : dossier d’un espace dont l’ouverture vient d’être refusée, comme `workspace.open.directory` ; lu seulement',
  'backup.salvage.directory': 'limite : dossier vide ou nouveau du nouvel espace, comme `workspace.create`',
};

/**
 * Paramètres laissés hors de la garde mais dont un **chemin réseau** Windows (`\\serveur\partage`) est refusé s'il n'a pas
 * été choisi (SAP-02) : la méthode lirait son chemin réel et contacterait le serveur avant tout choix de la personne. Un
 * chemin réseau dans l'espace ou son dossier des documents, ou couvert par un accord, reste accepté ; un chemin du poste,
 * jamais refusé ici.
 */
export const NETWORK_GUARDED_PATH_PARAMS: Readonly<Record<string, readonly string[]>> = {
  'backup.checkDirectory': ['path'],
};

/** Paramètres gardés d'une méthode (`{}` si aucun). */
export function guardedPathParams(method: string): Readonly<Record<string, PathAccess>> {
  return Object.prototype.hasOwnProperty.call(GUARDED_PATH_PARAMS, method) ? GUARDED_PATH_PARAMS[method]! : {};
}

/** Vrai si la méthode a au moins un paramètre de chemin gardé, ou dont un chemin réseau non choisi est refusé (SAP-02). */
export function isPathGuarded(method: string): boolean {
  return Object.prototype.hasOwnProperty.call(GUARDED_PATH_PARAMS, method) || Object.prototype.hasOwnProperty.call(NETWORK_GUARDED_PATH_PARAMS, method);
}

/** Refus d'un chemin non choisi, lu des détails d'une erreur ; `null` pour tout autre refus. */
export function pathNotChosenOf(code: string, details: unknown): PathNotChosenDetails | null {
  const d = details as Partial<Record<keyof PathNotChosenDetails, unknown>> | undefined;
  if (code !== 'FORBIDDEN' || !d || d.reason !== PATH_NOT_CHOSEN) return null;
  if (typeof d.key !== 'string' || typeof d.path !== 'string' || d.path === '') return null;
  if (typeof d.access !== 'string' || !(PATH_ACCESSES as readonly string[]).includes(d.access)) return null;
  return { reason: PATH_NOT_CHOSEN, key: d.key, path: d.path, access: d.access as PathAccess };
}

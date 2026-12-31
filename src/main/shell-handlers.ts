/** Capacités natives du shell desktop (dialogues, ouverture de fichiers) — contrat ShellApi. */
import { clipboard, ClipboardItem, dialog, shell, type BrowserWindow, type MessageBoxOptions, type MessageBoxReturnValue, type SaveDialogOptions, type SaveDialogReturnValue } from 'electron';
import { existsSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, isAbsolute, relative, resolve, sep } from 'node:path';
import type { ShellApi } from '../core/contracts/api';
import { CHOSEN_FILES_MAX, type SaveTarget } from '../core/contracts/api/shell';
import { DIRECTORY_PURPOSES, type DirectoryPurpose, type PathAccess } from '../core/contracts/path-access';
import { PosError } from '../core/contracts/errors';
import type { Handlers } from '../backend/modules/types';
import { LENT_PREFIX, PREVIEW_PREFIX } from '../backend/util/private-dir';
import { isNetworkPath, isWithinAnyRoot, realPathOf } from '../backend/util/paths';
import { relationOf } from '../backend/util/folder-relation';
import { broadFolderOf } from '../backend/util/system-folders';
import type { BoardDesktopReminders } from './board-reminders';
import type { DesktopReminders } from './desktop-reminders';
import type { FormPreview } from './form-preview-host';
import type { KeyShortcuts } from './key-shortcuts';
import type { QuickWindow } from './quick-window';
import type { SecretClipboard } from './secret-clipboard';
import { UpdateError, type AppUpdater } from './updates/updater';
import { canOpenDirectly, isProgramFile, NOT_OPENABLE_REFUSAL, PROGRAM_OPEN_REFUSAL } from '../core/documents/program-files';
import { RICH_LINK_REFUSAL, safeRichLink } from '../core/domain/rich-text-links';


/** Partie de `dialog` utilisée : remplaçable dans les tests. */
export interface SaveDialogs {
  showSaveDialog(window: BrowserWindow, options: SaveDialogOptions): Promise<SaveDialogReturnValue>;
  showSaveDialog(options: SaveDialogOptions): Promise<SaveDialogReturnValue>;
  showMessageBox(window: BrowserWindow, options: MessageBoxOptions): Promise<MessageBoxReturnValue>;
  showMessageBox(options: MessageBoxOptions): Promise<MessageBoxReturnValue>;
}

/**
 * Choix de la destination d'un export (décision R-41, mécanisme commun V7-08, LIV-20260930-1540-R ; lot R3 du
 * chantier R). Windows et macOS demandent d'eux-mêmes « remplacer ? » avant de rendre un nom existant ; sous Linux, la
 * question est demandée à la fenêtre (`showOverwriteConfirmation`). Sur toute autre plateforme, l'application demande
 * elle-même avant de rendre la destination ; « Annuler » équivaut à renoncer (`null`). Aucun fichier n'est écrit
 * ici : le service contrôle et écrit par `src/backend/util/export-target.ts`.
 */
export async function chooseSaveTarget(
  dialogs: SaveDialogs,
  window: BrowserWindow | undefined,
  p: { title?: string | undefined; defaultPath?: string | undefined; filters?: { name: string; extensions: string[] }[] | undefined } | undefined,
  platform: NodeJS.Platform = process.platform,
): Promise<SaveTarget | null> {
  const opts: SaveDialogOptions = {
    title: p?.title ?? 'Enregistrer sous',
    ...(p?.defaultPath && localDefaultPath(p.defaultPath) ? { defaultPath: p.defaultPath } : {}),
    ...(p?.filters ? { filters: p.filters } : {}),
    properties: ['showOverwriteConfirmation', 'createDirectory'],
  };
  const r = window ? await dialogs.showSaveDialog(window, opts) : await dialogs.showSaveDialog(opts);
  if (r.canceled || !r.filePath) return null;
  const path = r.filePath;
  if (!existsSync(path) || statSync(path).isDirectory()) return { path, replaceConfirmed: false };
  if (platform === 'win32' || platform === 'darwin' || platform === 'linux') return { path, replaceConfirmed: true };
  const box: MessageBoxOptions = {
    type: 'question',
    buttons: ['Remplacer', 'Annuler'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: 'Fichier existant',
    message: `« ${basename(path)} » existe déjà.`,
    detail: 'Le remplacer par cet export ? Le contenu actuel du fichier sera perdu.',
  };
  const answer = window ? await dialogs.showMessageBox(window, box) : await dialogs.showMessageBox(box);
  return answer.response === 0 ? { path, replaceConfirmed: true } : null;
}

/** Partie de `shell` utilisée pour ouvrir une adresse : remplaçable dans les tests. */
export interface ExternalOpener {
  openExternal(url: string): Promise<void>;
}

/**
 * Confirmation avant d'ouvrir le lien d'une description (EDITEUR, EDITEUR-D1, CH-129), posée par le processus principal : elle tient
 * même si l'écran est compromis. L'adresse est rejugée ici par la règle unique du noyau ; refusée, aucune fenêtre n'est posée. Le
 * message montre l'hôte RÉEL (ou l'adresse de courriel), le détail l'adresse complète normalisée, jamais coupée ; « Ne pas ouvrir »
 * est le choix par défaut et celui d'Échap. Rend l'adresse normalisée à ouvrir, ou `null`. Rien n'est ouvert ici.
 */
export async function confirmOpenExternal(dialogs: Pick<SaveDialogs, 'showMessageBox'>, window: BrowserWindow | undefined, href: string): Promise<string | null> {
  const link = safeRichLink(href);
  if (!link) return null;
  const where = link.kind === 'mail' ? 'Ce lien ouvre votre messagerie.' : 'Ce lien ouvre votre navigateur.';
  const box: MessageBoxOptions = {
    type: link.insecure ? 'warning' : 'question',
    buttons: ['Ouvrir', 'Ne pas ouvrir'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: 'Ouvrir un lien',
    message: link.kind === 'mail' ? `Écrire à ${link.shown} ?` : `Ouvrir ${link.shown} ?`,
    detail: `${link.href}\n\n${where}${link.insecure ? '\nAdresse non chiffrée : ce que vous y envoyez peut être lu en chemin.' : ''}`,
  };
  const answer = window ? await dialogs.showMessageBox(window, box) : await dialogs.showMessageBox(box);
  return answer.response === 0 ? link.href : null;
}

/**
 * Gestionnaire de `shell.openExternal` : adresse rejugée (refus `FORBIDDEN` sans fenêtre), une seule confirmation à la fois (un appel
 * pendant qu'une est ouverte rend `{ opened: false }`), puis ouverture de la forme normalisée calculée ICI, jamais de la chaîne reçue.
 */
export function createOpenExternal(
  dialogs: Pick<SaveDialogs, 'showMessageBox'>,
  opener: ExternalOpener,
  getWindow: () => BrowserWindow | null,
): (p: { url: string }) => Promise<{ opened: boolean }> {
  let confirming = false;
  return async (p) => {
    if (!safeRichLink(p.url)) throw new PosError('FORBIDDEN', `Cette adresse ne peut pas être ouverte. ${RICH_LINK_REFUSAL}`);
    if (confirming) return { opened: false };
    confirming = true;
    try {
      const href = await confirmOpenExternal(dialogs, getWindow() ?? undefined, p.url);
      if (!href) return { opened: false };
      try {
        await opener.openExternal(href);
      } catch {
        throw new PosError('INTERNAL', 'Impossible d’ouvrir ce lien : aucune application du poste ne l’a pris en charge.');
      }
      return { opened: true };
    } finally {
      confirming = false;
    }
  };
}

/** Phrase de la confirmation d'un chemin, selon l'accès demandé. */
const CONFIRM_PATH_TEXT: Record<PathAccess, { title: string; message: string }> = {
  read: { title: 'Lire un fichier', message: 'Autoriser Project OS à lire ce fichier ?' },
  write: { title: 'Écrire un fichier', message: 'Autoriser Project OS à écrire ce fichier ?' },
  readDir: { title: 'Lire un dossier', message: 'Autoriser Project OS à lire ce dossier et son contenu ?' },
  writeDir: { title: 'Écrire dans un dossier', message: 'Autoriser Project OS à écrire dans ce dossier ?' },
};

/**
 * Gestionnaire de `shell.confirmPath` (SEC-N11, D-425) : un chemin hors de l'espace qui n'a pas été choisi dans une fenêtre du
 * système (chemin tapé, chemin gardé par un écran) n'est lu ou écrit qu'après cette confirmation, posée ICI, dans le processus
 * principal : elle tient même si l'écran est compromis. Chemin complet exigé ; le chemin montré est celui qui est rendu (forme
 * normalisée, jamais coupée). « Annuler » est le choix par défaut et celui d'Échap ; une seule confirmation à la fois (un appel
 * pendant qu'une est ouverte rend `confirmed: false`). Rien n'est lu ni écrit ici.
 * Refus sans fenêtre : un chemin avec « .. » ; un dossier qui contient le dossier personnel (racine du disque système,
 * dossier des utilisateurs, dossier personnel lui-même), trop large pour un seul clic ; et, après trois « Annuler » en une
 * minute, toute nouvelle demande jusqu'à la fin de cette minute (un écran compromis ne peut pas reposer la question en boucle).
 * Suites de la relecture : un chemin réseau Windows tapé est refusé avant tout accès (le toucher contacterait le serveur) ;
 * la racine d'un disque, un point de montage général ou un dossier du système est trop large lui aussi.
 */
export const CONFIRM_DOTDOT_REFUSAL = 'Écrivez le chemin complet sans « .. », ou choisissez l’emplacement avec « Parcourir… ».';
export const CONFIRM_TOO_WIDE_REFUSAL =
  'Ce dossier contient votre dossier personnel : il est trop large pour être autorisé d’un clic. Choisissez un dossier plus précis avec « Parcourir… ».';
export const CONFIRM_SYSTEM_REFUSAL =
  'Ce dossier est la racine d’un disque ou un dossier du système : il est trop large pour être autorisé d’un clic. Choisissez un dossier plus précis avec « Parcourir… ».';
export const CONFIRM_NETWORK_REFUSAL = 'Chemin réseau : choisissez-le avec « Parcourir… » plutôt que de le taper.';
export const CONFIRM_DECLINES_MAX = 3;

export const CONFIRM_DECLINES_WINDOW_MS = 60_000;

export function createConfirmPath(
  dialogs: Pick<SaveDialogs, 'showMessageBox'>,
  getWindow: () => BrowserWindow | null,
  opts: { home?: string; now?: () => number; platform?: NodeJS.Platform } = {},
): (p: { path: string; access: PathAccess }) => Promise<{ confirmed: boolean; path: string }> {
  let confirming = false;
  let declines: number[] = [];
  const now = opts.now ?? Date.now;
  return async (p) => {
    if (isNetworkPath(p.path, opts.platform ?? process.platform)) throw new PosError('VALIDATION', CONFIRM_NETWORK_REFUSAL, { path: p.path, network: true });
    if (!isAbsolute(p.path)) throw new PosError('VALIDATION', 'Indiquez le chemin complet (par exemple C:\\Dossier\\fichier.docx).');
    if (p.path.split(/[\\/]/).includes('..')) throw new PosError('VALIDATION', CONFIRM_DOTDOT_REFUSAL);
    const path = resolve(p.path);
    if (p.access === 'readDir' || p.access === 'writeDir') {
      // Règle commune des dossiers trop larges (`util/system-folders.ts`, D-461), reprise par la création et la restauration d'un
      // espace et par le dossier des documents.
      const broad = broadFolderOf(path, { home: opts.home ?? homedir(), ...(opts.platform ? { platform: opts.platform } : {}) });
      if (broad === 'home') throw new PosError('VALIDATION', CONFIRM_TOO_WIDE_REFUSAL, { path, tooWide: true });
      if (broad !== null) throw new PosError('VALIDATION', CONFIRM_SYSTEM_REFUSAL, { path, tooWide: true });
    }
    declines = declines.filter((t) => now() - t < CONFIRM_DECLINES_WINDOW_MS);
    if (confirming || declines.length >= CONFIRM_DECLINES_MAX) return { confirmed: false, path };
    confirming = true;
    try {
      const text = CONFIRM_PATH_TEXT[p.access];
      const box: MessageBoxOptions = {
        type: 'question',
        buttons: ['Autoriser', 'Annuler'],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
        title: text.title,
        message: text.message,
        detail: `${path}\n\nCet emplacement est hors de l’Espace de travail et n’a pas été choisi dans une fenêtre « Ouvrir » ou « Enregistrer ». N’autorisez que si vous venez de le demander.`,
      };
      const w = getWindow() ?? undefined;
      const answer = w ? await dialogs.showMessageBox(w, box) : await dialogs.showMessageBox(box);
      if (answer.response !== 0) declines.push(now());
      return { confirmed: answer.response === 0, path };
    } finally {
      confirming = false;
    }
  };
}

/**
 * Chemin proposé à une fenêtre du système : un chemin réseau proposé par l'écran est retiré (SAP-02), la fenêtre l'ouvrirait
 * et contacterait le serveur avant tout choix de la personne.
 */
export function localDefaultPath(path: string | undefined, platform: NodeJS.Platform = process.platform): string | undefined {
  return path !== undefined && isNetworkPath(path, platform) ? undefined : path;
}

export const CHOSEN_HOME_REFUSAL =
  'Ce dossier contient votre dossier personnel : il est trop large. Choisissez un dossier plus précis, par exemple un sous-dossier de vos Documents. Rien n’a été lu ni écrit.';
export const CHOSEN_SYSTEM_REFUSAL =
  'Ce dossier est la racine du disque du système ou un dossier du système : il est trop large. Choisissez un dossier plus précis, par exemple un sous-dossier de vos Documents ou une clé USB. Rien n’a été lu ni écrit.';

/**
 * Dossier choisi par « Parcourir… » pour un geste qui en lit ou en écrit le contenu (SAP-03, choix du propriétaire du
 * 21/12/2026) : même règle que pour un chemin tapé (`broadFolderOf`, D-461) — dossier qui contient le dossier personnel,
 * racine du disque du système, dossier du système refusés avec une phrase claire ; la racine d'un autre disque ou d'un partage
 * (clé USB `E:\`, disque de données `D:\`) reste acceptée. Un dossier choisi pour créer, ouvrir ou restaurer un espace, ou pour
 * les mises à jour, n'est pas jugé ici (ces gestes ont leurs propres contrôles et ne donnent aucun accord).
 */
export function refuseBroadChosenFolder(folder: string, purpose: DirectoryPurpose | undefined, opts: { home?: string; platform?: NodeJS.Platform } = {}): void {
  if (purpose !== undefined && DIRECTORY_PURPOSES[purpose].access === null) return;
  const broad = broadFolderOf(folder, { allowRoot: true, home: opts.home ?? homedir(), ...(opts.platform ? { platform: opts.platform } : {}) });
  if (broad === 'home') throw new PosError('VALIDATION', CHOSEN_HOME_REFUSAL, { path: folder, tooWide: true });
  if (broad !== null) throw new PosError('VALIDATION', CHOSEN_SYSTEM_REFUSAL, { path: folder, tooWide: true });
}

/**
 * Confinement de `shell.showItemInFolder` (SEC-A-5) : fichiers de l'espace ouvert, comme `shell.openPath`, ou
 * aperçus produits par l'application — un fichier directement dans un dossier `PREVIEW_PREFIX` sous `tmpdir()`
 * (le `PreviewStore` n'y écrit jamais de sous-dossier) —, ou copie d'un contenu gardé (`isCopyToOpen`). Chemins réels dans les deux cas (liens résolus, casse
 * ignorée sous Windows).
 */
export function canShowItemInFolder(path: string, workspaceDir: string | null, tmpDir: string = tmpdir(), documentsDir: string | null = null, platform: NodeJS.Platform = process.platform): boolean {
  // « Dossier des documents » réglé sur ce poste (P4B) : ses fichiers s'ouvrent comme ceux de l'espace. Un chemin réseau
  // n'est comparé que sur son texte, jamais touché avant d'être reconnu (SAP-02) ; un aperçu n'est jamais sur le réseau.
  if (isWithinAnyRoot(path, [workspaceDir, documentsDir], platform)) return true;
  if (isNetworkPath(path, platform)) return false;
  const parts = partsUnder(tmpDir, path);
  return (parts.length === 2 && parts[0]!.startsWith(PREVIEW_PREFIX) && parts[1] !== '') || isCopyToOpen(path, tmpDir, platform);
}

/** Segments du chemin réel de `path` sous `dir` ; le premier est `..` s'il est ailleurs. */
function partsUnder(dir: string, path: string): string[] {
  const fold = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
  return relative(fold(realPathOf(dir)), fold(realPathOf(path))).split(sep);
}

/**
 * Copie en clair d'un contenu gardé chiffré (D-500), faite par la partie locale pour cette ouverture : un fichier dans un dossier
 * `copie-…` d'un dossier privé `LENT_PREFIX`, et nulle part ailleurs dans le dossier temporaire.
 */
export function isCopyToOpen(path: string, tmpDir: string = tmpdir(), platform: NodeJS.Platform = process.platform): boolean {
  if (isNetworkPath(path, platform)) return false;
  const parts = partsUnder(tmpDir, path);
  return parts.length === 3 && parts[0]!.startsWith(LENT_PREFIX) && parts[1]!.startsWith('copie-') && parts[2] !== '';
}

export function createShellHandlers(
  getWindow: () => BrowserWindow | null,
  getWorkspaceDir: () => string | null,
  secretClipboard: SecretClipboard,
  reminders?: DesktopReminders,
  getDocumentsDir: () => string | null = () => null,
  boardReminders?: BoardDesktopReminders,
  keyShortcuts?: KeyShortcuts,
  updater?: AppUpdater,
  getProjectFolders: () => readonly string[] = () => [],
  quickWindow?: Pick<QuickWindow, 'apply' | 'set' | 'hold'>,
  formPreview?: Pick<FormPreview, 'open'>,
): Handlers<keyof ShellApi & string> {
  const quick = () => {
    if (!quickWindow) throw new PosError('UNSUPPORTED', 'Le raccourci d’ajout n’est pas disponible ici.');
    return quickWindow;
  };
  const withWindow = <T>(fn: (w: BrowserWindow | undefined) => Promise<T>) => fn(getWindow() ?? undefined);
  // Une seule confirmation de lien à la fois pour toute la fenêtre : l'état est tenu ici, dans le processus principal.
  const openExternal = createOpenExternal(dialog, shell, getWindow);
  // Une seule confirmation de chemin à la fois (SEC-N11) : l'état est tenu ici, dans le processus principal.
  const confirmPath = createConfirmPath(dialog, getWindow);
  // Dossier de projet (D-485) : seul celui que le chemin désigne est regardé, pour ne pas toucher à un autre, peut-être coupé.
  const projectFolderOf = (path: string): string | null => getProjectFolders().find((folder) => ['inside', 'same'].includes(relationOf(path, folder))) ?? null;
  return {
    'shell.chooseDirectory': (p) =>
      withWindow(async (w) => {
        const opts = { title: p?.title ?? 'Choisir un dossier', defaultPath: localDefaultPath(p?.defaultPath), properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[] };
        const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts);
        const folder = r.canceled ? null : (r.filePaths[0] ?? null);
        if (folder !== null) refuseBroadChosenFolder(folder, p?.purpose);
        return folder;
      }),
    'shell.chooseFile': (p) =>
      withWindow(async (w) => {
        const opts = { title: p?.title ?? 'Choisir un fichier', defaultPath: localDefaultPath(p?.defaultPath), filters: p?.filters, properties: ['openFile'] as 'openFile'[] };
        const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      }),
    'shell.chooseFiles': (p) =>
      withWindow(async (w) => {
        const opts = { title: p?.title ?? 'Choisir des fichiers', defaultPath: localDefaultPath(p?.defaultPath), filters: p?.filters, properties: ['openFile', 'multiSelections'] as ('openFile' | 'multiSelections')[] };
        const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts);
        const paths = r.canceled ? [] : r.filePaths;
        return { paths: paths.slice(0, CHOSEN_FILES_MAX), left: Math.max(0, paths.length - CHOSEN_FILES_MAX) };
      }),
    'shell.chooseSaveFile': (p) =>
      withWindow(async (w) => {
        const opts = { title: p?.title ?? 'Enregistrer sous', defaultPath: localDefaultPath(p?.defaultPath), filters: p?.filters };
        const r = w ? await dialog.showSaveDialog(w, opts) : await dialog.showSaveDialog(opts);
        return r.canceled ? null : (r.filePath ?? null);
      }),
    'shell.chooseSaveTarget': (p) => withWindow((w) => chooseSaveTarget(dialog, w, p)),
    'shell.confirmPath': (p) => confirmPath(p),
    'shell.openPath': async (p) => {
      const dir = getWorkspaceDir();
      // Chemin réel (écart EC-32) : un lien de l'espace vers un fichier extérieur n'ouvre pas ce fichier.
      const documentsDir = getDocumentsDir();
      // Un chemin réseau hors de ces dossiers est refusé sur son texte, sans contacter le serveur (SAP-02).
      if (!isWithinAnyRoot(p.path, [dir, documentsDir, projectFolderOf(p.path)]) && !isCopyToOpen(p.path)) {
        throw new PosError('FORBIDDEN', 'Seuls les fichiers de l’Espace de travail ouvert, de son dossier des documents ou d’un dossier de projet, peuvent être ouverts ainsi.');
      }
      // Un document voyage entre postes : un programme déposé comme « document » ne doit jamais être lancé par un clic. Refus
      // avant tout appel au système, y compris pour un document reçu avant ce refus ou un lien vers un programme (SEC-OUVERTURE-PROGRAMMES).
      if (isProgramFile(p.path) || isProgramFile(realPathOf(p.path))) throw new PosError('FORBIDDEN', PROGRAM_OPEN_REFUSAL);
      // Liste de types autorisés (SEC-N18, D-377) : tout autre type est gardé mais jamais confié au système.
      if (!canOpenDirectly(p.path) || !canOpenDirectly(realPathOf(p.path))) throw new PosError('FORBIDDEN', NOT_OPENABLE_REFUSAL, { showInFolder: true });
      const error = await shell.openPath(resolve(p.path));
      if (error) throw new PosError('INTERNAL', `Impossible d’ouvrir le fichier : ${error}`);
      return null;
    },
    // EDITEUR (EDITEUR-D1, CH-129) : lien d'une description, rejugé et confirmé ici avant toute ouverture.
    'shell.openExternal': (p) => openExternal(p),
    'shell.showItemInFolder': (p) => {
      // Confiné (SEC-A-5) : fichiers de l'espace ouvert, ou aperçus produits par l'application (aperçu PDF).
      const folder = projectFolderOf(p.path);
      const shown = folder !== null && (relationOf(p.path, folder) === 'same' || isWithinAnyRoot(p.path, [folder]));
      if (!shown && !canShowItemInFolder(p.path, getWorkspaceDir(), tmpdir(), getDocumentsDir())) {
        throw new PosError('FORBIDDEN', 'Seuls les fichiers de l’Espace de travail ouvert ou les aperçus produits par l’application peuvent être montrés ainsi.');
      }
      shell.showItemInFolder(resolve(p.path));
      return null;
    },
    'shell.copySecret': (p) => secretClipboard.copy(p.secret),
    'shell.copyText': async (p) => {
      await secretClipboard.copyPlain(p.text);
      return null;
    },
    'shell.clearCopiedSecret': async () => ({ cleared: await secretClipboard.clearIfOwned() }),
    'shell.notifyDesktop': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.notify(p);
    },
    'shell.notifyPersonal': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.notifyPersonal(p.count);
    },
    'shell.notifyForYou': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.notifyForYou(p.count);
    },
    'shell.expectPersonal': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.expectPersonal(p.at);
    },
    'shell.expectStep': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.expectStep(p.at);
    },
    'shell.notifySteps': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.notifySteps(p.count);
    },
    'shell.notifyTasks': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.notifyTasks(p.count);
    },
    'shell.expectTask': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.expectTask(p.at);
    },
    'shell.getReminderSettings': () => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.getSettings();
    },
    'shell.setReminderSettings': (p) => {
      if (!reminders) throw new PosError('UNSUPPORTED', 'Les rappels de bureau ne sont pas disponibles ici.');
      return reminders.setSettings({
        ...(p.enabled !== undefined ? { enabled: p.enabled } : {}),
        ...(p.frequency !== undefined ? { frequency: p.frequency } : {}),
        ...(p.hour !== undefined ? { hour: p.hour } : {}),
        ...(p.background !== undefined ? { background: p.background } : {}),
        ...(p.taskHours !== undefined ? { taskHours: p.taskHours } : {}),
      });
    },
    'shell.getBoardReminderSettings': () => {
      if (!boardReminders) throw new PosError('UNSUPPORTED', 'Les rappels des cartes du tableau ne sont pas disponibles ici.');
      return boardReminders.getSettings();
    },
    'shell.notifyBoardCards': (p) => {
      if (!boardReminders) throw new PosError('UNSUPPORTED', 'Les rappels des cartes du tableau ne sont pas disponibles ici.');
      return boardReminders.notify(p);
    },
    'shell.setBoardReminderSettings': (p) => {
      if (!boardReminders) throw new PosError('UNSUPPORTED', 'Les rappels des cartes du tableau ne sont pas disponibles ici.');
      return boardReminders.setSettings({ ...(p.enabled !== undefined ? { enabled: p.enabled } : {}), ...(p.leadDays !== undefined ? { leadDays: p.leadDays } : {}) });
    },
    'shell.getShortcutSettings': () => {
      if (!keyShortcuts) throw new PosError('UNSUPPORTED', 'Le réglage des touches n’est pas disponible ici.');
      return keyShortcuts.getSettings();
    },
    'shell.setShortcutSettings': (p) => {
      if (!keyShortcuts) throw new PosError('UNSUPPORTED', 'Le réglage des touches n’est pas disponible ici.');
      return keyShortcuts.setSettings({ enabled: p.enabled });
    },
    'shell.getQuickAddShortcut': () => quick().apply(),
    'shell.setQuickAddShortcut': (p) => quick().set(p),
    'shell.holdQuickAddShortcut': (p) => {
      quick().hold(p.held);
      return null;
    },
    'shell.previewForm': async (p) => {
      if (!formPreview) throw new PosError('UNSUPPORTED', 'L’aperçu n’est pas disponible ici.');
      await formPreview.open(p.questionnaire, p.look);
      return null;
    },
    // Mise à jour de l'application (D-338) : avis signé vérifié, installateur contrôlé, confirmation posée ici.
    'shell.getUpdateState': () => {
      if (!updater) throw new PosError('UNSUPPORTED', 'La mise à jour n’est pas disponible ici.');
      return updater.state();
    },
    'shell.setUpdateSettings': async (p) => {
      if (!updater) throw new PosError('UNSUPPORTED', 'La mise à jour n’est pas disponible ici.');
      try {
        const source = p.source === undefined ? undefined : p.source === 'none' ? null : p.source === 'folder' ? { kind: 'folder' as const, path: p.folderPath! } : { kind: 'url' as const, url: p.url! };
        return await updater.setSettings({ ...(source !== undefined ? { source } : {}), ...(p.autoCheck !== undefined ? { autoCheck: p.autoCheck } : {}) });
      } catch (e) {
        if (e instanceof UpdateError) throw new PosError('VALIDATION', e.message);
        throw e;
      }
    },
    'shell.checkForUpdate': (p) => {
      if (!updater) throw new PosError('UNSUPPORTED', 'La mise à jour n’est pas disponible ici.');
      return updater.check(p.trigger);
    },
    'shell.installUpdate': (p) => {
      if (!updater) throw new PosError('UNSUPPORTED', 'La mise à jour n’est pas disponible ici.');
      return updater.install(p.version);
    },
    'shell.cancelUpdateDownload': () => {
      updater?.cancelDownload();
      return null;
    },
  };
}

/** Écriture dans le presse-papiers du poste (texte, et HTML pour le collage mis en forme) : remplaçable dans les tests. */
export type ClipboardWrite = (data: { text: string; html?: string }) => Promise<void>;

/** Écriture par l'API du presse-papiers d'Electron : une seule entrée, texte et HTML validés ensemble (atomique). */
export const writeElectronClipboard: ClipboardWrite = (data) =>
  clipboard.write([new ClipboardItem(data.html ? { 'text/plain': data.text, 'text/html': data.html } : { 'text/plain': data.text })]);

/**
 * Copie d'une communication dans le presse-papiers du poste (COM-1a) : faite par le processus principal, le moteur de
 * rendu n'ayant volontairement aucune permission de presse-papiers. Texte seul, ou texte et HTML pour le format riche
 * (collage mis en forme dans Word). Rien n'est gardé ni effacé ensuite : c'est un texte que la personne veut coller.
 * Seule cette méthode est remplacée : les autres `communications.*` restent au module du backend.
 */
export function createCommunicationsHandlers(write: ClipboardWrite = writeElectronClipboard): Handlers<'communications.copy'> {
  return {
    'communications.copy': async (p) => {
      await write(p.html ? { text: p.text, html: p.html } : { text: p.text });
      return { copied: true, withHtml: !!p.html };
    },
  };
}

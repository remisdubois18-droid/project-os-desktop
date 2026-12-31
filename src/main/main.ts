/**
 * Processus principal Electron : fenêtre sécurisée, pont IPC vers le backend, capacités natives.
 * Aucune logique métier ici : elle vit dans src/backend et src/core.
 */
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, Notification, powerMonitor, protocol, safeStorage, screen, session, Tray, type MenuItemConstructorOptions } from 'electron';
import { networkInterfaces, userInfo } from 'node:os';
import { delimiter, join } from 'node:path';
import { BackendClient } from './backend-client';
import { forkBackendProcess, type BackendProcess } from './backend-host';
import { loadStationKey } from './station-key';
import { WINDOW_BACKGROUND, windowBackground, type WindowBackground } from '../core/ui/window-background';
import { initialBounds, loadWindowState, MIN_SIZE, trackWindowState } from './window-state';
import { displayMediaGrant } from '../backend/app/media-gate';
import { configureTechLog, logTech } from '../backend/app/tech-log';
import { defaultWorkspacesRoot } from '../backend/modules/backup/synced-folder';
import { safeStorageCipher } from '../backend/app/secrets';
import { aclStatusMessage, hardenStationStorage, stationAclNotices } from '../backend/util/acl';
import { IPC_EVENT_CHANNEL, IPC_INVOKE_CHANNEL, type AppEventMap } from '../core/contracts/bridge';
import { createExtensionHost } from './extension-host';
import { BoardDesktopReminders, readBoardSettings, writeBoardSettings } from './board-reminders';
import { createBesideWindow, type BesideWindow } from './beside-window-host';
import { KeyShortcuts, readShortcutSettings, writeShortcutSettings } from './key-shortcuts';
import { createQuickWindow } from './quick-window-host';
import { createFormPreview, type FormPreview } from './form-preview-host';
import { readQuickSettings, type QuickWindow } from './quick-window';
import { LaunchRequests, registerWithWindows } from './launch-requests';
import { DesktopReminders, electronNotificationPort, recordingNotificationPort, WINDOWS_APP_ID } from './desktop-reminders';
import { BackgroundMode, electronLoginItem, recordingLoginItem, startedInBackground, TRAY_ICON_16, TRAY_ICON_32, type LoginItemPort, type TrayFactory } from './background';
import { ElectronHtmlPrinter } from './print-host';
import { ElectronPdfTextReader } from './pdf-text-host';
import { readScanInPage } from './scan-text-host';
import { convertXlsbInPage, readOdbInPage, readOneInPage } from './received-file-hosts';
import { SEALED_MODULES_SCHEME_PRIVILEGES, stopSealedPages } from './sealed-page';
import { createCommunicationsHandlers, createShellHandlers } from './shell-handlers';
import { cleanStalePrivateDirs } from '../backend/util/private-dir';
import { deferQuitForSecret, SecretClipboard } from './secret-clipboard';
import { CloseFlush } from './close-flush';
import { askedByInstaller, InstallerClose } from './installer-close';
import { LOCK_TICK_MS, ShelterRequest, WorkspaceLock, type ShelterAnswer } from './workspace-lock';
import { cutNameLookups, withNameLookups } from './name-lookups';
import { proxyFinder, PROXY_SESSION } from './proxy-finder';
import { devUrlOk, IPC_PARAMS_MAX_BYTES, isTrustedSender as trustedUrl, measureIpcBytes, nativeModuleProblem, noNetworkProxy, packagedLaunchRefusal, pageRequestRefused, weakeningSwitchesPresent } from './trust';
import { handleInterface, INTERFACE_SCHEME_PRIVILEGES, interfaceUrl } from './interface-protocol';
import { adoptFileStorage, hasBrowserStorage } from './interface-storage';
import { choosePublicDisplay, describeDisplays, isMainWindowSender, parseDisplayRequest, parsePublicState, planDisplayChange, PUBLIC_KEY_EVENT, PUBLIC_SCREEN_METHODS, PUBLIC_STATE_CHANNEL, PublicScreenRelay, publicScreenMode, publicWindowKey, type DisplayChoice, type PublicPlacement } from './public-screen';
import { toIsoDate } from '../core/domain/dates';
import { displayNameFromAccount } from '../core/domain/account-name';
import { redirectDictionaryDownloads, useBundledDictionaries } from './spellcheck';
import { offerTextMenu } from './text-menu';
import { electronNodeProcessHost } from './node-process-host';
import { AppUpdater, storedUpdateSettingsOf } from './updates/updater';
import { TRUSTED_UPDATE_KEYS, TRUSTED_WINDOWS_CERT_THUMBPRINTS } from './updates/trusted-keys';
import { cannotInstallReason, confirmUpdate, confirmUpdateSource, fetchTextHttps, launchNsisInstaller, openHttps, windowsSignatureOf } from './updates/electron-ports';
import { recordFakeInstall, updateDevSwitches } from './updates/dev-switches';
import { existsSync } from 'node:fs';
import { appBuildFromStamp, buildLine } from './build-info';
import { recordCleanStop, startMainTechLog } from './crash-log';

const APP_NAME = 'Project OS';
// En mode empaqueté, aucune variable d'environnement n'aiguille la page chargée ni les dossiers de données
// (SEC-A-1 : `PROJECT_OS_DEV_URL` chargeait du contenu arbitraire — distant ou fichier — avec le pont
// privilégié). En développement, l'URL doit désigner une boucle locale http(s) avec port explicite ; toute
// autre origine est refusée et l'interface embarquée est chargée à la place.
const rawDevUrl = app.isPackaged ? undefined : process.env.PROJECT_OS_DEV_URL;
const DEV_ORIGIN = rawDevUrl && devUrlOk(rawDevUrl) ? new URL(rawDevUrl).origin : null;
const DEV_URL = DEV_ORIGIN === null ? undefined : rawDevUrl;
if (rawDevUrl && DEV_ORIGIN === null) {
  console.warn(`[securite] PROJECT_OS_DEV_URL refusée (origine locale http(s) avec port attendue) : chargement de l’interface embarquée.`);
}

// Isolation des tests de bout en bout et des profils portables (développement seulement, SEC-A-1).
if (!app.isPackaged && process.env.PROJECT_OS_USER_DATA) app.setPath('userData', process.env.PROJECT_OS_USER_DATA);
app.setName(APP_NAME);
// Même identité que les raccourcis posés par l'installateur : Windows s'en sert pour signer les notifications et ranger la fenêtre sous le
// raccourci épinglé. Avant toute fenêtre et toute notification.
if (process.platform === 'win32') app.setAppUserModelId(WINDOWS_APP_ID);
// Interface servie par `app://project-os/` (SAP-11) : droits du protocole déclarés avant `ready`, une seule fois.
protocol.registerSchemesAsPrivileged([INTERFACE_SCHEME_PRIVILEGES, SEALED_MODULES_SCHEME_PRIVILEGES]);
/** Dossier de l'interface construite, seul contenu servi par `app:`. */
const INTERFACE_DIR = join(__dirname, '../renderer');
/** Profil qui a déjà servi : lu avant toute session, qui crée ce dossier (reprise des préférences, `interface-storage.ts`). */
const hadBrowserStorage = hasBrowserStorage(app.getPath('userData'));
// Correcteur sans réseau (SEC-03, D-350) : chaque session créée (par défaut ou partition) pointe aussitôt vers le dossier local des dictionnaires.
redirectDictionaryDownloads(app, () => app.getPath('userData'));
/**
 * Module natif de SQLite (D-315) : `resources/sqlite/<plateforme>-<architecture>.node` en empaqueté (hors de app.asar :
 * un module natif ne se charge pas depuis l'archive), le binaire précompilé du paquet en développement.
 */
function sqliteBindingPath(): string {
  const name = `${process.platform}-${process.arch}.node`;
  return app.isPackaged ? join(process.resourcesPath, 'sqlite', name) : join(__dirname, '..', '..', 'node_modules', 'better-sqlite3-multiple-ciphers', 'prebuilds', name);
}
/** Empreintes SHA-256 des modules SQLite livrés, fixées à la construction (`scripts/build.mjs`) ; absentes dans les essais directs. */
declare const __POS_SQLITE_SHA256__: Readonly<Record<string, string | null>> | undefined;

/**
 * Module natif koffi (D-749), par lequel la partie locale demande à Windows de s'identifier auprès d'un proxy : Windows seulement. Un module absent,
 * ou différent de celui de la construction, n'est pas chargé ; l'application s'ouvre, seule cette identification manque.
 */
function windowsLoginModule(): string | null {
  if (process.platform !== 'win32' || process.arch !== 'x64') return null;
  const path = app.isPackaged ? join(process.resourcesPath, 'koffi', 'win32-x64.node') : join(__dirname, '..', '..', 'node_modules', '@koromix', 'koffi-win32-x64', 'win32_x64', 'koffi.node');
  const problem = app.isPackaged ? nativeModuleProblem(path, typeof __POS_KOFFI_SHA256__ !== 'undefined' ? __POS_KOFFI_SHA256__ : undefined, 'Le module d’identification de Windows', 'koffi') : null;
  if (problem) logTech({ code: 'PROXY_LOGIN_MODULE', process: 'main', reason: 'module-refused' });
  return problem ? null : path;
}
declare const __POS_KOFFI_SHA256__: Readonly<Record<string, string | null>> | undefined;

// Interface en français : formats de date et libellés natifs de Chromium.
app.commandLine.appendSwitch('lang', 'fr');

// Aiguillages de développement présents mais ignorés en empaqueté : relevés, jamais honorés (SEC-A-1).
if (app.isPackaged) {
  const ignored = ['PROJECT_OS_DEV_URL', 'PROJECT_OS_USER_DATA', 'PROJECT_OS_WORKSPACES_DIR', 'PROJECT_OS_SIMULATE_ACL_FAILURE', 'PROJECT_OS_FAKE_NOTIFICATION', 'PROJECT_OS_FAKE_LOGIN_ITEM', 'PROJECT_OS_REMEMBER_UNPROTECTED'].filter((v) => process.env[v]);
  if (ignored.length > 0) console.warn(`[securite] variables de développement ignorées en mode empaqueté : ${ignored.join(', ')}.`);
}

// Options de lancement qui affaiblissent l'application (SEC-A-8 ; même liste que l'hôte des extensions, complétée
// du débogage et de webSecurity) : en empaqueté, le lancement est refusé avec un message, avant toute fenêtre et sans
// prendre le verrou d'instance unique (SAP-04). Seul le paquet de recette, fixé à la construction, garde le débogage.
declare const __POS_RECETTE__: boolean | undefined;
const launchRefused = app.isPackaged
  ? packagedLaunchRefusal(weakeningSwitchesPresent((s) => app.commandLine.hasSwitch(s)), typeof __POS_RECETTE__ !== 'undefined' && __POS_RECETTE__ === true)
  : null;
if (launchRefused !== null) {
  dialog.showErrorBox(`${APP_NAME} ne peut pas démarrer`, launchRefused);
  app.exit(1);
}

let mainWindow: BrowserWindow | null = null;

/**
 * Garde de fermeture de la fenêtre principale (SM-10, ARB-R-17). La fermeture est retenue et l'écran est averti par une
 * notification sans donnée ; il répond `true` (fermer) ou `false` (pas maintenant : il demande à la personne). Aucune réponse
 * en 3 s (écran planté, sans pont, page d'erreur) : la fenêtre se ferme, elle n'est jamais prise en otage. Mêmes noms que
 * dans le préchargement.
 */
const CLOSE_REQUEST_CHANNEL = 'pos:window-close-request';
const CLOSE_ANSWER_CHANNEL = 'pos:window-close-answer';
const CLOSE_ANSWER_TIMEOUT_MS = 3000;
/** Attente au plus de la fermeture propre de la partie locale avant de quitter (US-017). */
const SHUTDOWN_WAIT_MS = 15_000;
let closeConfirmed = false;
/**
 * Écritures en attente de l'écran vidées avant la fermeture réelle de la fenêtre (SAP-01, course du 22/12/2026) : notification
 * sans donnée, réponse « écrit » sans donnée, au plus 3 s (`close-flush.ts`). Mêmes noms que dans le préchargement.
 */
const FLUSH_REQUEST_CHANNEL = 'pos:window-flush-request';
const FLUSH_DONE_CHANNEL = 'pos:window-flush-done';
const closeFlush = new CloseFlush(() => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(FLUSH_REQUEST_CHANNEL);
});
/**
 * Verrouillage de l'espace (FDP-04, D-465) : l'écran met à l'abri la saisie en cours avant la fermeture. Seuls un numéro de demande et
 * un mot d'une liste fermée passent. Mêmes noms que dans le préchargement.
 */
const SHELTER_REQUEST_CHANNEL = 'pos:workspace-shelter-request';
const SHELTER_ANSWER_CHANNEL = 'pos:workspace-shelter-answer';
const LOCK_REFUSED_CHANNEL = 'pos:workspace-lock-refused';
const LOCK_NOW_CHANNEL = 'pos:workspace-lock-now';
const shelter = new ShelterRequest((id, closing) => mainWindow!.webContents.send(SHELTER_REQUEST_CHANNEL, id, closing));
/** L'écran met à l'abri la saisie en cours, avant un verrouillage ou, `closing`, avant la fermeture de l'application. */
function shelterTyping(closing: boolean): Promise<ShelterAnswer> {
  const wc = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null;
  // Verrouillage en cours : une seule demande à la fois à l'écran, sinon sa fin lèverait le voile de celle-ci.
  if (closing && workspaceLock?.working) return Promise.resolve('busy');
  // Écran disparu ou planté : il n'y a plus de saisie à mettre à l'abri. En chargement : au prochain essai.
  if (!wc || wc.isDestroyed() || wc.isCrashed()) return Promise.resolve('ok');
  return wc.isLoading() ? Promise.resolve('busy') : shelter.ask(closing);
}
/** L'installateur demande à l'application de se fermer (D-1425). */
const installerClose = new InstallerClose({ shelter: () => shelterTyping(true), quit: () => app.quit(), askPerson: () => requestQuit() });
let workspaceLock: WorkspaceLock | null = null;
/** Gestes comptés comme activité ; pas les déplacements de souris, que Chromium fabrique aussi quand la page bouge seule. */
const ACTIVE_INPUT = new Set(['keyDown', 'rawKeyDown', 'char', 'mouseDown', 'mouseWheel', 'touchStart', 'gestureTap']);
// Arrêt demandé au niveau de l'application (`app.quit()` : arrêt système, relance, harnais d'essai) : la fenêtre se ferme sans question.
// La croix, Alt+F4 et « Fichier > Quitter » ferment la fenêtre d'abord : ils passent par la garde.
let appQuitting = false;
let closeAskTimer: NodeJS.Timeout | null = null;
function clearCloseAskTimer(): void {
  if (closeAskTimer) clearTimeout(closeAskTimer);
  closeAskTimer = null;
}
function closeMainWindowNow(): void {
  clearCloseAskTimer();
  closeConfirmed = true;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
}
/** Arrière-plan (EP-14) : la fenêtre se cache, l'application reste ouverte. */
function hideMainWindow(): void {
  clearCloseAskTimer();
  if (!mainWindow || mainWindow.isDestroyed()) return;
  // Une projection en cours ne reste pas à l'écran sans sa console (L2bis) : elle est arrêtée avec la fenêtre.
  closePublicWindow();
  formPreview?.close();
  beside?.close();
  sendPublicState();
  mainWindow.hide();
  background?.hidden();
}
/**
 * Arrêt demandé par « Quitter » (menu Fichier ou icône de la zone de notification) : la fenêtre se ferme vraiment (garde SM-10
 * comprise) au lieu d'être cachée par le mode arrière-plan (EP-14). Remis à faux si la personne répond « pas maintenant ».
 */
let quitRequested = false;
/**
 * « Quitter » garde son sens tant que sa question est à l'écran : « Abandonner les modifications » arrête l'application au lieu de cacher
 * la fenêtre. Oublié à la fermeture suivante : la croix redevient la croix.
 */
let quitAsked = false;
/** Arrière-plan des rappels (EP-14, US-048) : posé après la construction du backend (il lit le réglage du poste). */
let background: BackgroundMode | null = null;
/** Ajout d'une tâche depuis n'importe quel logiciel (D-747). */
let quickWindow: QuickWindow | null = null;
let launches: LaunchRequests | null = null;
/** Aperçu d’un formulaire avant l’envoi (D-971). */
let formPreview: FormPreview | null = null;
/** Second projet montré à côté, en lecture (D-1393). */
let beside: BesideWindow | null = null;
/** Lancement à l'ouverture de la session Windows : fenêtre cachée tant que la personne ne l'ouvre pas. */
const hiddenStart = startedInBackground(process.argv);
/**
 * Lancement caché effectif : demandé, mode arrière-plan actif (icône posée) **et** un dernier espace à rouvrir. Sans espace à
 * rouvrir, ou si la réouverture échoue, la fenêtre est montrée : un processus caché sans espace n'enverrait aucun rappel.
 */
let startHidden = false;

/** Fenêtre principale montrée et au premier plan (icône, seconde instance, clic sur un rappel). */
function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/** « Quitter » : la fenêtre (montrée si elle était cachée, la garde peut poser sa question) se ferme, puis l'application. */
function requestQuit(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    app.quit();
    return;
  }
  quitRequested = true;
  if (!mainWindow.isVisible()) showMainWindow();
  mainWindow.close();
}
/**
 * Partie locale (réglages, espace, base chiffrée, modules) : dans un processus séparé depuis US-017 (D-331), pour que la
 * fenêtre ne se fige jamais pendant une requête longue. Le principal n'en garde qu'un miroir et relaie les appels.
 */
let backend: BackendClient | null = null;
let backendProcess: BackendProcess | null = null;
/** Mise à jour de l'application (D-338) : l'installateur contrôlé est lancé à la fin de l'application (événement `quit`). */
let updater: AppUpdater | null = null;
/** Hôte isolé des extensions à code (chantier N, demande N-1) : sans lui, toute exécution échoue explicitement. */
let extensionHost: ReturnType<typeof createExtensionHost> | null = null;
/** Secret copié dans le presse-papiers du poste (`shell.copySecret`, P-8) : effacé s'il y est encore. */
const secretClipboard = new SecretClipboard(clipboard);

function send<E extends keyof AppEventMap>(event: E, payload: AppEventMap[E]): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(IPC_EVENT_CHANNEL, { event, payload });
}

/** Origines admises au canal privilégié (SEC-A-3 : exactes ; `app://project-os`, et le serveur local en développement). */
const trustContext = { devOrigin: DEV_ORIGIN };

function isTrustedSender(url: string): boolean {
  return trustedUrl(url, trustContext);
}

/** Fenêtre « Écran public » de la séance (SCR-E4) et son relais : le processus principal en est l'unique intermédiaire. */
let publicWindow: BrowserWindow | null = null;
const publicRelay = new PublicScreenRelay();
/** Placement de la fenêtre publique (L2bis-D8) : écran de projection, fenêtre ordinaire, ou repliée après débranchement. */
let publicPlacement: PublicPlacement = { ecran: null, replie: false };
/**
 * Écran de projection choisi par la personne (mandat D-288, B-4, L2bis-D2 : « Répéter », essai de l'écran) ; `null` : choix
 * automatique (`choosePublicDisplay`). Mémoire du processus seulement : rien n'est écrit, le choix vaut pour la session.
 */
let preferredDisplay: number | null = null;
/** Taille de la fenêtre publique quand elle n'est pas en plein écran (aucun second écran, ou écran débranché). */
const PUBLIC_WINDOW_SIZE = { width: 960, height: 540 };

/**
 * État de la projection dit à la console (le titre et le minuteur lui appartiennent ; elle reçoit ouvert/noir et, depuis
 * la tranche B-1 du mandat D-288, `ecran` : plein écran, fenêtre ordinaire ou repliée après débranchement).
 */
/**
 * Vrai pendant l'enregistrement d'un état envoyé par la console : il ne lui est pas renvoyé (écho qui rebasculait l'écran noir,
 * v4-suites G). Repose sur l'appel synchrone des abonnés par `PublicScreenRelay.update` : un abonné rendu asynchrone rendrait ce
 * drapeau inopérant (l'e2e `mandat-b1-console`, rejoué en boucle, le verrait).
 */
let fromConsole = false;

function sendPublicState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_EVENT_CHANNEL, { event: 'publicScreen.state', payload: { ouvert: publicWindow !== null, noir: publicRelay.last()?.noir ?? false, ecran: publicScreenMode(publicPlacement) } });
  }
}

function closePublicWindow(): void {
  const w = publicWindow;
  publicWindow = null;
  publicRelay.close();
  publicPlacement = { ecran: null, replie: false };
  if (w && !w.isDestroyed()) w.destroy();
}

/**
 * Écran débranché ou rebranché pendant la projection (L2bis-D8) : la fenêtre publique est repliée en fenêtre ordinaire
 * sur l'écran de la console (la console garde la main), puis replacée en plein écran sur l'écran de projection revenu ;
 * la console en est avisée. Rien quand aucune projection n'est ouverte.
 */
function onDisplaysChanged(): void {
  const win = publicWindow;
  if (!win || win.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) return;
  const mainDisplay = screen.getDisplayMatching(mainWindow.getBounds());
  const plan = planDisplayChange(screen.getAllDisplays(), mainDisplay.id, publicPlacement, preferredDisplay);
  if (plan.action === 'aucune') return;
  if (plan.action === 'replier') {
    publicPlacement = { ecran: null, replie: true };
    win.setFullScreen(false);
    const area = mainDisplay.workArea;
    win.setBounds({ x: area.x + Math.max(0, area.width - PUBLIC_WINDOW_SIZE.width), y: area.y + Math.max(0, area.height - PUBLIC_WINDOW_SIZE.height), ...PUBLIC_WINDOW_SIZE });
    mainWindow.focus();
  } else {
    publicPlacement = { ecran: plan.display.id, replie: false };
    win.setBounds(plan.display.bounds);
    win.setFullScreen(true);
  }
  sendPublicState();
}

/**
 * Ouvre l'écran public (ou ne fait que le ramener s'il existe) : écran secondaire s'il y en a un, sinon fenêtre
 * ordinaire. Durcie : session propre en mémoire sans aucune permission, préload public sans aucun appel, ouverture de
 * fenêtre et navigation refusées en totalité, pas de menu ni d'outils de développement.
 */
function openPublicWindow(): void {
  if (publicWindow && !publicWindow.isDestroyed()) return;
  const ses = session.fromPartition('pos-public-screen');
  // Aucun correcteur dans cette session : Chromium y téléchargerait ses dictionnaires chez Google (SEC-03).
  ses.setSpellCheckerEnabled(false);
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);
  ses.on('will-download', (event) => event.preventDefault());
  // SEC-N01 (D-396), SAP-11 : la page de l'écran public et ses fichiers, servis par `app:` ; aucun fichier du poste, aucun réseau.
  handleInterface(ses, INTERFACE_DIR, 'public.html');
  ses.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !isTrustedSender(details.url) }));
  // WebRTC compris, UDP et TCP (SAP-10) : posé avant le chargement de la page, en fin de fonction.
  const networkCut = ses.setProxy(noNetworkProxy(DEV_ORIGIN));
  const target = mainWindow ? choosePublicDisplay(screen.getAllDisplays(), screen.getDisplayMatching(mainWindow.getBounds()).id, preferredDisplay) : null;
  publicPlacement = { ecran: target ? target.id : null, replie: false };
  const win = new BrowserWindow({
    ...(target ? { x: target.bounds.x, y: target.bounds.y, width: target.bounds.width, height: target.bounds.height, fullscreen: true } : PUBLIC_WINDOW_SIZE),
    title: 'Écran public',
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      session: ses,
      preload: join(__dirname, '../preload/preload-public.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      devTools: false,
      navigateOnDragDrop: false,
      safeDialogs: true,
    },
  });
  publicWindow = win;
  win.setMenu(null);
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.on('will-redirect', (e) => e.preventDefault());
  wc.on('will-frame-navigate', (e) => e.preventDefault());
  wc.on('will-attach-webview', (e) => e.preventDefault());
  wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  // Espace et Échap : écran noir (basculé par le relais, la console en est informée). Autres touches simples (télécommande
  // de présentation, L2bis-D1) : relayées à la console, seule à savoir ce qu'elles commandent. Saisie réelle seulement :
  // un événement clavier fabriqué par la page publique n'atteint pas ce crochet.
  wc.on('before-input-event', (e, input) => {
    const key = publicWindowKey(input);
    if (!key) return;
    e.preventDefault();
    if (key.action === 'noir') publicRelay.toggleBlack();
    else if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(IPC_EVENT_CHANNEL, { event: PUBLIC_KEY_EVENT, payload: { touche: key.touche } });
  });
  const push = () => {
    const last = publicRelay.last();
    if (last && !wc.isDestroyed()) wc.send(PUBLIC_STATE_CHANNEL, last);
  };
  const off = publicRelay.onChange(() => {
    push();
    if (!fromConsole) sendPublicState();
  });
  wc.on('did-finish-load', push);
  win.on('closed', () => {
    off();
    if (publicWindow === win) {
      publicWindow = null;
      publicRelay.close();
      publicPlacement = { ecran: null, replie: false };
    }
    sendPublicState();
  });
  networkCut
    .then(() => (win.isDestroyed() ? undefined : win.loadURL(DEV_ORIGIN !== null ? `${DEV_ORIGIN}/public.html` : interfaceUrl('public.html'))))
    .catch((e: Error) => {
      // Fermée pendant son chargement : rien à dire. Sinon, pas d'écran noir sans explication : il se ferme et le journal le dit.
      if (win.isDestroyed()) return;
      console.error(`[ecran-public] ouverture impossible : ${e.message}`);
      win.destroy();
    });
}

/** Écrans du poste pour le choix de l'écran de projection (B-4, L2bis-D2) ; aucune fenêtre principale : liste vide. */
function displayChoices(): DisplayChoice[] {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  return describeDisplays(screen.getAllDisplays(), screen.getDisplayMatching(mainWindow.getBounds()).id, preferredDisplay);
}

/** Fenêtre publique déjà ouverte et écran choisi changé : elle rejoint l'écran de projection désigné (ou s'y replie). */
function replacePublicWindow(): void {
  const win = publicWindow;
  if (!win || win.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) return;
  const target = choosePublicDisplay(screen.getAllDisplays(), screen.getDisplayMatching(mainWindow.getBounds()).id, preferredDisplay);
  if (!target || target.id === publicPlacement.ecran) return;
  publicPlacement = { ecran: target.id, replie: false };
  win.setFullScreen(false);
  win.setBounds(target.bounds);
  win.setFullScreen(true);
}

/**
 * Appels de la console servis ici (jamais transmis au backend) : ouvrir, mettre à jour, arrêter la projection ; depuis B-4,
 * lister les écrans et, à l'ouverture, choisir l'écran de projection (`ecran` : identifiant, ou `null` pour le choix
 * automatique).
 */
function handlePublicScreenCall(method: (typeof PUBLIC_SCREEN_METHODS)[number], params: unknown): { ok: true; data: null | DisplayChoice[] } | { ok: false; error: { code: 'VALIDATION'; message: string } } {
  if (method === 'publicScreen.displays') return { ok: true, data: displayChoices() };
  if (method === 'publicScreen.close') {
    closePublicWindow();
    sendPublicState();
    return { ok: true, data: null };
  }
  const state = parsePublicState(params);
  if (!state) return { ok: false, error: { code: 'VALIDATION', message: 'État de l’écran public invalide.' } };
  if (method === 'publicScreen.open') {
    const wanted = parseDisplayRequest(params);
    if (wanted === 'invalide') return { ok: false, error: { code: 'VALIDATION', message: 'Écran de projection invalide.' } };
    if (wanted !== undefined) preferredDisplay = wanted;
    publicRelay.update(state);
    replacePublicWindow();
    openPublicWindow();
    sendPublicState();
  } else if (publicWindow) {
    // Mise à jour tardive d'une console dont la projection est arrêtée : ignorée, elle ne rouvre rien.
    fromConsole = true;
    try {
      publicRelay.update(state);
    } finally {
      fromConsole = false;
    }
  }
  return { ok: true, data: null };
}

function fakeNotificationPort() {
  const raw = app.isPackaged ? undefined : process.env.PROJECT_OS_FAKE_NOTIFICATION;
  if (!raw) return null;
  const unsupported = raw.endsWith(':unsupported');
  return recordingNotificationPort(unsupported ? raw.slice(0, -':unsupported'.length) : raw, { unsupported });
}

/** Jour de la dernière notification d'un Espace de travail ; `null` : jour repris, la notification a été refusée. */
function noteDay(days: Record<string, string>, id: string, day: string | null): void {
  if (day === null) delete days[id];
  else days[id] = day;
}

/** Réglages des rappels du poste tels que l'écran les lit (`shell.getReminderSettings`). */
function reminderSettingsOf(s: { desktopReminders: boolean; reminderFrequency: 'launch' | 'daily'; reminderHour: number; backgroundMode: boolean; taskHourReminders: boolean }) {
  return { enabled: s.desktopReminders, frequency: s.reminderFrequency, hour: s.reminderHour, background: s.backgroundMode, taskHours: s.taskHourReminders };
}

/**
 * Inscription au démarrage de la session (EP-14). Aiguillage de développement (ignoré en empaqueté) : `PROJECT_OS_FAKE_LOGIN_ITEM=<fichier>`
 * écrit une ligne JSON par inscription. Hors empaqueté et sans double : rien n'est inscrit (jamais l'exécutable de développement).
 */
function loginItemPort(): LoginItemPort {
  const fake = app.isPackaged ? undefined : process.env.PROJECT_OS_FAKE_LOGIN_ITEM;
  if (fake) return recordingLoginItem(fake);
  if (!app.isPackaged) return { set: () => undefined };
  return electronLoginItem(app, process.platform);
}

/** Icône de la zone de notification : clic = ouvrir ; menu « Ouvrir Project OS », « Quitter Project OS ». */
const electronTray: TrayFactory = (actions) => {
  const icon = nativeImage.createEmpty();
  icon.addRepresentation({ scaleFactor: 1, dataURL: TRAY_ICON_16 });
  icon.addRepresentation({ scaleFactor: 2, dataURL: TRAY_ICON_32 });
  const tray = new Tray(icon);
  tray.setToolTip(APP_NAME);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Ouvrir ${APP_NAME}`, click: actions.open },
      { type: 'separator' },
      { label: `Quitter ${APP_NAME}`, click: actions.quit },
    ]),
  );
  tray.on('click', actions.open);
  return { destroy: () => tray.destroy() };
};

/** Nom proposé pour la personne (NOV-10, FDP-15) : mis en forme depuis l'identifiant du compte, vide s'il n'a pas la forme d'un nom ; montré et modifiable à la création de l'espace. */
function safeUserName(): string {
  try {
    return displayNameFromAccount(userInfo().username);
  } catch {
    return '';
  }
}

function buildMenu(): void {
  const isDev = !app.isPackaged;
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Fichier',
      // « Quitter » passe par la fermeture de la fenêtre principale, donc par la garde de fermeture (SM-10) ; sans fenêtre, l'application s'arrête.
      // En arrière-plan (EP-14), la croix cache la fenêtre ; « Quitter » ferme vraiment (`requestQuit`).
      submenu: [{ label: 'Quitter', accelerator: process.platform === 'win32' ? undefined : 'CmdOrCtrl+Q', click: requestQuit }],
    },
    {
      label: 'Édition',
      submenu: [
        { role: 'undo', label: 'Annuler' },
        { role: 'redo', label: 'Rétablir' },
        { type: 'separator' },
        { role: 'cut', label: 'Couper' },
        { role: 'copy', label: 'Copier' },
        { role: 'paste', label: 'Coller' },
        { role: 'selectAll', label: 'Tout sélectionner' },
      ],
    },
    {
      label: 'Affichage',
      submenu: [
        { role: 'zoomIn', label: 'Zoom avant' },
        { role: 'zoomOut', label: 'Zoom arrière' },
        { role: 'resetZoom', label: 'Taille réelle' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Plein écran' },
        ...(isDev ? ([{ type: 'separator' }, { role: 'reload', label: 'Recharger' }, { role: 'toggleDevTools', label: 'Outils de développement' }] as MenuItemConstructorOptions[]) : []),
      ],
    },
    {
      label: 'Aide',
      submenu: [
        {
          label: `À propos de ${APP_NAME}`,
          click: () =>
            void dialog.showMessageBox({
              type: 'info',
              title: `À propos de ${APP_NAME}`,
              message: `${APP_NAME} ${process.env.POS_APP_VERSION ?? app.getVersion()}`,
              detail: `${buildLine(appBuildFromStamp())}\nMoteur Electron ${process.versions.electron}.\nGestion de projets locale et configurable. Nom de produit provisoire.`,
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow(): void {
  // Taille, position et état agrandi du dernier lancement (D-373), position gardée seulement sur un écran encore branché.
  const settingsDir = app.getPath('userData');
  const savedWindow = loadWindowState(settingsDir);
  // Fond du dernier thème montré : pas d'éclair blanc en sombre (D-649).
  let windowColor: WindowBackground = savedWindow?.background ?? WINDOW_BACKGROUND.light;
  mainWindow = new BrowserWindow({
    ...initialBounds(savedWindow, screen.getAllDisplays().map((d) => d.workArea)),
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    title: APP_NAME,
    show: false,
    backgroundColor: windowColor,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
      // Garde-fous des hôtes isolés, adaptés à la fenêtre visible (SEC-A-4, SEC-H-11) : outils de développement
      // coupés en empaqueté, navigation par glisser-déposer refusée, dialogues JavaScript bornés.
      devTools: !app.isPackaged,
      navigateOnDragDrop: false,
      safeDialogs: true,
    },
  });
  // Lancement à l'ouverture de session (EP-14) : la fenêtre reste cachée si le mode arrière-plan est actif.
  mainWindow.once('ready-to-show', () => {
    if (startHidden) return;
    // show() d'abord : la réouverture du dernier espace attend l'événement « show », que maximize() seul n'émet pas
    // forcément sur une fenêtre cachée ; l'état agrandi est rendu juste après.
    mainWindow?.show();
    if (savedWindow?.maximized) mainWindow?.maximize();
  });
  // Lancement caché (arrière-plan) : l'état agrandi est rendu à la première apparition.
  if (startHidden && savedWindow?.maximized) mainWindow.once('show', () => mainWindow?.maximize());
  const saveWindowNow = trackWindowState(mainWindow, settingsDir, 500, () => windowColor, () => beside?.mainBefore() ?? null);
  mainWindow.webContents.on('did-change-theme-color', (_event, color) => {
    const next = windowBackground(color);
    if (!next || next === windowColor) return;
    windowColor = next;
    mainWindow?.setBackgroundColor(next);
    saveWindowNow();
  });
  offerTextMenu(mainWindow);
  const wc = mainWindow.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => {
    if (!isTrustedSender(e.url)) e.preventDefault();
  });
  // Redirections et sous-frames : même règle d'origine exacte que la navigation (SEC-A-4).
  wc.on('will-redirect', (e) => {
    if (!isTrustedSender(e.url)) e.preventDefault();
  });
  wc.on('will-frame-navigate', (e) => {
    if (!isTrustedSender(e.url)) e.preventDefault();
  });
  // WebRTC : la fenêtre n'en a pas l'usage (le micro passe par getUserMedia) ; aucun échange UDP hors d'un proxy, comme
  // l'écran public et les extensions (SEC-A-4, SAP-10) ; le TCP est coupé par le proxy de la session (`noNetworkProxy`).
  wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  // Écran rechargé ou tombé en plein geste (lot atomique, D-314) : le lot ouvert est annulé, l'écran rechargé n'attend pas.
  wc.on('did-start-loading', () => backend?.abortOpenBatch());
  wc.on('render-process-gone', () => backend?.abortOpenBatch());
  wc.on('input-event', (_e, input) => {
    if (ACTIVE_INPUT.has(input.type)) workspaceLock?.noteActivity();
  });
  mainWindow.on('close', (e) => {
    if (closeConfirmed || appQuitting) {
      // La fenêtre va vraiment se fermer : l'écran écrit d'abord ses écritures en attente (copie de secours d'une saisie).
      // Un écran planté, absent ou en chargement ne retient rien. Retenir la fenêtre annule un arrêt en cours (Electron) :
      // la reprise redemande l'arrêt, qui ferme alors la fenêtre sans plus la retenir.
      if (!wc.isDestroyed() && !wc.isCrashed() && !wc.isLoading() && closeFlush.intercept(() => (appQuitting ? app.quit() : mainWindow?.close()))) e.preventDefault();
      return;
    }
    // Arrière-plan (EP-14) : la croix cache la fenêtre, rien n'est perdu, aucune question ; les rappels continuent.
    // Micro ouvert : une fenêtre cachée enregistrerait sans témoin (G-reunions-1) ; l'écran pose d'abord sa question.
    if (background?.hidesOnClose(quitRequested) && !backend?.microphone.isMicrophoneArmed()) {
      e.preventDefault();
      hideMainWindow();
      return;
    }
    quitAsked = quitRequested;
    const w = mainWindow;
    if (!w || w.isDestroyed() || wc.isDestroyed() || wc.isCrashed() || wc.isLoading()) return;
    // Retenue : l'écran répond (fermer ou non) ; sans réponse en 3 s, la fenêtre se ferme.
    e.preventDefault();
    wc.send(CLOSE_REQUEST_CHANNEL);
    clearCloseAskTimer();
    closeAskTimer = setTimeout(closeMainWindowNow, CLOSE_ANSWER_TIMEOUT_MS);
  });
  // Fin de session Windows (arrêt, redémarrage, déconnexion) : Electron n'émet ni `before-quit` ni `will-quit`. L'application
  // reste désormais ouverte toute la journée (arrière-plan, EP-14) : l'espace est fermé ici, verrou et base libérés.
  mainWindow.on('session-end', (e) => {
    saveWindowNow();
    if (askedByInstaller(e.reasons)) return void installerClose.request(); // La session continue : rien ne presse, la saisie est gardée.
    appQuitting = true;
    extensionHost?.dispose();
    stopSealedPages();
    background?.dispose();
    quickWindow?.dispose();
    backend?.dispose();
    backend = null;
    recordCleanStop('session-end'); // FSE-13 : fin de session de Windows, une fois l'espace fermé.
  });
  mainWindow.on('closed', () => {
    closeFlush.reset();
    clearCloseAskTimer();
    closeConfirmed = false;
    mainWindow = null;
    closePublicWindow();
    formPreview?.close();
    beside?.close();
    quickWindow?.dispose();
    // Les fenêtres cachées (exécutions isolées, lecture des fichiers reçus) ne doivent ni survivre à l'interface ni empêcher la fermeture.
    extensionHost?.dispose();
    stopSealedPages();
  });
  if (DEV_URL) void mainWindow.loadURL(DEV_URL);
  else void mainWindow.loadURL(interfaceUrl('index.html'));
}

if (launchRefused !== null || !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  /** Arrêt attendu d'une ouverture en cours (`will-quit`, revue NOUVEAU-C-6). */
  let shuttingDown = false;
  app.on('second-instance', (_event, argv) => {
    if (mainWindow && launches?.from(argv)) return;
    if (mainWindow) {
      // Fenêtre cachée dans la zone de notification (EP-14) : relancer l'application la montre.
      showMainWindow();
    } else if (shuttingDown) {
      // Relance pendant l'arrêt (plus de fenêtre) : dite, au lieu d'être ignorée en silence (revue NOUVEAU-D-14).
      void dialog.showMessageBox({
        type: 'info',
        title: APP_NAME,
        message: `${APP_NAME} termine la fermeture d’un Espace de travail en cours d’ouverture.`,
        detail: 'Relancez l’application dans un instant.',
      });
    }
  });

  app.whenReady().then(async () => {
    // Écran de projection débranché ou rebranché pendant la séance (L2bis-D8).
    screen.on('display-removed', onDisplaysChanged);
    screen.on('display-added', onDisplaysChanged);
    // Aucune permission du navigateur (caméra, écran, notifications, géolocalisation, presse-papiers…) n'est accordée
    // à l'interface : refus par défaut, y compris aux vérifications silencieuses (revue du moment A des missions 2,
    // A2-M-6). Seule exception (R-31, pré-câblage P3-3) : le **micro, audio seul**, pendant une capture armée par le
    // module d'enregistrement (`backend.microphone`, accord d'enregistrement en vigueur), pour l'interface de
    // l'application seulement. Les sessions propres de l'hôte des extensions ont leurs propres refus.
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
      const url = ('requestingUrl' in details && typeof details.requestingUrl === 'string' ? details.requestingUrl : '') || contents.getURL();
      const mediaTypes = 'mediaTypes' in details && Array.isArray(details.mediaTypes) ? details.mediaTypes : undefined;
      callback(!!backend && !beside?.owns(contents.id) && isTrustedSender(url) && backend.microphone.allows(permission, mediaTypes));
    });
    session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) => {
      const url = details.requestingUrl || contents?.getURL() || '';
      return !!backend && !beside?.owns(contents?.id) && isTrustedSender(url) && backend.microphone.allows(permission, details.mediaType ? [details.mediaType] : undefined);
    });
    // Son du poste (mandat D-288, tranche rd-0e ; RD-0e) : demande d'écran (`getDisplayMedia`) de la fenêtre principale,
    // pendant une capture armée **avec le son du poste** seulement (`displayMediaGrant`). Seul le son du système
    // (`loopback`, Windows ; macOS à vérifier) est accordé ; l'image que Chromium exige est celle de la fenêtre qui
    // demande, jamais l'écran ni la fenêtre d'une autre application, et l'interface l'arrête aussitôt sans l'enregistrer.
    // Aucun sélecteur du système, aucun `desktopCapturer`.
    session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
      const frame = request.frame;
      const main = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null;
      const grant = displayMediaGrant(
        {
          trusted: !!frame && isTrustedSender(frame.url),
          audioRequested: request.audioRequested,
          videoRequested: request.videoRequested,
          ownTopFrame: !!frame && !!main && frame.parent === null && frame.processId === main.mainFrame.processId && frame.routingId === main.mainFrame.routingId,
        },
        !!backend && backend.microphone.isSystemAudioArmed(),
      );
      if (!grant || !frame) return callback(null);
      callback(grant.ownWindowVideo ? { video: frame, audio: grant.audio } : { audio: grant.audio });
    });
    // Périphériques (USB, série, HID, Bluetooth…) et téléchargements : jamais depuis l'interface (SEC-A-4).
    session.defaultSession.setDevicePermissionHandler(() => false);
    // Correcteur orthographique sans réseau (SEC-03) : dictionnaires livrés (`resources/dictionaries`), jamais téléchargés.
    useBundledDictionaries(
      session.defaultSession,
      app.isPackaged ? join(process.resourcesPath, 'dictionaries') : join(__dirname, '..', '..', 'resources', 'dictionaries'),
      app.getPath('userData'),
    );
    session.defaultSession.on('will-download', (event) => event.preventDefault());
    // SEC-D-5 (CH-102) : durcissement NTFS du dossier des réglages du poste **avant** la construction du
    // backend — `secrets.json`, `*.posvault`, `vault.json`, jetons et l'état initial des points héritent les
    // deux ACE (compte courant + SYSTEM) ; un coffre `.posvault` déclaré hors du dossier est durci à part.
    // Jamais bloquant (le lancement ne casse pas), jamais silencieux : toute anomalie est affichée sur la
    // console et rendue par `vault.status` (bannière de l'interface, revue du 2026-10-14 zone 1 M-3) ; un accès
    // retiré par la pose, ou une DACL qui n'a pas pu être relue, est dit sur la console (le poste n'a pas de journal).
    // Journal technique du poste (SM-05, §47) : dossier de l'application, hors espace ; lignes en liste fermée de champs, aucune donnée sensible.
    configureTechLog(join(app.getPath('userData'), 'logs'));
    // OPS-N02 : démarrage avec version et construction, arrêts inattendus des processus, erreurs non rattrapées.
    // FSE-13 : marque d'arrêt propre dans le même dossier (arrêt précédent anormal signalé au démarrage).
    startMainTechLog(app, { version: process.env.POS_APP_VERSION ?? app.getVersion(), build: appBuildFromStamp()?.commit, markDir: join(app.getPath('userData'), 'logs') });
    const aclNotices = stationAclNotices(hardenStationStorage(app.getPath('userData')));
    for (const line of aclNotices.console) console.warn(line);
    const storageWarnings: string[] = [...aclNotices.warnings];
    // Aiguillage de développement (ignoré en empaqueté) : `PROJECT_OS_SIMULATE_ACL_FAILURE=1` simule un durcissement
    // refusé, pour rejouer la bannière hors Windows (e2e `vault.spec.ts`).
    if (!app.isPackaged && process.env.PROJECT_OS_SIMULATE_ACL_FAILURE === '1') {
      storageWarnings.push(aclStatusMessage(app.getPath('userData'), { kind: 'failed', reason: 'échec simulé (aiguillage de développement)' }));
    }
    // SAP-11 : préférences gardées par l'interface quand elle était servie par `file:`, reprises avant la première fenêtre.
    await adoptFileStorage(session.defaultSession, app.getPath('userData'), INTERFACE_DIR, hadBrowserStorage);
    handleInterface(session.defaultSession, INTERFACE_DIR, 'index.html');
    // SEC-N01 (D-396), SAP-10, SAP-11 : la fenêtre ne lit aucun fichier du poste (`file:`) et n'a besoin d'aucun réseau. Ce
    // filtre de la session coupe toute autre adresse que celles de l'interface, quelle que soit la façon de lire (fetch,
    // XMLHttpRequest, image, police, cadre), en plus de la règle de contenu de la page. Toute lecture de fichier passe par la
    // partie locale, qui contrôle le chemin.
    session.defaultSession.webRequest.onBeforeRequest((details, callback) =>
      callback({ cancel: pageRequestRefused(details.url, details.webContentsId !== undefined || details.initiatorOrigin !== undefined, trustContext) }),
    );
    // WebRTC échappe à ce filtre (SAP-10) : le réseau de la session est coupé, UDP et TCP, avant la première fenêtre.
    await session.defaultSession.setProxy(noNetworkProxy(DEV_ORIGIN));
    cutNameLookups();
    // Clé du poste (D-331) : ouverte ici par la protection du système (DPAPI sous Windows), remise à la partie locale qui en
    // chiffre les secrets du poste et les clés des espaces gardées ici (`station-cipher.ts`).
    const stationKey = loadStationKey(app.getPath('userData'), safeStorageCipher(safeStorage, process.platform));
    if (stationKey.warning) {
      console.warn(`[securite] ${stationKey.warning}`);
      storageWarnings.push(stationKey.warning);
    }
    extensionHost = createExtensionHost();
    // Méthodes servies par ce processus (dialogues, presse-papiers, rappels, raccourcis) : la partie locale les reçoit
    // comme les autres (lot atomique, gardes) puis les renvoie ici. `backend` est lu au moment de l'appel.
    const client = (): BackendClient => {
      if (!backend) throw new Error('Partie locale arrêtée.');
      return backend;
    };
    // Aiguillages d'essai de la mise à jour (ignorés en empaqueté) : `src/main/updates/dev-switches.ts`.
    const updateDev = updateDevSwitches(process.env, app.isPackaged);
    const fakeInstallLog = updateDev.fakeInstallLog;
    updater = new AppUpdater({
      currentVersion: process.env.POS_APP_VERSION ?? app.getVersion(),
      keys: [...TRUSTED_UPDATE_KEYS, ...updateDev.extraKeys],
      windowsThumbprints: TRUSTED_WINDOWS_CERT_THUMBPRINTS,
      // Installation simulée (essais) : le poste se présente comme le Windows 64 bits de l'installateur.
      platform: fakeInstallLog !== null ? 'win32-x64' : `${process.platform}-${process.arch}`,
      // Édition installée (D-334) : l'installateur complet livre le modèle de transcription dans resources/engine/models.
      edition: app.isPackaged && existsSync(join(process.resourcesPath, 'engine', 'models', 'whisper-small')) ? 'complet' : 'leger',
      cannotInstall: fakeInstallLog !== null ? null : cannotInstallReason(app.isPackaged, process.platform, process.arch, process.execPath, process.env),
      read: () => storedUpdateSettingsOf(client().settings.get().updates),
      write: (next) => void client().settings.update((draft) => void (draft.updates = next)),
      today: () => toIsoDate(new Date()),
      now: () => new Date(),
      fetchText: fetchTextHttps,
      openUrl: openHttps,
      downloadsDir: () => join(app.getPath('userData'), 'updates'),
      problemFile: () => join(app.getPath('userData'), 'update-problem.txt'),
      confirmSource: (location) => (fakeInstallLog ? Promise.resolve(true) : confirmUpdateSource(mainWindow, APP_NAME, location)),
      confirm: (info) => (fakeInstallLog ? Promise.resolve(true) : confirmUpdate(mainWindow, APP_NAME, info)),
      windowsSignatureOf,
      requestQuit,
      launchInstaller: (path) => (fakeInstallLog ? recordFakeInstall(fakeInstallLog, path) : launchNsisInstaller(path)),
    });
    // Rappel de bureau au lancement (P3a). Aiguillage de développement (ignoré en empaqueté) : `PROJECT_OS_FAKE_NOTIFICATION=<fichier>`
    // remplace la notification du système par une ligne JSON écrite dans ce fichier (`…:unsupported` simule un poste sans notification).
    const desktopReminders = new DesktopReminders({
      port: fakeNotificationPort() ?? electronNotificationPort(Notification),
      read: () => reminderSettingsOf(client().settings.get()),
      write: (patch) => {
        const next = client().settings.update((draft) => {
          if (patch.enabled !== undefined) draft.desktopReminders = patch.enabled;
          if (patch.frequency !== undefined) draft.reminderFrequency = patch.frequency;
          if (patch.hour !== undefined) draft.reminderHour = patch.hour;
          if (patch.background !== undefined) draft.backgroundMode = patch.background;
          if (patch.taskHours !== undefined) draft.taskHourReminders = patch.taskHours;
        });
        // Icône et démarrage avec la session suivent le réglage aussitôt (EP-14).
        if (patch.background !== undefined) background?.apply();
        return reminderSettingsOf(next);
      },
      today: () => toIsoDate(new Date()),
      workspaceId: () => backend?.currentInfo?.id ?? null,
      lastDay: (id) => client().settings.get().reminderDays[id] ?? null,
      setLastDay: (id, day) => void client().settings.update((draft) => noteDay(draft.reminderDays, id, day)),
      focusWindow: showMainWindow,
      title: APP_NAME,
    });
    // Rappels des cartes du tableau (TL1B, D-69) : service séparé de celui ci-dessus (ses réglages, sa garde, son texte).
    const boardReminders = new BoardDesktopReminders({
      read: () => readBoardSettings(client().settings),
      write: (patch) => writeBoardSettings(client().settings, patch),
      port: fakeNotificationPort() ?? electronNotificationPort(Notification),
      today: () => toIsoDate(new Date()),
      workspaceId: () => backend?.currentInfo?.id ?? null,
      lastDay: (id) => client().settings.get().boardReminderDays[id] ?? null,
      setLastDay: (id, day) => void client().settings.update((draft) => noteDay(draft.boardReminderDays, id, day)),
      focusWindow: showMainWindow,
      title: `${APP_NAME} · Cartes du tableau`,
    });
    const quick = createQuickWindow({
      interfaceDir: INTERFACE_DIR,
      devOrigin: DEV_ORIGIN,
      isTrustedSender,
      mainWindow: () => mainWindow,
      showMainWindow,
      workspaceOpen: () => !appQuitting && !!backend?.currentInfo && !backend.isOpening,
      quitting: () => appQuitting,
      read: () => readQuickSettings(client().settings.get().quickAdd),
      write: (next) => void client().settings.update((draft) => void (draft.quickAdd = next)),
      noteInput: (type) => {
        if (ACTIVE_INPUT.has(type)) workspaceLock?.noteActivity();
      },
    });
    quickWindow = quick;
    const hostContents = () => (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed() && !mainWindow.webContents.isCrashed() ? mainWindow.webContents : null);
    const launched = new LaunchRequests({
      workspaceOpen: () => !appQuitting && !!backend?.currentInfo && !backend.isOpening,
      showMainWindow,
      addTask: () => quick.pressed(),
      tellHost: (request) => {
        const wc = hostContents();
        if (!wc || wc.isLoading()) return false;
        wc.send('pos:launch-request', request);
        return true;
      },
    });
    launches = launched;
    ipcMain.on('pos:launch-host-ready', (event) => {
      if (!!event.senderFrame && isTrustedSender(event.senderFrame.url) && isMainWindowSender(event.sender.id, hostContents()?.id ?? null)) launched.hostReady();
    });
    beside = createBesideWindow({
      url: DEV_URL ?? interfaceUrl('index.html'),
      isTrustedSender,
      mainWindow: () => mainWindow,
      workspaceOpen: () => !appQuitting && !!backend?.currentInfo && !backend.isOpening,
      invoke: (method, params) => client().invoke(method, params),
      toMain: (request) => launched.show(request),
      background: () => loadWindowState(app.getPath('userData'))?.background ?? WINDOW_BACKGROUND.light,
      noteInput: (type) => {
        if (ACTIVE_INPUT.has(type)) workspaceLock?.noteActivity();
      },
      refused: app.isPackaged ? undefined : (method) => console.warn(`[a-cote] appel refusé : ${method}`),
      devTools: !app.isPackaged,
    });
    if (process.platform === 'win32' && app.isPackaged) registerWithWindows(app, process.execPath);
    launched.from(process.argv);
    const preview = createFormPreview({
      mainWindow: () => mainWindow,
      noteInput: (type) => {
        if (ACTIVE_INPUT.has(type)) workspaceLock?.noteActivity();
      },
    });
    formPreview = preview;
    const hostHandlers = {
      ...createShellHandlers(
        () => mainWindow,
        () => backend?.currentInfo?.directory ?? null,
        secretClipboard,
        desktopReminders,
        // Dossier des documents réglé sur ce poste (P4B) : ses fichiers s'ouvrent comme ceux de l'espace.
        () => backend?.documentsDir ?? null,
        boardReminders,
        // Touches f et x du filtre (TL3) : réglage de ce poste.
        new KeyShortcuts({ read: () => readShortcutSettings(client().settings), write: (patch) => writeShortcutSettings(client().settings, patch) }),
        updater,
        () => backend?.projectFolders ?? [],
        quick,
        preview,
      ),
      // Copie des communications (COM-1a) : seule `communications.copy` est servie ici, les autres méthodes restent à la partie locale.
      ...createCommunicationsHandlers(),
    };
    // Partie locale dans son processus séparé (US-017, D-331) : base chiffrée, coffre, modules ; ce processus garde la
    // fenêtre, les permissions, l'impression, l'hôte des extensions et le lancement des autres processus.
    // Aperçus et copies en clair laissés dans le dossier temporaire par un arrêt brutal : retirés avant la partie locale (FDP-05).
    cleanStalePrivateDirs();
    // Module SQLite (il reçoit la clé de l'espace) contrôlé avant tout chargement dans l'application installée (SAP-09, EFC-08).
    const sqliteBinding = sqliteBindingPath();
    const sqliteProblem = app.isPackaged ? nativeModuleProblem(sqliteBinding, typeof __POS_SQLITE_SHA256__ !== 'undefined' ? __POS_SQLITE_SHA256__ : undefined) : null;
    if (sqliteProblem) throw new Error(sqliteProblem);
    const proc = forkBackendProcess();
    backendProcess = proc;
    const started = new BackendClient(proc.peer, {
      hostHandlers,
      // Impression en PDF des documents produits en HTML (L-17) : fenêtre cachée sur une session dédiée, sans réseau.
      printer: new ElectronHtmlPrinter(),
      extensionHost,
      // Processus Node séparés (transcription) par `utilityProcess` : aucun ne dépend du fusible RunAsNode, coupé à la construction
      // (SEC-02).
      nodeHost: electronNodeProcessHost,
      // SAP-06 : PDF, sections OneNote, export XLSB et bases LibreOffice lus dans des fenêtres cachées en bac à sable, sans réseau ni fichiers.
      pdfTextReader: new ElectronPdfTextReader(),
      readScan: readScanInPage,
      readOne: readOneInPage,
      convertXlsb: convertXlsbInPage,
      readOdb: readOdbInPage,
      // D-652 : session en mémoire, sans aucune page, qui suit le proxy du poste (celle de l'interface n'a pas de réseau).
      findProxy: proxyFinder({
        resolve: (url) => session.fromPartition(PROXY_SESSION, { cache: false }).resolveProxy(url),
        reload: () => session.fromPartition(PROXY_SESSION, { cache: false }).forceReloadProxyConfig(),
        network: () => JSON.stringify(Object.values(networkInterfaces()).flat().filter((a) => a && !a.internal).map((a) => a!.address).sort()),
        withNames: withNameLookups,
      }),
    });
    await started.start(
      {
        settingsDir: app.getPath('userData'),
        appName: APP_NAME,
        appVersion: process.env.POS_APP_VERSION ?? app.getVersion(),
        appBuild: appBuildFromStamp(),
        platform: process.platform,
        desktop: true,
        // `PROJECT_OS_WORKSPACES_DIR` est un aiguillage de développement (SEC-A-1) : ignoré en empaqueté.
        // FSE-07 : Documents synchronisé (OneDrive de la DSI…) → espaces proposés dans un dossier du PC, `<profil>\Project OS`.
        defaultWorkspacesDir: (app.isPackaged ? undefined : process.env.PROJECT_OS_WORKSPACES_DIR) ?? defaultWorkspacesRoot(app.getPath('documents'), app.getPath('home'), APP_NAME),
        defaultUserName: safeUserName(),
        packaged: app.isPackaged,
        // Moteur SQLite chiffré (D-315) : module natif N-API livré hors de l'archive (`resources/sqlite/`, electron-builder.yml),
        // ou pris dans node_modules en développement.
        sqliteBinding,
        windowsLogin: windowsLoginModule(),
        techLogDir: join(app.getPath('userData'), 'logs'),
        stationKey: stationKey.key,
        // Coffre à mots de passe du poste (CH-87, SEC-01, décision propriétaire) : trousseau du système (`secrets.json`, chiffré par
        // la clé du poste), coffre applicatif `.posvault` déclaré/créé ; jamais de clair (D-325).
        // Aiguillage de développement (ignoré en empaqueté) : `PROJECT_OS_NO_KEYRING=1` simule un poste sans trousseau (coffre applicatif seul).
        noKeyring: !app.isPackaged && process.env.PROJECT_OS_NO_KEYRING === '1',
        // Aiguillage d'essai (ignoré en empaqueté, D-396) : « Se souvenir sur ce poste » permis sans trousseau (Linux des essais).
        rememberWithoutProtection: !app.isPackaged && process.env.PROJECT_OS_REMEMBER_UNPROTECTED === '1',
        storageWarnings,
        extensionStatus: extensionHost.status(),
        parentPid: process.pid,
        // Aiguillage d'essai (ignoré en empaqueté, comme `PROJECT_OS_NO_KEYRING`) : module chargé dans la partie locale.
        testRequire: app.isPackaged ? null : process.env.PROJECT_OS_E2E_BACKEND_REQUIRE || null,
        // Aiguillage d'essai (ignoré en empaqueté) : dossiers des essais de bout en bout tenus pour choisis (SEC-N11, D-425).
        e2eChosenRoots: app.isPackaged ? null : process.env.PROJECT_OS_E2E_CHEMINS_CHOISIS?.split(delimiter).filter((r) => r !== '') || null,
        // Aiguillage d'essai (ignoré en empaqueté) : dossiers du poste qui jouent un serveur (D-490).
        e2eServers: app.isPackaged ? null : process.env.PROJECT_OS_E2E_SERVEURS?.split(delimiter).filter((r) => r !== '') || null,
      },
      Object.keys(hostHandlers),
    );
    backend = started;
    const b = started;
    // Arrêt inattendu de la partie locale : dit, puis l'application se ferme (rien n'est réparé à la place de la personne).
    void proc.exited.then((code) => {
      started.closed();
      if (backend === started) backend = null;
      backendProcess = null;
      if (appQuitting) return;
      console.error(`[partie-locale] arrêt inattendu (code ${code ?? 'inconnu'}).`);
      dialog.showErrorBox(`${APP_NAME} doit se fermer`, `La partie de ${APP_NAME} qui garde vos données s’est arrêtée de façon inattendue (code ${code ?? 'inconnu'}).\n\nLes modifications enregistrées sont conservées. Relancez ${APP_NAME}.`);
      app.quit();
    });
    // Arrière-plan des rappels (EP-14, US-048) : icône de la zone de notification et démarrage avec la session Windows.
    background = new BackgroundMode({
      enabled: () => b.settings.get().backgroundMode,
      loginItem: loginItemPort(),
      tray: electronTray,
      // Pendant l'arrêt (fenêtre déjà fermée), l'icône ne recrée rien.
      open: () => (appQuitting ? undefined : mainWindow && !mainWindow.isDestroyed() ? showMainWindow() : createWindow()),
      quit: requestQuit,
      noticeShown: () => b.settings.get().backgroundNoticeShown,
      markNoticeShown: () => void b.settings.update((draft) => void (draft.backgroundNoticeShown = true)),
      notice: () => {
        const port = fakeNotificationPort() ?? electronNotificationPort(Notification);
        if (!port.isSupported()) return;
        const n = port.create({ title: APP_NAME, body: `${APP_NAME} reste ouvert dans la zone de notification pour vos rappels. Pour le quitter : clic droit sur son icône, puis « Quitter ${APP_NAME} ».` });
        n.onClick(showMainWindow);
        n.show();
      },
    });
    background.apply();
    const lockedTimer = setInterval(() => {
      const st = b.settings.get();
      const now = new Date();
      // Rappel posé par la personne (D-602), arrivé pendant que l'Espace de travail est verrouillé.
      desktopReminders.invitePersonal({ workspaceOpen: b.currentInfo !== null, opening: b.isOpening, now });
      // Étape de déroulé qui approche, de même (D-832).
      desktopReminders.inviteStep({ workspaceOpen: b.currentInfo !== null, opening: b.isOpening, now });
      // Tâche du plan dont l'heure est venue, si la personne l'a demandé (D-1566).
      desktopReminders.inviteTask({ workspaceOpen: b.currentInfo !== null, opening: b.isOpening, now });
      // Rappel du jour et cartes du tableau que Windows a refusé de montrer.
      desktopReminders.retryRefused();
      boardReminders.retryRefused();
      // Invitation de 9 h quand l'espace n'est pas déverrouillé (D-316).
      desktopReminders.inviteLocked({
        background: st.backgroundMode && background?.hidesOnClose(false) === true,
        enabled: st.desktopReminders,
        daily: st.reminderFrequency === 'daily',
        hour: st.reminderHour,
        lastWorkspace: st.lastWorkspace !== null,
        workspaceOpen: b.currentInfo !== null,
        opening: b.isOpening,
        nowHour: now.getHours(),
        today: toIsoDate(now),
      });
    }, 60_000);
    app.once('will-quit', () => clearInterval(lockedTimer));
    // Verrouillage de l'espace (FDP-04, D-465) : session Windows verrouillée, mise en veille, inactivité réglable.
    const lock = new WorkspaceLock({
      open: () => !appQuitting && !installerClose.asking && b.alive && b.currentInfo !== null && !b.isOpening,
      opening: () => !appQuitting && b.alive && b.isOpening,
      afterMinutes: () => b.settings.get().lockAfterMinutes,
      systemIdleSeconds: () => powerMonitor.getSystemIdleTime(),
      projecting: () => publicWindow !== null,
      readiness: () => b.lockReadiness(),
      shelter: () => shelterTyping(false),
      lock: (reason) => b.lockWorkspace(reason),
      refused: (why) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(LOCK_REFUSED_CHANNEL, why);
      },
    });
    workspaceLock = lock;
    powerMonitor.on('lock-screen', () => void lock.sessionLocked());
    powerMonitor.on('unlock-screen', () => lock.sessionUnlocked());
    powerMonitor.on('suspend', () => void lock.suspending());
    powerMonitor.on('resume', () => void lock.resumed());
    const lockTimer = setInterval(() => void lock.tick(), LOCK_TICK_MS);
    app.once('will-quit', () => clearInterval(lockTimer));
    ipcMain.on(SHELTER_ANSWER_CHANNEL, (event, id: unknown, answer: unknown) => {
      if (!event.senderFrame || !isTrustedSender(event.senderFrame.url)) return;
      if (!isMainWindowSender(event.sender.id, mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null)) return;
      shelter.answered(id, answer);
    });
    // Bouton « Verrouiller » (D-888) : seule la fenêtre principale, de confiance, sans donnée.
    ipcMain.on(LOCK_NOW_CHANNEL, (event) => {
      if (!event.senderFrame || !isTrustedSender(event.senderFrame.url)) return;
      if (!isMainWindowSender(event.sender.id, mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null)) return;
      void lock.lockNow();
    });
    // Écritures en attente vidées (SAP-01) : seule la fenêtre principale, de confiance, sans donnée.
    ipcMain.on(FLUSH_DONE_CHANNEL, (event) => {
      if (!event.senderFrame || !isTrustedSender(event.senderFrame.url)) return;
      if (!isMainWindowSender(event.sender.id, mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null)) return;
      closeFlush.answered();
    });
    // Réponse de la garde de fermeture (SM-10) : seule la fenêtre principale, de confiance, et seulement un booléen.
    ipcMain.on(CLOSE_ANSWER_CHANNEL, (event, answer: unknown) => {
      if (typeof answer !== 'boolean') return;
      if (!event.senderFrame || !isTrustedSender(event.senderFrame.url)) return;
      if (!isMainWindowSender(event.sender.id, mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null)) return;
      // La croix, en arrière-plan : l'enregistrement est arrêté et gardé, la fenêtre se cache comme d'habitude.
      if (answer && background?.hidesOnClose(quitAsked)) hideMainWindow();
      else if (answer) closeMainWindowNow();
      else {
        quitRequested = false;
        // « Pas maintenant » : une mise à jour qui attendait la fermeture est oubliée (D-338).
        updater?.cancelPending();
        clearCloseAskTimer();
        // La fermeture venait peut-être de la barre des tâches : fenêtre réduite ou en arrière-plan, le dialogue serait invisible.
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      }
    });
    ipcMain.handle(IPC_INVOKE_CHANNEL, async (event, payload: { method?: unknown; params?: unknown; batch?: unknown }) => {
      if (!event.senderFrame || !isTrustedSender(event.senderFrame.url)) {
        return { ok: false, error: { code: 'FORBIDDEN', message: 'Origine non autorisée.' } };
      }
      // Défense en profondeur (SCR-E4) : seule la fenêtre principale appelle, quelle que soit l'URL qu'une autre fenêtre aurait chargée.
      if (!isMainWindowSender(event.sender.id, mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null)) {
        return { ok: false, error: { code: 'FORBIDDEN', message: 'Origine non autorisée.' } };
      }
      if (typeof payload?.method !== 'string') {
        return { ok: false, error: { code: 'VALIDATION', message: 'Appel invalide.' } };
      }
      const publicMethod = PUBLIC_SCREEN_METHODS.find((m) => m === payload.method);
      if (publicMethod) return handlePublicScreenCall(publicMethod, payload.params);
      // Charge utile bornée avant distribution (SEC-A-6 : la borne couvre le plus grand binaire contractuel,
      // l'audio décodé de la transcription locale ; profondeur bornée aussi).
      if (measureIpcBytes(payload) > IPC_PARAMS_MAX_BYTES) {
        return { ok: false, error: { code: 'VALIDATION', message: `Charge utile trop volumineuse (${Math.round(IPC_PARAMS_MAX_BYTES / 1024 / 1024)} Mio au plus).` } };
      }
      // Lot atomique (DATA-01, D-314) : absent ou numéro borné ; toute autre forme refusée, jamais ignorée.
      const batch = payload.batch;
      if (batch !== undefined && !(typeof batch === 'string' && batch.length > 0 && batch.length <= 64)) {
        return { ok: false, error: { code: 'VALIDATION', message: 'Appel invalide.' } };
      }
      return b.invoke(payload.method, payload.params, batch === undefined ? undefined : { batch });
    });
    b.onChange((notices) => {
      send('data.changed', notices);
      beside?.tell('data.changed', notices);
    });
    b.onWorkspaceChanged((info) => {
      if (info) workspaceLock?.noteActivity();
      // Verrouillé entre deux passages de la minuterie : la personne était là, l'invitation du jour n'a plus lieu d'être.
      else if (new Date().getHours() >= b.settings.get().reminderHour) desktopReminders.settleLocked(toIsoDate(new Date()));
      // Changer ou fermer l'espace met fin à la projection : l'écran public ne garde pas le dernier titre.
      closePublicWindow();
      // La petite fenêtre d'ajout non plus ne garde rien de l'Espace de travail qui se ferme.
      quick.closed();
      preview.close();
      beside?.close();
      sendPublicState();
      send('workspace.changed', info);
    });
    b.onWorkspaceOpening((opening) => send('workspace.opening', opening));
    // Réouverture annoncée avant la fenêtre, lancée une fois la fenêtre affichée (EC-25, revue NOUVEAU-C-5) : son
    // premier pas synchrone (contrôle et instantané de la base) ne retarde plus l'affichage.
    const reopen = (await b.prepareReopen()) !== null;
    startHidden = hiddenStart && reopen && background.hidesOnClose(false);
    buildMenu();
    createWindow();
    quick.apply();
    // Lancement caché (EP-14) : la fenêtre ne sera pas montrée, la réouverture part dès qu'elle est prête.
    const reopenNow = () => setImmediate(() => void b.reopenLast());
    if (startHidden) {
      // Réouverture en échec (espace verrouillé, mot de passe demandé sur un poste neuf…) : la fenêtre est montrée, qui le dit.
      mainWindow?.once('ready-to-show', () =>
        setImmediate(() =>
          void b.reopenLast().then((r) => {
            if (r.error) showMainWindow();
          }),
        ),
      );
    } else if (reopen) mainWindow?.once('show', reopenNow);
  }).catch((e: unknown) => {
    // Échec du démarrage (protections des codes illisibles, réglages du poste inaccessibles, construction du backend…) :
    // jamais un processus sans fenêtre ni message (revue du 2026-10-14 zone 1 m-6). Le motif est dit, puis l'application
    // se ferme ; rien n'est réparé ni effacé à la place de l'utilisateur.
    const reason = e instanceof Error ? e.message : String(e);
    console.error(`[demarrage] ${reason}`);
    dialog.showErrorBox(`${APP_NAME} n’a pas pu démarrer`, `${reason}\n\nRien n’a été réparé ni effacé. Corrigez la cause indiquée (ou restaurez le fichier concerné depuis une sauvegarde), puis relancez ${APP_NAME}.`);
    app.exit(1);
  });

  app.on('before-quit', () => {
    appQuitting = true;
  });
  app.on('window-all-closed', () => app.quit());
  // Mise à jour (D-338) : l'installateur contrôlé s'exécute quand l'application a fini de se fermer (base et verrous libérés).
  app.on('quit', () => {
    recordCleanStop(); // FSE-13 : fermeture normale, dite au journal technique.
    updater?.launchPendingAtQuit();
  });
  app.on('will-quit', (event) => {
    stopSealedPages();
    // Secret copié par `shell.copySecret` (P-8) : retiré du presse-papiers s'il y est encore (lecture asynchrone
    // attendue au plus 2 s, puis nouvelle demande de fermeture au tour suivant ; une seule fois, MC17-P8-2).
    if (deferQuitForSecret(secretClipboard, () => app.quit())) {
      event.preventDefault();
      return;
    }
    extensionHost?.dispose();
    background?.dispose();
    quickWindow?.dispose();
    const b = backend;
    if (!b || shuttingDown) return;
    // Partie locale arrêtée proprement avant de quitter (revue NOUVEAU-C-6, US-017) : une ouverture en cours est annulée
    // puis attendue, l'espace est fermé (verrou et base libérés), puis son processus s'arrête. Au plus 15 s d'attente.
    event.preventDefault();
    shuttingDown = true;
    const proc = backendProcess;
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<void>((resolve) => (timer = setTimeout(resolve, SHUTDOWN_WAIT_MS)));
    void Promise.race([b.shutdown().catch(() => undefined), limit]).finally(() => {
      clearTimeout(timer);
      backend = null;
      proc?.kill();
      app.quit();
    });
  });
}

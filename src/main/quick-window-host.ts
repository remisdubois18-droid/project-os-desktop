/** Electron derrière `quick-window.ts` (D-747) : la petite fenêtre d'ajout, durcie comme l'écran public, et ses canaux. */
import { BrowserWindow, globalShortcut, ipcMain, screen, session, type IpcMainEvent } from 'electron';
import { join } from 'node:path';
import type { ToQuickHost } from '../core/ui/quick-window';
import { handleInterface, interfaceUrl } from './interface-protocol';
import { isMainWindowSender } from './public-screen';
import { QuickWindow, type QuickSettings } from './quick-window';
import { offerTextMenu } from './text-menu';
import { noNetworkProxy } from './trust';

const TO_WINDOW = 'pos:quick-add-show';
const FROM_WINDOW = 'pos:quick-add-window';
const TO_HOST = 'pos:quick-add-ask';
const FROM_HOST = 'pos:quick-add-answer';
const HOST_READY = 'pos:quick-add-host-ready';
const SIZE = { width: 640, height: 210 };

export interface QuickWindowHostDeps {
  interfaceDir: string;
  devOrigin: string | null;
  isTrustedSender: (url: string) => boolean;
  mainWindow: () => BrowserWindow | null;
  showMainWindow: () => void;
  workspaceOpen: () => boolean;
  /** L'application s'arrête : la petite fenêtre se ferme vraiment, sinon elle retiendrait l'arrêt. */
  quitting: () => boolean;
  read: () => QuickSettings;
  write: (next: QuickSettings) => void;
  /** Geste dans la petite fenêtre : la personne est là, l'Espace de travail ne se verrouille pas. */
  noteInput: (type: string) => void;
}

export function createQuickWindow(deps: QuickWindowHostDeps): QuickWindow {
  let win: BrowserWindow | null = null;
  const mainContents = () => {
    const w = deps.mainWindow();
    return w && !w.isDestroyed() && !w.webContents.isDestroyed() && !w.webContents.isCrashed() ? w.webContents : null;
  };

  const create = (): BrowserWindow => {
    const ses = session.fromPartition('pos-quick-add');
    // Aucun correcteur dans cette session : Chromium y téléchargerait ses dictionnaires chez Google (SEC-03).
    ses.setSpellCheckerEnabled(false);
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    ses.setDevicePermissionHandler(() => false);
    ses.removeAllListeners('will-download');
    ses.on('will-download', (event) => event.preventDefault());
    handleInterface(ses, deps.interfaceDir, 'quick-add.html');
    ses.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !deps.isTrustedSender(details.url) }));
    const networkCut = ses.setProxy(noNetworkProxy(deps.devOrigin));
    const w = new BrowserWindow({
      ...SIZE,
      title: 'Ajouter une tâche',
      show: false,
      frame: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      webPreferences: {
        session: ses,
        preload: join(__dirname, '../preload/preload-quick-add.js'),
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
    w.setMenu(null);
    offerTextMenu(w);
    const wc = w.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('will-redirect', (e) => e.preventDefault());
    wc.on('will-frame-navigate', (e) => e.preventDefault());
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    wc.on('input-event', (_e, input) => deps.noteInput(input.type));
    // Alt + F4 : elle se cache, sa phrase attend le prochain appui.
    w.on('close', (e) => {
      if (deps.quitting()) return;
      e.preventDefault();
      w.hide();
    });
    const failed = (why: string) => {
      if (win !== w) return;
      console.error(`[ajout-rapide] petite fenêtre indisponible : ${why}`);
      quick.closed();
      deps.showMainWindow();
    };
    wc.on('render-process-gone', (_e, details) => failed(details.reason));
    networkCut
      .then(() => (w.isDestroyed() ? undefined : w.loadURL(deps.devOrigin !== null ? `${deps.devOrigin}/quick-add.html` : interfaceUrl('quick-add.html'))))
      .catch((e: Error) => failed(e.message));
    return w;
  };

  const quick = new QuickWindow({
    shortcuts: {
      register: (keys, pressed) => globalShortcut.register(keys, pressed),
      unregister: (keys) => globalShortcut.unregister(keys),
      setSuspended: (suspended) => globalShortcut.setSuspended(suspended),
    },
    read: deps.read,
    write: deps.write,
    workspaceOpen: deps.workspaceOpen,
    showMainWindow: deps.showMainWindow,
    tellHost: (message: ToQuickHost) => {
      const wc = mainContents();
      if (!wc || wc.isLoading()) return false;
      wc.send(TO_HOST, message);
      return true;
    },
    window: {
      prepare: () => void (win ??= create()),
      show: () => {
        if (!win) return;
        // Sur l'écran où la personne travaille, au tiers de la hauteur.
        const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
        if (!win.isVisible()) win.setBounds({ x: Math.round(workArea.x + (workArea.width - SIZE.width) / 2), y: Math.round(workArea.y + (workArea.height - SIZE.height) / 3), ...SIZE });
        win.show();
        win.focus();
      },
      hide: () => win?.hide(),
      destroy: () => {
        const w = win;
        win = null;
        if (w && !w.isDestroyed()) w.destroy();
      },
      send: (message) => win?.webContents.send(TO_WINDOW, message),
    },
  });

  const from = (event: IpcMainEvent, id: number | null): boolean => !!event.senderFrame && deps.isTrustedSender(event.senderFrame.url) && isMainWindowSender(event.sender.id, id);
  ipcMain.on(FROM_WINDOW, (event, message: unknown) => {
    if (from(event, win?.webContents.id ?? null)) quick.fromWindow(message);
  });
  ipcMain.on(FROM_HOST, (event, message: unknown) => {
    if (from(event, mainContents()?.id ?? null)) quick.fromHost(message);
  });
  ipcMain.on(HOST_READY, (event) => {
    if (from(event, mainContents()?.id ?? null)) quick.hostReady();
  });
  return quick;
}

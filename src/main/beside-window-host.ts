/**
 * Fenêtre « à côté » (D-1393) : un second projet, en lecture, pendant qu'on travaille dans la fenêtre principale. Une seule fenêtre écrit : la
 * principale. Celle-ci a son canal, qui n'accepte que les lectures de `BESIDE_METHODS`. Elle se ferme avec l'Espace de travail.
 */
import { BrowserWindow, ipcMain, screen, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import type { ApiResponse } from '../core/contracts/api';
import { IPC_EVENT_CHANNEL, type AppEventMap } from '../core/contracts/bridge';
import { UUID_PATTERN } from '../core/domain/ids';
import { BESIDE_METHODS, BESIDE_MIN, BESIDE_REFUSAL } from '../core/ui/beside';
import { parseBesideRequest, type LaunchRequest } from '../core/ui/launch-request';
import type { WindowBackground } from '../core/ui/window-background';
import { isMainWindowSender } from './public-screen';
import { createScreenShare, type Place } from './screen-share';
import { offerTextMenu } from './text-menu';
import { measureIpcBytes } from './trust';

const OPEN = 'pos:beside-open';
const INVOKE = 'pos:beside-invoke';
const SHOW = 'pos:beside-show';
const TO_MAIN = 'pos:beside-to-main';
/** Une lecture porte quelques identifiants et un filtre. */
const PARAMS_MAX_BYTES = 256 * 1024;
const refused = (code: 'FORBIDDEN' | 'VALIDATION', message: string): ApiResponse => ({ ok: false, error: { code, message } });

export interface BesideDeps {
  url: string;
  isTrustedSender: (url: string) => boolean;
  mainWindow: () => BrowserWindow | null;
  workspaceOpen: () => boolean;
  invoke: (method: string, params: unknown) => Promise<unknown>;
  toMain: (request: LaunchRequest) => void;
  background: () => WindowBackground;
  /** Geste dans cette fenêtre : la personne est là, l'Espace de travail ne se verrouille pas. */
  noteInput: (type: string) => void;
  /** Appel refusé : dit sur la console pendant le développement, pour repérer une lecture oubliée dans `BESIDE_METHODS`. */
  refused?: ((method: string) => void) | undefined;
  devTools: boolean;
}

export interface BesideWindow {
  close(): void;
  tell<E extends keyof AppEventMap>(event: E, payload: AppEventMap[E]): void;
  /** Place de la fenêtre principale à garder pour le prochain lancement, tant que l'écran est partagé ou qu'elle ne lui est pas rendue. */
  mainBefore(): Place | null;
  owns(contentsId: number | undefined): boolean;
}

export function createBesideWindow(deps: BesideDeps): BesideWindow {
  let win: BrowserWindow | null = null;
  const main = () => {
    const w = deps.mainWindow();
    return w && !w.isDestroyed() ? w : null;
  };
  const { share, giveBack, kept } = createScreenShare(main, (bounds) => screen.getDisplayMatching(bounds).workArea);

  const create = (projectId: string): BrowserWindow => {
    const place = share();
    const w = new BrowserWindow({
      ...(place ?? { width: 960, height: 700 }),
      minWidth: BESIDE_MIN.width,
      minHeight: BESIDE_MIN.height,
      title: 'À côté',
      show: false,
      backgroundColor: deps.background(),
      webPreferences: {
        preload: join(__dirname, '../preload/preload-beside.js'),
        additionalArguments: [`--pos-beside=${projectId}`],
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        spellcheck: false,
        devTools: deps.devTools,
        navigateOnDragDrop: false,
        safeDialogs: true,
      },
    });
    w.setMenuBarVisibility(false);
    offerTextMenu(w);
    const wc = w.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('will-redirect', (e) => e.preventDefault());
    wc.on('will-frame-navigate', (e) => e.preventDefault());
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    wc.on('input-event', (_e, input) => deps.noteInput(input.type));
    wc.on('render-process-gone', () => win === w && close());
    w.once('ready-to-show', () => w.show());
    w.on('closed', () => {
      if (win !== w) return;
      win = null;
      giveBack();
    });
    void w.loadURL(deps.url);
    return w;
  };

  const close = () => {
    const w = win;
    win = null;
    if (!w) return;
    if (!w.isDestroyed()) w.destroy();
    giveBack();
  };

  const from = (event: IpcMainEvent | IpcMainInvokeEvent, w: BrowserWindow | null): boolean =>
    !!event.senderFrame && event.senderFrame.parent === null && deps.isTrustedSender(event.senderFrame.url) && isMainWindowSender(event.sender.id, w && !w.isDestroyed() ? w.webContents.id : null);

  ipcMain.handle(OPEN, (event, projectId: unknown): boolean => {
    if (!from(event, main()) || !deps.workspaceOpen() || typeof projectId !== 'string' || !UUID_PATTERN.test(projectId)) return false;
    if (!win) {
      win = create(projectId);
      return true;
    }
    win.webContents.send(SHOW, projectId);
    if (win.isMinimized()) win.restore();
    win.show();
    return true;
  });
  ipcMain.handle(INVOKE, (event, payload: { method?: unknown; params?: unknown; batch?: unknown } | null) => {
    if (!from(event, win)) return refused('FORBIDDEN', 'Origine non autorisée.');
    if (typeof payload?.method !== 'string' || payload.batch !== undefined || measureIpcBytes(payload) > PARAMS_MAX_BYTES) return refused('VALIDATION', 'Appel invalide.');
    if (BESIDE_METHODS.has(payload.method)) return deps.invoke(payload.method, payload.params);
    deps.refused?.(payload.method);
    return refused('FORBIDDEN', BESIDE_REFUSAL);
  });
  ipcMain.on(TO_MAIN, (event, raw: unknown) => {
    const request = from(event, win) ? parseBesideRequest(raw) : null;
    if (request) deps.toMain(request);
  });

  return {
    close,
    tell: (event, payload) => {
      if (win && !win.isDestroyed()) win.webContents.send(IPC_EVENT_CHANNEL, { event, payload });
    },
    mainBefore: kept,
    owns: (id) => id !== undefined && !!win && !win.isDestroyed() && win.webContents.id === id,
  };
}

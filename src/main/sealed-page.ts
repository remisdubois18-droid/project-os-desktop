/**
 * Page de lecture d'un fichier reçu, **en bac à sable** (SAP-06, audit du 21/12/2026) : hôte commun du processus principal pour
 * le texte des PDF (`pdf-text-host.ts`), les sections OneNote et l'export XLSB (`received-file-hosts.ts`). Un processus
 * utilitaire d'Electron n'a pas de bac à sable du système : il lit et écrit tout fichier du compte. La lecture se fait donc dans
 * une **fenêtre cachée en bac à sable**, sur le modèle de l'imprimeur (`print-host.ts`) et de l'hôte des extensions :
 * - fenêtre cachée, `sandbox`, `contextIsolation`, sans Node ; WebGL, greffons, outils de développement et correcteur coupés ;
 *   navigations, redirections, nouvelles fenêtres, `webview` et téléchargements refusés ;
 * - session dédiée **en mémoire**, sans réseau : la page et ses scripts sont servis depuis la mémoire (`protocol.handle`) à une
 *   adresse unique par lecture ; `onBeforeRequest` annule et compte tout le reste ; mandataire mort ; permissions refusées ;
 *   politique de contenu : aucun script hors de cette adresse, aucune connexion ;
 * - l'entrée est passée par message au préchargement (`preload-sealed-page.ts`) : des **octets**, jamais un chemin ; le résultat
 *   revient par ce seul pont et n'est **pas sûr** : l'appelant le revérifie ;
 * - une lecture à la fois, délai, mémoire du processus de rendu relevée et plafonnée (`watchProcessMemory`) ; fenêtre détruite,
 *   stockage et cache de la session vidés dans tous les cas ; une lecture arrêtée tue son processus, même occupé.
 * Sous Linux en `root` (essais Cloud), Electron exige `--no-sandbox` : la configuration de la fenêtre est la même, sans le bac à
 * sable du système (limite des essais, comme l'hôte des extensions).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BrowserWindow, session, type Session } from 'electron';
import { SEALED_DONE_CHANNEL, SEALED_INPUT_CHANNEL, type SealedFailure, type SealedOutcome } from '../core/documents/sealed-readers';
import { watchProcessMemory } from '../backend/util/node-process';
import { processMemoryBytes } from './node-process-host';

export interface SealedPageConfig {
  /** Nom écrit dans la console quand une lecture échoue. */
  label: string;
  /** Protocole de la page ; `standard` (`SEALED_MODULES_SCHEME_PRIVILEGES`) si elle charge des modules. */
  scheme: string;
  /** Session dédiée, en mémoire (aucun préfixe `persist:`) ; une par sorte de lecture. */
  partition: string;
  /** Script de la page, sous `dist/`. */
  script: readonly string[];
  /** Script chargé comme module : il importe les fichiers `modules` de la lecture. */
  module?: boolean;
  /** Autorise la compilation d'un module WebAssembly (jamais `eval`). */
  wasm?: boolean;
  timeoutMs: number;
  /** Plafond de mémoire du processus de rendu (Chromium compris). */
  maxMemoryBytes: number;
}

export interface SealedPageLimits {
  timeoutMs?: number | undefined;
  maxMemoryBytes?: number | undefined;
}

/** Protocole des pages qui chargent des modules : une origine propre est exigée par Chromium. Aucun autre droit. */
export const SEALED_MODULES_SCHEME = 'pos-sealed-modules';
export const SEALED_MODULES_SCHEME_PRIVILEGES = { scheme: SEALED_MODULES_SCHEME, privileges: { standard: true, secure: true } } as const;

const JAVASCRIPT = 'text/javascript; charset=utf-8';

class SealedPageStopped extends Error {
  constructor(
    readonly reason: SealedFailure,
    message: string,
  ) {
    super(message);
  }
}

/** Pages créées, pour la fermeture de l'application. */
const pages = new Set<SealedPage>();

/**
 * Arrête les lectures en cours et en attente (fenêtre principale fermée, fin de l'application) : une page cachée est une fenêtre
 * pour Electron, et retiendrait la fermeture jusqu'à son délai. Une lecture demandée ensuite marche de nouveau.
 */
export function stopSealedPages(): void {
  for (const page of pages) page.stop();
}

/** Une sorte de lecture : à créer une seule fois par processus (le protocole d'une session ne s'enregistre qu'une fois). */
export class SealedPage {
  private sessionReady: Promise<Session> | null = null;
  /** Adresses servies pendant la lecture en cours : page et scripts. */
  private readonly served = new Map<string, { body: string | Uint8Array; type: string }>();
  private queue: Promise<unknown> = Promise.resolve();
  private blocked = 0;
  private script: Buffer | null = null;

  /** Change à chaque arrêt : une lecture demandée avant ne commence pas. */
  private generation = 0;
  private abort: (() => void) | null = null;

  constructor(private readonly config: SealedPageConfig) {
    pages.add(this);
  }

  stop(): void {
    this.generation++;
    this.abort?.();
  }

  /** Requêtes annulées par la session dédiée (essais : preuve que rien n'est sorti). */
  blockedTotal(): number {
    return this.blocked;
  }

  /** Une lecture, après celles déjà demandées ; ne rejette jamais. `modules` : fichiers servis à côté du script de la page. */
  run(input: unknown, modules: Readonly<Record<string, Uint8Array>> = {}, limits: SealedPageLimits = {}): Promise<SealedOutcome> {
    const generation = this.generation;
    const run = this.queue.then(() => this.runOne(input, modules, limits, generation)).catch((e: unknown): SealedOutcome => {
      console.warn(`[${this.config.label}] lecture arrêtée : ${e instanceof Error ? e.message : String(e)}`);
      return { ok: false, reason: e instanceof SealedPageStopped ? e.reason : 'stopped' };
    });
    this.queue = run;
    return run;
  }

  private isolatedSession(): Promise<Session> {
    if (!this.sessionReady) {
      const ses = session.fromPartition(this.config.partition, { cache: false });
      ses.setSpellCheckerEnabled(false);
      const csp = `default-src 'none'; script-src ${this.config.scheme}:${this.config.wasm ? " 'wasm-unsafe-eval'" : ''}; base-uri 'none'; form-action 'none'`;
      ses.protocol.handle(this.config.scheme, (request) => {
        const item = this.served.get(request.url);
        if (item === undefined) return new Response('', { status: 404 });
        return new Response(typeof item.body === 'string' ? item.body : new Uint8Array(item.body), { headers: { 'content-type': item.type, 'cache-control': 'no-store', 'content-security-policy': csp } });
      });
      ses.webRequest.onBeforeRequest((details, callback) => {
        if ((details.resourceType === 'mainFrame' || details.resourceType === 'script') && this.served.has(details.url)) {
          callback({ cancel: false });
          return;
        }
        this.blocked++;
        callback({ cancel: true });
      });
      ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
      ses.setDevicePermissionHandler(() => false);
      ses.on('will-download', (event) => event.preventDefault());
      this.sessionReady = ses.setProxy({ mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' }).then(() => ses);
      this.sessionReady.catch(() => {
        this.sessionReady = null;
      });
    }
    return this.sessionReady;
  }

  private pageScript(): Buffer {
    this.script ??= readFileSync(join(__dirname, '..', ...this.config.script));
    return this.script;
  }

  private async runOne(input: unknown, modules: Readonly<Record<string, Uint8Array>>, limits: SealedPageLimits, generation: number): Promise<SealedOutcome> {
    const ses = await this.isolatedSession();
    if (generation !== this.generation) throw new SealedPageStopped('stopped', 'application en cours de fermeture');
    const base = `${this.config.scheme}://lecteur/${randomUUID()}/`;
    const page = `${base}index.html`;
    let win: BrowserWindow | undefined;
    let timer: NodeJS.Timeout | undefined;
    let stopWatch = (): void => undefined;
    try {
      this.served.set(page, { body: `<!doctype html><meta charset="utf-8"><title>Lecture</title><script${this.config.module ? ' type="module"' : ''} src="reader.js"></script>`, type: 'text/html; charset=utf-8' });
      this.served.set(`${base}reader.js`, { body: this.pageScript(), type: JAVASCRIPT });
      for (const [name, bytes] of Object.entries(modules)) this.served.set(`${base}${name}`, { body: bytes, type: JAVASCRIPT });
      win = new BrowserWindow({
        show: false,
        width: 800,
        height: 600,
        webPreferences: {
          session: ses,
          preload: join(__dirname, '..', 'preload', 'preload-sealed-page.js'),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          nodeIntegrationInWorker: false,
          nodeIntegrationInSubFrames: false,
          javascript: true,
          webSecurity: true,
          spellcheck: false,
          devTools: false,
          webgl: false,
          plugins: false,
          enableWebSQL: false,
          navigateOnDragDrop: false,
          backgroundThrottling: false,
          safeDialogs: true,
        },
      });
      const wc = win.webContents;
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
      wc.on('will-navigate', (e) => e.preventDefault());
      wc.on('will-redirect', (e) => e.preventDefault());
      wc.on('will-frame-navigate', (e) => e.preventDefault());
      wc.on('will-attach-webview', (e) => e.preventDefault());
      wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
      const result = new Promise<unknown>((resolve) => {
        wc.ipc.once(SEALED_DONE_CHANNEL, (_event, value: unknown) => resolve(value));
      });
      const stopped = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new SealedPageStopped('timeout', 'délai dépassé')), limits.timeoutMs ?? this.config.timeoutMs);
        this.abort = () => reject(new SealedPageStopped('stopped', 'application en cours de fermeture'));
        win!.once('closed', () => reject(new SealedPageStopped('stopped', 'fenêtre fermée')));
        wc.once('render-process-gone', (_e, details) => reject(new SealedPageStopped('stopped', `processus de rendu arrêté (${details.reason})`)));
        wc.once('did-fail-load', (_e, code, description) => reject(new SealedPageStopped('stopped', `page non chargée (${code} ${description})`)));
      });
      stopped.catch(() => undefined);
      await Promise.race([win.loadURL(page), stopped]);
      const pid = wc.getOSProcessId();
      const limit = limits.maxMemoryBytes ?? this.config.maxMemoryBytes;
      const memory = new Promise<never>((_, reject) => {
        stopWatch = watchProcessMemory({ maxBytes: limit, read: () => processMemoryBytes(pid), onExceeded: (b) => reject(new SealedPageStopped('memory', `mémoire ${Math.round(b / 1048576)} Mio au-delà du plafond`)) });
      });
      memory.catch(() => undefined);
      wc.send(SEALED_INPUT_CHANNEL, input);
      return { ok: true, value: await Promise.race([result, stopped, memory]) };
    } finally {
      this.abort = null;
      stopWatch();
      if (timer) clearTimeout(timer);
      for (const url of [...this.served.keys()]) if (url.startsWith(base)) this.served.delete(url);
      if (win && !win.isDestroyed()) win.destroy();
      await Promise.allSettled([ses.clearStorageData(), ses.clearCache()]);
    }
  }
}

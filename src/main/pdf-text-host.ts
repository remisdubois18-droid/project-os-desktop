/**
 * Hôte de lecture du texte des PDF reçus (SAP-06, audit du 21/12/2026) — « nouvel hôte de lecture » du processus principal.
 *
 * Jusqu'ici, le texte d'un PDF importé était lu par pdf.js dans un processus utilitaire d'Electron : processus séparé, mais
 * sans bac à sable du système, qui pouvait lire et écrire tout fichier du compte. La lecture se fait désormais dans une
 * **fenêtre cachée en bac à sable**, sur le modèle de l'imprimeur (`print-host.ts`) et de l'hôte des extensions :
 * - fenêtre cachée, `sandbox`, `contextIsolation`, sans Node ; WebGL, greffons, outils de développement et correcteur coupés ;
 *   navigations, redirections, nouvelles fenêtres, `webview` et téléchargements refusés ;
 * - session dédiée **en mémoire**, sans réseau : la page et son script sont servis depuis la mémoire (`protocol.handle`) à une
 *   adresse unique par lecture ; `onBeforeRequest` annule et compte tout le reste ; mandataire mort ; permissions refusées ;
 *   politique de contenu : aucun script hors de cette adresse, aucune connexion ;
 * - les **octets** du PDF sont passés par message au préchargement (`preload-pdf-text.ts`), jamais un chemin ; le résultat revient
 *   par ce seul pont et il est **revérifié** ici (`checkPdfTextResult` : forme et bornes) ;
 * - une lecture à la fois, délai de 60 s, mémoire du processus de rendu relevée et plafonnée (`watchProcessMemory`) ; fenêtre
 *   détruite, stockage et cache de la session vidés dans tous les cas. Un échec rend « illisible » : le document est gardé sans
 *   texte cherchable, comme avant.
 * Sous Linux en `root` (essais Cloud), Electron exige `--no-sandbox` : la configuration de la fenêtre est la même, sans le bac à
 * sable du système (limite des essais, comme l'hôte des extensions).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BrowserWindow, session, type Session } from 'electron';
import { checkPdfTextResult, type PdfTextResult } from '../core/documents/pdf-text-extract';
import { watchProcessMemory } from '../backend/util/node-process';
import { processMemoryBytes } from './node-process-host';

/** Session dédiée, en mémoire (aucun préfixe `persist:`). */
const PARTITION = 'pos-lecture-pdf-isolee';
const SCHEME = 'pos-pdf-text';
const PAGE_CSP = `default-src 'none'; script-src ${SCHEME}:; base-uri 'none'; form-action 'none'`;
const BYTES = 'pos-pdf-text:bytes';
const DONE = 'pos-pdf-text:done';

/** Délai maximal d'une lecture (même délai que le lecteur sous Node). */
export const PDF_TEXT_READ_TIMEOUT_MS = 60_000;
/** Taille maximale d'un PDF lu (même capacité que le lecteur sous Node, `PDF_TEXT_MAX_BYTES`). */
export const PDF_TEXT_READ_MAX_BYTES = 50 * 1024 * 1024;
/** Plafond de mémoire du processus de rendu de la page (Chromium et pdf.js compris). */
export const PDF_TEXT_PAGE_MAX_MEMORY_BYTES = 1024 * 1024 * 1024;

const UNREADABLE: PdfTextResult = { ok: false, error: 'unreadable' };

export interface PdfTextReaderOptions {
  /** Délai maximal (essais seulement). */
  timeoutMs?: number;
  /** Plafond de mémoire (essais seulement). */
  maxMemoryBytes?: number;
}

/** État commun du processus : une seule session (son protocole ne s'enregistre qu'une fois), une lecture à la fois. */
const shared = {
  sessionReady: null as Promise<Session> | null,
  /** Adresses servies pendant la lecture en cours : page et script. */
  served: new Map<string, { body: string | Buffer; type: string }>(),
  queue: Promise.resolve() as Promise<unknown>,
  blocked: 0,
  script: null as Buffer | null,
};

function readerScript(): Buffer {
  shared.script ??= readFileSync(join(__dirname, '..', 'pdf-text-reader', 'reader.js'));
  return shared.script;
}

export class ElectronPdfTextReader {
  constructor(private readonly opts: PdfTextReaderOptions = {}) {}

  /** Requêtes annulées par la session dédiée (essais : preuve que rien n'est sorti). */
  blockedTotal(): number {
    return shared.blocked;
  }

  /** Lit le texte du PDF `bytes` ; ne rejette jamais (un échec rend « illisible »). */
  read(bytes: Uint8Array): Promise<PdfTextResult> {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > PDF_TEXT_READ_MAX_BYTES) return Promise.resolve(UNREADABLE);
    const run = shared.queue.then(() => this.readOne(bytes));
    shared.queue = run.catch(() => undefined);
    return run.catch(() => UNREADABLE);
  }

  private isolatedSession(): Promise<Session> {
    if (!shared.sessionReady) {
      const ses = session.fromPartition(PARTITION, { cache: false });
      ses.setSpellCheckerEnabled(false);
      ses.protocol.handle(SCHEME, (request) => {
        const item = shared.served.get(request.url);
        if (item === undefined) return new Response('', { status: 404 });
        return new Response(item.body, { headers: { 'content-type': item.type, 'cache-control': 'no-store', 'content-security-policy': PAGE_CSP } });
      });
      ses.webRequest.onBeforeRequest((details, callback) => {
        if ((details.resourceType === 'mainFrame' || details.resourceType === 'script') && shared.served.has(details.url)) {
          callback({ cancel: false });
          return;
        }
        shared.blocked++;
        callback({ cancel: true });
      });
      ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
      ses.setDevicePermissionHandler(() => false);
      ses.on('will-download', (event) => event.preventDefault());
      shared.sessionReady = ses.setProxy({ mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' }).then(() => ses);
      shared.sessionReady.catch(() => {
        shared.sessionReady = null;
      });
    }
    return shared.sessionReady;
  }

  private async readOne(bytes: Uint8Array): Promise<PdfTextResult> {
    const ses = await this.isolatedSession();
    const base = `${SCHEME}://lecteur/${randomUUID()}/`;
    const page = `${base}index.html`;
    let win: BrowserWindow | undefined;
    let timer: NodeJS.Timeout | undefined;
    let stopWatch = (): void => undefined;
    try {
      shared.served.set(page, { body: '<!doctype html><meta charset="utf-8"><title>Lecture</title><script src="reader.js"></script>', type: 'text/html; charset=utf-8' });
      shared.served.set(`${base}reader.js`, { body: readerScript(), type: 'text/javascript; charset=utf-8' });
      win = new BrowserWindow({
        show: false,
        width: 800,
        height: 600,
        webPreferences: {
          session: ses,
          preload: join(__dirname, '..', 'preload', 'preload-pdf-text.js'),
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
        wc.ipc.once(DONE, (_event, value: unknown) => resolve(value));
      });
      const stopped = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('délai dépassé')), this.opts.timeoutMs ?? PDF_TEXT_READ_TIMEOUT_MS);
        wc.once('render-process-gone', (_e, details) => reject(new Error(`processus de rendu arrêté (${details.reason})`)));
        wc.once('did-fail-load', (_e, code, description) => reject(new Error(`page non chargée (${code} ${description})`)));
      });
      stopped.catch(() => undefined);
      await Promise.race([win.loadURL(page), stopped]);
      const pid = wc.getOSProcessId();
      const limit = this.opts.maxMemoryBytes ?? PDF_TEXT_PAGE_MAX_MEMORY_BYTES;
      const memory = new Promise<never>((_, reject) => {
        stopWatch = watchProcessMemory({ maxBytes: limit, read: () => processMemoryBytes(pid), onExceeded: (b) => reject(new Error(`mémoire ${Math.round(b / 1048576)} Mio au-delà du plafond`)) });
      });
      memory.catch(() => undefined);
      wc.send(BYTES, bytes);
      const value = await Promise.race([result, stopped, memory]);
      return checkPdfTextResult(value) ?? UNREADABLE;
    } catch (e) {
      console.warn(`[lecture des PDF] texte non lu : ${e instanceof Error ? e.message : String(e)}`);
      return UNREADABLE;
    } finally {
      stopWatch();
      if (timer) clearTimeout(timer);
      for (const url of [...shared.served.keys()]) if (url.startsWith(base)) shared.served.delete(url);
      if (win && !win.isDestroyed()) win.destroy();
      await Promise.allSettled([ses.clearStorageData(), ses.clearCache()]);
    }
  }
}

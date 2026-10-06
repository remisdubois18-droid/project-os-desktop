/**
 * Imprimeur en PDF du processus principal (demande L-17 du chantier L ; réponse `REP-20261006-1630-L-17.md` ; décision
 * Q-23 : `webContents.printToPDF` d'Electron). Le module `documents` donne un HTML autonome qu'il a produit
 * (`ModuleContext.print`, contrôle des entrées dans `src/backend/app/print-gate.ts`) ; il est imprimé dans une fenêtre
 * cachée, sur une session dédiée en mémoire, sans réseau, sans script, sans fichier de la personne.
 *
 * Modèle durci de l'hôte des extensions (`extension-host/host.ts`, relecture MC86-L-6) :
 * - HTML servi **depuis la mémoire** par `protocol.handle` sur la session dédiée, à une adresse unique par impression
 *   (aucune adresse `data:`, refusée par Chromium au-delà d'environ 2 Mio, MC86-L-1 ; aucun fichier temporaire) ;
 * - `onBeforeRequest` : seule l'adresse exacte d'un document en cours passe ; tout le reste est annulé et compté ;
 * - permissions et vérifications refusées, téléchargements empêchés, correcteur orthographique coupé, mandataire mort ;
 * - fenêtre cachée, `sandbox`, `contextIsolation`, **JavaScript coupé**, WebGL, greffons et outils de développement
 *   coupés ; navigations, redirections, nouvelles fenêtres et `webview` refusées (la politique de contenu du document
 *   ne suffit pas : une navigation par `meta refresh` n'est pas couverte par elle, MC86-L-8) ;
 * - une impression à la fois, délai de 120 s (`PRINT_TIMEOUT_MS`), fenêtre détruite dans tous les cas.
 */
import { randomUUID } from 'node:crypto';
import { BrowserWindow, session, type Session } from 'electron';
import { PRINT_TIMEOUT_MS, checkPrintRequest, type HtmlPrinter, type PrintOptions } from '../backend/app/print-gate';
import { PosError } from '../core/contracts/errors';

/** Session dédiée, en mémoire (aucun préfixe `persist:`). */
const PARTITION = 'pos-impression-isolee';
const SCHEME = 'pos-print';
/** Politique de contenu ajoutée par le processus principal, même si le document n'en déclare aucune. */
const DOC_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

export interface ElectronHtmlPrinterOptions {
  /** Délai maximal d'une impression (essais seulement ; défaut : `PRINT_TIMEOUT_MS`, 120 s). */
  timeoutMs?: number;
}

/**
 * État commun à tous les imprimeurs du processus : une seule session dédiée (son protocole ne s'enregistre qu'une
 * fois), les documents en cours par adresse exacte, une seule impression à la fois.
 */
const shared = {
  sessionReady: null as Promise<Session> | null,
  docs: new Map<string, string>(),
  queue: Promise.resolve() as Promise<unknown>,
  blocked: 0,
};

export class ElectronHtmlPrinter implements HtmlPrinter {
  constructor(private readonly opts: ElectronHtmlPrinterOptions = {}) {}

  /** Nombre total de requêtes annulées par la session dédiée (essais : preuve que rien n'est sorti). */
  blockedTotal(): number {
    return shared.blocked;
  }

  /** Session dédiée (essais : vérifier qu'elle coupe le réseau indépendamment de la politique de contenu). */
  async isolatedSessionForTests(): Promise<Session> {
    return this.isolatedSession();
  }

  htmlToPdf(html: string, options: PrintOptions): Promise<Uint8Array> {
    // Contrôle répété ici (défense en profondeur) : le processus principal ne fait confiance à aucune entrée. Un refus
    // est rendu comme une promesse rejetée, jamais levé en dehors d'elle.
    let req: ReturnType<typeof checkPrintRequest>;
    try {
      req = checkPrintRequest(html, options);
    } catch (e) {
      return Promise.reject(e);
    }
    const run = shared.queue.then(() => this.printOne(req.html, req.options));
    shared.queue = run.catch(() => undefined);
    return run;
  }

  /** Session dédiée, configurée une fois : rien ne sort, rien n'est conservé. */
  private isolatedSession(): Promise<Session> {
    if (!shared.sessionReady) {
      const ses = session.fromPartition(PARTITION, { cache: false });
      ses.protocol.handle(SCHEME, (request) => {
        const html = shared.docs.get(request.url);
        if (html === undefined) return new Response('', { status: 404 });
        return new Response(html, {
          headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': DOC_CSP, 'cache-control': 'no-store' },
        });
      });
      ses.webRequest.onBeforeRequest((details, callback) => {
        if (details.resourceType === 'mainFrame' && shared.docs.has(details.url)) {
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
      ses.setSpellCheckerEnabled(false);
      shared.sessionReady = ses
        .setProxy({ mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' })
        .then(() => ses);
    }
    return shared.sessionReady;
  }

  private async printOne(html: string, options: PrintOptions): Promise<Uint8Array> {
    const ses = await this.isolatedSession();
    const url = `${SCHEME}://document/${randomUUID()}`;
    shared.docs.set(url, html);
    const win = new BrowserWindow({
      show: false,
      width: 1123,
      height: 794,
      webPreferences: {
        session: ses,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
        javascript: false,
        webSecurity: true,
        spellcheck: false,
        devTools: false,
        webgl: false,
        plugins: false,
        enableWebSQL: false,
        navigateOnDragDrop: false,
      },
    });
    const wc = win.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('will-redirect', (e) => e.preventDefault());
    wc.on('will-frame-navigate', (e) => e.preventDefault());
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    let timer: NodeJS.Timeout | undefined;
    try {
      const work = (async () => {
        await win.loadURL(url);
        return wc.printToPDF({
          landscape: options.orientation === 'landscape',
          pageSize: options.pageSize,
          printBackground: true,
          preferCSSPageSize: true,
        });
      })();
      work.catch(() => undefined);
      const timeoutMs = this.opts.timeoutMs ?? PRINT_TIMEOUT_MS;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new PosError('INTERNAL', `Impression en PDF interrompue : délai de ${Math.round(timeoutMs / 1000)} s dépassé ; aucun document n’est produit.`)),
          timeoutMs,
        );
      });
      const gone = new Promise<never>((_, reject) => {
        wc.once('render-process-gone', (_e, details) =>
          reject(new PosError('INTERNAL', `Impression en PDF interrompue : le processus de rendu s’est arrêté (${details.reason}).`)),
        );
      });
      const pdf = await Promise.race([work, timeout, gone]);
      return new Uint8Array(pdf);
    } catch (e) {
      if (e instanceof PosError) throw e;
      const detail = e instanceof Error ? e.message : String(e);
      throw new PosError(
        'INTERNAL',
        /printing failed|generate pdf/i.test(detail)
          ? `Impression en PDF impossible : le moteur d’impression a refusé le document (trop long ou illisible) ; aucun document n’est produit. Détail technique : ${detail}`
          : `Impression en PDF impossible ; aucun document n’est produit. Détail technique : ${detail}`,
      );
    } finally {
      if (timer) clearTimeout(timer);
      shared.docs.delete(url);
      if (!win.isDestroyed()) win.destroy();
    }
  }
}

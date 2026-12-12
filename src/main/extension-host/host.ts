/**
 * Hôte isolé des extensions à code (R-17 ; ADR-N1, ADR-N2 de la fiche du chantier N), dans le processus principal.
 *
 * Pour chaque exécution : fenêtre cachée dans une session en mémoire dédiée (tout le réseau annulé, mandataire
 * injoignable, WebRTC limité aux flux mandatés, permissions, téléchargements, navigations, fenêtres et `webview`
 * refusés), processus de rendu en bac à sable ; attente de la page d'amorçage ; **sonde de l'isolation par le système
 * sur ce processus** (`probe.ts`) ; création du Worker et contrôle du retrait de ses API ; seulement alors, envoi du
 * code. Chaque appel est relayé au courtier du backend, qui vérifie jeton, permission et portée. Limites : durée,
 * mémoire du processus, débit, appels en attente, taille des messages. Toute fin détruit le processus.
 *
 * Jamais de repli : si la plateforme n'est pas activée, si le bac à sable est désactivé, si la sonde échoue ou si le
 * processus n'est pas dédié, le code n'est pas transmis et l'issue est `isolation_unavailable`.
 */
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow, session, webContents as allWebContents, type Session } from 'electron';
import type { IsolationCheck, IsolationReport, IsolationStatus } from '../../core/contracts/api/extensions';
import { MAX_CONCURRENT_RUNS } from '../../core/extensions';
import type { ExtensionHost, HostCall, HostReply, HostRunOutcome, HostRunRequest, RunClock } from '../../backend/modules/extensions/host-port';
import { PausableDeadline } from './deadline';
import { SlidingWindowRate } from './rate';
import { MECHANISM, WEAKENING_SWITCHES, linuxChecks, platformStatus, report, windowsChecks } from './probe';
import { CHANNEL_FROM_SANDBOX, CHANNEL_TO_SANDBOX, PRELOAD_SOURCE, bootstrapUrl } from './sandbox-page';

const PARTITION = 'pos-extension-host';
/** Délai maximal de préparation (page, sonde, Worker) avant l'envoi du code. */
const PREPARE_TIMEOUT_MS = 15_000;
const MEMORY_POLL_MS = 200;

interface Running {
  runId: string;
  win: BrowserWindow;
  pid: number | null;
  finish: (o: HostRunOutcome) => void;
}

/**
 * Dossier privé du preload du canal (`userData/extension-channel/run-*`, 0700) — SEC-A-9 : hors du dossier
 * temporaire partagé. Les reliquats d'exécutions précédentes (arrêt brutal) sont balayés à la création.
 */
function preparePreloadDir(): string {
  const parent = join(app.getPath('userData'), 'extension-channel');
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  chmodSync(parent, 0o700);
  for (const name of readdirSync(parent)) {
    if (name.startsWith('run-')) rmSync(join(parent, name), { recursive: true, force: true });
  }
  const dir = mkdtempSync(join(parent, 'run-'));
  chmodSync(dir, 0o700);
  return dir;
}

export interface ExtensionHostOptions {
  /** Sonde injectable (tests) ; par défaut, celle de la plateforme. */
  probe?: (pid: number) => IsolationCheck[];
}

export class ElectronExtensionHost implements ExtensionHost {
  private readonly runs = new Map<string, Running>();
  private ses: Session | null = null;
  private sessionReady: Promise<void> | null = null;
  // SEC-A-9 : le canal est écrit sous le profil de l'application (dossier privé, pas le temporaire partagé),
  // à nom unique, 0700 ; son intégrité est de toute façon revérifiée avant chaque exécution (`preloadIntact`).
  private readonly preloadDir = preparePreloadDir();
  private readonly preloadPath = join(this.preloadDir, 'channel-preload.js');
  private readonly preloadHash = createHash('sha256').update(PRELOAD_SOURCE).digest('hex');
  /** Requêtes réseau annulées par la session, par processus (compte rendu). */
  private readonly blocked = new Map<number, number>();
  /** Requêtes annulées par la session isolée depuis le démarrage (toutes origines, essais de sécurité). */
  private blockedCount = 0;
  private disposed = false;

  constructor(private readonly opts: ExtensionHostOptions = {}) {
    chmodSync(this.preloadDir, 0o700);
    writeFileSync(this.preloadPath, PRELOAD_SOURCE, { mode: 0o600 });
  }

  status(): IsolationStatus {
    if (this.disposed) {
      return { available: false, platform: process.platform, mechanism: null, reason: 'l’hôte isolé est arrêté (fermeture de l’application) : le code de l’extension n’est pas exécuté.' };
    }
    return platformStatus({
      platform: process.platform,
      noSandboxSwitch: app.commandLine.hasSwitch('no-sandbox'),
      weakeningSwitches: WEAKENING_SWITCHES.filter((x) => app.commandLine.hasSwitch(x)),
      uid: typeof process.getuid === 'function' ? process.getuid() : undefined,
    });
  }

  /** Session dédiée, configurée une fois : rien ne sort, rien n'est conservé. */
  private isolatedSession(): Promise<Session> {
    if (!this.sessionReady) {
      const ses = session.fromPartition(PARTITION, { cache: false });
      // Aucun correcteur dans cette session : Chromium y téléchargerait ses dictionnaires chez Google (SEC-03).
      ses.setSpellCheckerEnabled(false);
      this.ses = ses;
      // Seules passent la page d'amorçage (texte constant, URL `data:` exacte) et les URL `blob:` locales créées par elle
      // (le Worker) : aucune ne touche le réseau ni un fichier. Tout le reste est annulé et compté.
      const page = bootstrapUrl();
      ses.webRequest.onBeforeRequest((details, callback) => {
        if ((details.url === page && details.resourceType === 'mainFrame') || details.url.startsWith('blob:')) {
          callback({ cancel: false });
          return;
        }
        const pid = details.webContents?.getOSProcessId();
        if (pid !== undefined) this.blocked.set(pid, (this.blocked.get(pid) ?? 0) + 1);
        this.blockedCount++;
        callback({ cancel: true });
      });
      ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
      ses.setDevicePermissionHandler(() => false);
      ses.on('will-download', (event) => event.preventDefault());
      ses.setSpellCheckerEnabled(false);
      this.sessionReady = ses.setProxy({ mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
    }
    return this.sessionReady.then(() => this.ses!);
  }

  private preloadIntact(): boolean {
    try {
      return createHash('sha256').update(readFileSync(this.preloadPath)).digest('hex') === this.preloadHash;
    } catch {
      return false;
    }
  }

  private probe(pid: number, win: BrowserWindow): IsolationCheck[] {
    const others = new Set(
      allWebContents
        .getAllWebContents()
        .filter((w) => w.id !== win.webContents.id && !w.isDestroyed())
        .map((w) => w.getOSProcessId()),
    );
    const dedicated: IsolationCheck = {
      name: 'Processus dédié à cette exécution',
      ok: !others.has(pid) && pid !== process.pid,
      detail: others.has(pid) ? 'processus partagé avec une autre page : refusé' : `processus ${pid}`,
    };
    if (this.opts.probe) return [dedicated, ...this.opts.probe(pid)];
    if (process.platform === 'linux') return [dedicated, ...linuxChecks(pid)];
    if (process.platform === 'win32') return [dedicated, ...windowsChecks(app.getAppMetrics().find((m) => m.pid === pid))];
    return [dedicated, { name: 'Plateforme vérifiable', ok: false, detail: `aucune sonde pour ${process.platform}` }];
  }

  async run(request: HostRunRequest, broker: (call: HostCall, clock: RunClock) => Promise<HostReply>): Promise<HostRunOutcome> {
    const status = this.status();
    if (!status.available) return { outcome: 'isolation_unavailable', message: `Exécution impossible : ${status.reason}`, isolation: null };
    if (!this.preloadIntact()) {
      return { outcome: 'isolation_unavailable', message: 'Exécution impossible : le canal de l’environnement isolé a été modifié sur le disque ; rien n’est exécuté.', isolation: null };
    }
    const ses = await this.isolatedSession();
    // Plafond global (contrôlé sans attente jusqu'à l'inscription de l'exécution) : quelques exécutions simultanées au plus, toutes extensions confondues.
    if (this.runs.size >= MAX_CONCURRENT_RUNS) {
      return { outcome: 'limit', message: `Trop d’exécutions simultanées (${MAX_CONCURRENT_RUNS} au plus) : réessayez quand l’une d’elles sera terminée.`, isolation: null };
    }
    const limits = request.limits;
    return new Promise<HostRunOutcome>((resolve) => {
      const win = new BrowserWindow({
        show: false,
        width: 320,
        height: 240,
        webPreferences: {
          session: ses,
          preload: this.preloadPath,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          nodeIntegrationInWorker: false,
          nodeIntegrationInSubFrames: false,
          webSecurity: true,
          spellcheck: false,
          devTools: false,
          images: false,
          webgl: false,
          plugins: false,
          enableWebSQL: false,
          navigateOnDragDrop: false,
          backgroundThrottling: false,
          safeDialogs: true,
        },
      });
      const wc = win.webContents;
      const running: Running = { runId: request.runId, win, pid: null, finish: () => undefined };
      this.runs.set(request.runId, running);
      let isolation: IsolationReport | null = null;
      let done = false;
      let started = false;
      let pendingCalls = 0;
      // Débit par fenêtre glissante (X4-4).
      const rate = new SlidingWindowRate(limits.maxMessagesPerSecond, 1000);
      const timers: NodeJS.Timeout[] = [];
      // Durée maximale : suspendue pendant l'attente d'une personne, le calcul du processus restant compté (M2-N-4).
      const deadline = new PausableDeadline(
        limits.timeoutMs,
        // Message exact (M2R1-N-5, M2R2-N-2) : sans attente décomptée, temps écoulé ; après une attente décomptée, le
        // temps compté mêle temps écoulé hors pause et calcul pendant les pauses ; mesure perdue : arrêt par prudence.
        (kind) =>
          finish({
            outcome: 'limit',
            message:
              kind === 'elapsed'
                ? `Durée maximale dépassée (${limits.timeoutMs / 1000} s) : processus arrêté.`
                : kind === 'paused'
                  ? `Durée maximale dépassée (${limits.timeoutMs / 1000} s, attente du choix non comptée) : processus arrêté.`
                  : `Durée maximale : mesure du calcul perdue pendant l’attente du choix, processus arrêté par prudence.`,
            isolation,
          }),
        () => {
          const v = running.pid === null ? undefined : app.getAppMetrics().find((m) => m.pid === running.pid)?.cpu.cumulativeCPUUsage;
          return typeof v === 'number' ? v : null;
        },
      );
      const clock: RunClock = { pause: () => deadline.pause() };

      const finish = (o: HostRunOutcome) => {
        if (done) return;
        done = true;
        deadline.stop();
        for (const t of timers) {
          clearTimeout(t);
          clearInterval(t);
        }
        this.runs.delete(request.runId);
        const pid = running.pid;
        // Requêtes du processus isolé coupées par l'isolation (session) : nombre remis avec l'issue, tracé au journal
        // de l'exécution (X4-3).
        const blockedRequests = pid !== null ? (this.blocked.get(pid) ?? 0) : 0;
        if (pid !== null) this.blocked.delete(pid);
        o = { ...o, blockedRequests };
        // Session partagée par les exécutions (en mémoire, origines opaques, stockage retiré du Worker) : vidée à chaque
        // fin, pour qu'aucune donnée d'une exécution ne subsiste pour la suivante (R1-N-6).
        void ses.clearStorageData().catch(() => undefined);
        void ses.clearCache().catch(() => undefined);
        if (!win.isDestroyed()) {
          try {
            if (!wc.isDestroyed() && !wc.isCrashed()) wc.forcefullyCrashRenderer();
          } catch {
            /* processus déjà arrêté */
          }
          win.destroy();
        }
        resolve({ ...o, isolation: o.isolation ?? isolation });
      };
      running.finish = finish;
      const toSandbox = (message: unknown) => {
        if (!done && !wc.isDestroyed()) wc.send(CHANNEL_TO_SANDBOX, JSON.stringify(message));
      };

      timers.push(
        setTimeout(() => {
          if (!started) finish({ outcome: 'isolation_unavailable', message: 'Exécution impossible : l’environnement isolé n’a pas pu être préparé à temps ; rien n’a été exécuté.', isolation });
        }, PREPARE_TIMEOUT_MS),
      );

      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
      wc.on('will-navigate', (e) => e.preventDefault());
      wc.on('will-redirect', (e) => e.preventDefault());
      wc.on('will-attach-webview', (e) => e.preventDefault());
      wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
      wc.on('render-process-gone', (_e, details) => {
        if (details.reason === 'oom') finish({ outcome: 'limit', message: 'Mémoire épuisée par l’extension : processus arrêté.', isolation });
        else finish({ outcome: 'failed', message: `Le processus isolé s’est arrêté (${details.reason}).`, isolation });
      });

      wc.ipc.on(CHANNEL_FROM_SANDBOX, (_event, text: unknown) => {
        if (done) return;
        // Débit et taille, avant toute analyse.
        if (!rate.hit(Date.now())) {
          finish({ outcome: 'limit', message: `Plus de ${limits.maxMessagesPerSecond} messages par seconde : processus arrêté.`, isolation });
          return;
        }
        // Tailles en octets : message de fin borné par la limite du résultat, tout autre message par celle des messages.
        const bytes = typeof text === 'string' ? Buffer.byteLength(text, 'utf8') : Infinity;
        const cap = Math.max(limits.maxMessageBytes, limits.maxResultBytes + 1024);
        if (typeof text !== 'string' || bytes > cap || (bytes > limits.maxMessageBytes && !text.startsWith('{"kind":"done"'))) {
          finish({ outcome: 'limit', message: `Message trop volumineux ou mal formé (${limits.maxMessageBytes} octets au plus, ${limits.maxResultBytes} pour le résultat) : processus arrêté.`, isolation });
          return;
        }
        let message: { kind?: unknown; seq?: unknown; token?: unknown; capability?: unknown; params?: unknown; ok?: unknown; result?: unknown; error?: unknown; remaining?: unknown };
        try {
          message = JSON.parse(text);
        } catch {
          finish({ outcome: 'failed', message: 'Message illisible du processus isolé : processus arrêté.', isolation });
          return;
        }
        // Borne décidée sur le `kind` réel après analyse (un préfixe « done » ne suffit pas, R2-N-5).
        if (bytes > limits.maxMessageBytes && message?.kind !== 'done') {
          finish({ outcome: 'limit', message: `Message trop volumineux (${limits.maxMessageBytes} octets au plus) : processus arrêté.`, isolation });
          return;
        }
        if (message?.kind === 'page-ready' && running.pid === null) {
          const pid = wc.getOSProcessId();
          running.pid = pid;
          isolation = report(process.platform, this.probe(pid, win));
          if (!isolation.verified) {
            const failed = isolation.checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`).join(' ; ');
            finish({ outcome: 'isolation_unavailable', message: `Exécution impossible : l’isolation du processus n’est pas vérifiée — ${failed}. Rien n’a été exécuté, aucun repli.`, isolation });
            return;
          }
          toSandbox({ kind: 'init' });
          return;
        }
        if (message?.kind === 'worker-ready' && running.pid !== null && !started) {
          const remaining = Array.isArray(message.remaining) ? message.remaining.map(String) : ['(compte rendu illisible)'];
          const workerCheck: IsolationCheck = {
            name: 'API réseau, stockage et contextes retirées du Worker',
            ok: remaining.length === 0,
            detail: remaining.length === 0 ? 'toutes retirées' : `restantes : ${remaining.join(', ')}`,
          };
          isolation = { ...isolation!, checks: [...isolation!.checks, workerCheck], verified: isolation!.verified && workerCheck.ok };
          if (!workerCheck.ok) {
            finish({ outcome: 'isolation_unavailable', message: `Exécution impossible : ${workerCheck.name.toLowerCase()} — ${workerCheck.detail}. Rien n’a été exécuté.`, isolation });
            return;
          }
          started = true;
          deadline.start();
          timers.push(setInterval(() => this.checkMemory(running, limits.memoryBytes, isolation), MEMORY_POLL_MS));
          toSandbox({ kind: 'start', code: request.code, input: request.input, token: request.token });
          return;
        }
        if (!started) {
          finish({ outcome: 'failed', message: 'Message inattendu avant le démarrage : processus arrêté.', isolation });
          return;
        }
        if (message?.kind === 'call') {
          if (pendingCalls >= limits.maxPending) {
            finish({ outcome: 'limit', message: `Plus de ${limits.maxPending} appels en attente : processus arrêté.`, isolation });
            return;
          }
          const seq = typeof message.seq === 'number' ? message.seq : -1;
          pendingCalls++;
          void broker({ token: String(message.token ?? ''), seq, capability: String(message.capability ?? ''), params: message.params }, clock)
            .catch((): HostReply => ({ ok: false, error: { code: 'error', message: 'Erreur du courtier : appel refusé.' } }))
            .then((reply) => {
              pendingCalls--;
              toSandbox({ kind: 'reply', seq, ...reply });
            });
          return;
        }
        if (message?.kind === 'done') {
          if (message.ok === true) {
            const size = Buffer.byteLength(JSON.stringify(message.result ?? null), 'utf8');
            if (size > limits.maxResultBytes) finish({ outcome: 'limit', message: `Résultat trop volumineux (${size} octets ; ${limits.maxResultBytes} au plus).`, isolation });
            else finish({ outcome: 'completed', message: 'Exécution terminée.', result: message.result ?? null, isolation });
          } else {
            const m = (message.error as { message?: unknown } | undefined)?.message;
            finish({ outcome: 'failed', message: `Le code de l’extension a échoué : ${typeof m === 'string' ? m.slice(0, 500) : 'erreur'}`, isolation });
          }
          return;
        }
        finish({ outcome: 'failed', message: 'Message inconnu du processus isolé : processus arrêté.', isolation });
      });

      void win.loadURL(bootstrapUrl()).catch((e: Error) => finish({ outcome: 'isolation_unavailable', message: `Exécution impossible : la page isolée n’a pas pu être chargée (${e.message}).`, isolation }));
    });
  }

  private checkMemory(running: Running, max: number, isolation: IsolationReport | null): void {
    if (running.pid === null) return;
    const metric = app.getAppMetrics().find((m) => m.pid === running.pid);
    const bytes = (metric?.memory.workingSetSize ?? 0) * 1024;
    // Mesure au sondage (toutes les 200 ms) : la valeur mesurée est écrite (X4-2) ; le dépassement réel peut être plus
    // grand entre deux sondages (limite écrite dans la fiche).
    if (bytes > max) {
      running.finish({ outcome: 'limit', message: `Mémoire maximale dépassée (${Math.round(max / 1024 / 1024)} Mio ; ${Math.round(bytes / 1024 / 1024)} Mio mesurés au sondage) : processus arrêté.`, isolation });
    }
  }

  stop(runId: string, reason: string): boolean {
    const r = this.runs.get(runId);
    if (!r) return false;
    r.finish({ outcome: 'stopped', message: `Exécution arrêtée : ${reason}.`, isolation: null });
    return true;
  }

  /** Nombre de requêtes réseau annulées pour un processus (compte rendu des essais). */
  blockedRequests(pid: number): number {
    return this.blocked.get(pid) ?? 0;
  }

  /** Nombre total de requêtes annulées par la session isolée. */
  blockedTotal(): number {
    return this.blockedCount;
  }

  /** Session isolée (essais : vérifier que la session coupe le réseau au-delà du retrait des API du Worker). */
  async isolatedSessionForTests(): Promise<Session> {
    return this.isolatedSession();
  }

  dispose(): void {
    this.disposed = true;
    for (const id of [...this.runs.keys()]) this.stop(id, 'fermeture de l’application');
    rmSync(this.preloadDir, { recursive: true, force: true });
  }
}


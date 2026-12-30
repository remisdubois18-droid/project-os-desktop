/**
 * Partie locale servie dans son processus séparé (US-017, D-331) : construit `BackendApp` à la demande `init` du
 * processus principal, puis répond à ses appels. Ce qui n'existe que dans le processus principal (dialogues,
 * notifications, impression, hôte des extensions, lancement d'autres processus, protection du système) y est demandé par
 * le canal ; le reste vit ici, base chiffrée comprise. Sans Electron : essayé sous Node avec un `MessageChannel`.
 */
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import type { ApiResponse } from '../../core/contracts/api';
import { packResponse, type PackedResponse } from '../../core/contracts/bridge-pack';
import { BackendApp } from '../app/backend-app';
import { PathGrants, type PathGateContext } from '../app/path-grants';
import { guardedPathParams, isPathGuarded, PATH_CHOICE_METHODS } from '../../core/contracts/path-access';
import { declarePackaged } from '../app/packaged';
import type { HtmlPrinter } from '../app/print-gate';
import { FileSecretStore } from '../app/secrets';
import { stationCipher } from '../app/station-cipher';
import { configureTechLog, errorFieldsOf, logTech, watchUncaught } from '../app/tech-log';
import type { LockReason } from '../app/workspace-lock';
import { refusedSecrets, VaultManager } from '../app/vault';
import { registerWindowsLogin } from '../util/proxy-login';
import { windowsLogins } from '../util/windows-login';
import { configureSqliteBinding } from '../db/sqlite';
import { registerExtensionHost, type ExtensionHost, type HostCall, type HostReply, type HostRunOutcome, type HostRunRequest, type RunClock } from '../modules/extensions/host-port';
import type { HandlerTable } from '../modules/types';
import { registerNodeProcessHost, type NodeChild, type NodeProcessHost } from '../util/node-process';
import { registerProxyLookup } from '../util/proxy';
import { registerOnePageReader } from '../util/one-wasm-host';
import { registerPdfPageReader, registerPdfXmlReader } from '../util/pdf-text';
import { registerScanReader } from '../util/scan-text';
import { registerXlsbPageConverter } from '../modules/documents/xlsb';
import { registerOdbPageReader } from '../modules/imports/odb-integrated';
import { TEST_SERVERS } from '../shared/location';
import { projectFoldersOf } from '../workspace/project-folders';
import { documentsFolderOf } from '../workspace/integrity';
import { keepCertificateChecks, trustWindowsAuthorities } from './authorities';
import type { BackendInit, BackendMirror, InvokeRequest, NodeForkRequest, NodeMessage, NodeOut, SettingsPatch } from './protocol';
import { ChosenFiles } from './chosen-files';
import type { RpcPeer } from './rpc';

export interface BackendService {
  /** Application construite (après `init`) ; `null` avant. */
  readonly app: BackendApp | null;
}

/** Options des essais : construction de l'application remplaçable (modules, horloge…). */
export interface ServeOptions {
  build?: (init: BackendInit, deps: { printer: HtmlPrinter; vault: VaultManager; keyCipher: ReturnType<typeof stationCipher> }) => BackendApp;
  /** Fin du processus (`dispose` du principal) ; par défaut `process.exit(0)`. */
  exit?: () => void;
  /** Le processus donné est-il encore en vie ? (essais) */
  alive?: (pid: number) => boolean;
  /** Intervalle de surveillance du processus principal, en ms (défaut 250). */
  watchMs?: number;
}

/** Processus en vie (signal 0 : rien n'est envoyé) ; un refus de droits veut dire qu'il existe. */
function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** État lu par la garde des chemins au moment d'un appel : espace ouvert, dossier des documents, destination programmée réglée. */
function pathContext(app: BackendApp): PathGateContext {
  const session = app.currentSession;
  return {
    workspaceDir: app.currentInfo()?.directory ?? null,
    documentsDir: session ? documentsFolderOf(session.db) : null,
    // Chemins déjà réglés par la personne : destination de la sauvegarde programmée, fichiers d'échange des connexions.
    known: async (method, key) => {
      if (!session) return [];
      try {
        if (method === 'backup.scheduleSet' && key === 'destination') {
          const destination = (await app.call('backup.scheduleGet')).settings?.destination;
          return destination ? [destination] : [];
        }
        if ((method === 'connectors.update' || method === 'connectors.inspect') && key === 'filePath') {
          return (await app.call('connectors.list', { includeArchived: true })).map((c) => c.filePath).filter((f) => f !== '');
        }
      } catch {
        /* rien de connu */
      }
      return [];
    },
  };
}

const WORKSPACE_CHANGED: ApiResponse = {
  ok: false,
  error: { code: 'WORKSPACE_NOT_OPEN', message: 'L’Espace de travail a été fermé ou changé pendant cette opération : rien n’a été enregistré. Rouvrez-le, puis recommencez.' },
};

export function serveBackend(peer: RpcPeer, options: ServeOptions = {}): BackendService {
  keepCertificateChecks();
  let app: BackendApp | null = null;
  // Chemins hors de l'espace choisis dans une fenêtre du système (SEC-N11, D-425) : seule garde des appels de l'écran.
  let grants = new PathGrants();
  let settingsDir: string | null = null;
  const chosen = new ChosenFiles(() => [settingsDir, app?.currentInfo()?.directory ?? null]);
  let settingsAck = 0;
  let lastMirror = '';

  const mirror = (): BackendMirror | null => {
    if (!app) return null;
    const session = app.currentSession;
    return {
      settings: app.settings.get(),
      settingsAck,
      workspace: app.currentInfo(),
      opening: app.isOpening,
      documentsDir: session ? documentsFolderOf(session.db) : null,
      projectFolders: session ? (projectFoldersOf(session.db)?.folders() ?? []) : [],
      microphone: app.microphone.snapshot(),
    };
  };
  /** Recopie l'état au principal s'il a changé ; toujours avant la réponse de l'appel en cours (ordre du canal). */
  const pushMirror = (): void => {
    const m = mirror();
    if (!m) return;
    const json = JSON.stringify(m);
    if (json === lastMirror) return;
    lastMirror = json;
    peer.emit('mirror', m);
  };

  peer.handle<BackendInit, BackendMirror>('init', (init) => {
    if (app) throw new Error('Partie locale déjà démarrée.');
    declarePackaged(init.packaged);
    settingsDir = init.settingsDir;
    if (init.testRequire && !init.packaged) createRequire(__filename)(init.testRequire);
    configureTechLog(init.techLogDir);
    // OPS-N02 : version et construction à chaque démarrage, erreurs non rattrapées de la partie locale.
    logTech({ code: 'APP_STARTED', process: 'backend', version: init.appVersion, build: init.appBuild?.commit });
    watchUncaught(logTech);
    // D-617 : avant tout échange avec un serveur.
    trustWindowsAuthorities();
    // D-652 : proxy réglé dans Windows, lu par le processus principal, à qui seule l'origine de l'adresse est donnée.
    registerProxyLookup((origin) => peer.request<string>('proxy.find', { origin }));
    // D-749 : un module qui ne se charge pas prive seulement de l'identification de Windows.
    if (init.windowsLogin) {
      try {
        registerWindowsLogin(windowsLogins(init.windowsLogin));
      } catch (e) {
        logTech({ code: 'PROXY_LOGIN_MODULE', process: 'backend', ...errorFieldsOf(e) });
      }
    }
    configureSqliteBinding(init.sqliteBinding);
    registerNodeProcessHost(relayedNodeHost(peer));
    // SAP-06 : texte des PDF reçus lu dans une fenêtre cachée en bac à sable du processus principal (octets passés, jamais le chemin).
    registerPdfPageReader((bytes) => peer.request<unknown>('pdf.text', { bytes }));
    // D-1330 : fichiers XML joints à un PDF, de même.
    registerPdfXmlReader((bytes) => peer.request<unknown>('pdf.xml', { bytes }));
    // D-1084 : texte des scans, de même.
    registerScanReader((input) => peer.request<unknown>('scan.read', { input }));
    // SAP-06 : sections OneNote (Windows) et export XLSB, de même.
    registerOnePageReader((input, timeoutMs) => peer.request<unknown>('one.read', { input, timeoutMs }));
    registerXlsbPageConverter((input) => peer.request<unknown>('xlsb.convert', { input }));
    // D-751 : données des bases LibreOffice, de même.
    registerOdbPageReader((input) => peer.request<unknown>('odb.read', { input }));
    const keyCipher = stationCipher(init.stationKey ? Uint8Array.from(init.stationKey) : null);
    const keyringStore = new FileSecretStore(join(init.settingsDir, 'secrets.json'), keyCipher);
    const vault = new VaultManager({
      settingsDir: init.settingsDir,
      osStore: init.noKeyring ? refusedSecrets() : keyringStore,
      legacyStore: keyringStore,
      storageWarnings: [...init.storageWarnings],
    });
    const printer: HtmlPrinter = { htmlToPdf: (html, opts) => peer.request<Uint8Array>('print', { html, options: opts }).then((b) => Uint8Array.from(b)) };
    const built = options.build
      ? options.build(init, { printer, vault, keyCipher })
      : new BackendApp({
          settingsDir: init.settingsDir,
          appName: init.appName,
          appVersion: init.appVersion,
          appBuild: init.appBuild,
          platform: init.platform,
          desktop: init.desktop,
          defaultWorkspacesDir: init.defaultWorkspacesDir,
          defaultUserName: init.defaultUserName,
          vault,
          printer,
          keyCipher,
          ...(init.rememberWithoutProtection && !init.packaged ? { rememberWithoutProtection: true } : {}),
        });
    app = built;
    // Méthodes servies par le principal : appelées ici comme les autres (lot atomique, gardes, filtres compris), puis relayées.
    if (!init.packaged) TEST_SERVERS.push(...(init.e2eServers ?? []));
    grants = new PathGrants({ freeRoots: init.packaged ? null : (init.e2eChosenRoots ?? null), away: (path) => chosen.isAway(path) });
    const host: HandlerTable = {};
    // Chemin rendu par une fenêtre du système (ou une confirmation) : noté comme accord avant d'être rendu à l'écran.
    for (const method of init.hostMethods)
      host[method] = async (params: unknown) => {
        const result = await peer.request('host', { method, params });
        const facts = (PATH_CHOICE_METHODS as readonly string[]).includes(method) ? await chosen.factsOf([result, (result as { path?: unknown } | null)?.path, ...((result as { paths?: unknown[] } | null)?.paths ?? [])], false) : null;
        grants.noteChoice(method, params, result, facts ?? undefined);
        return result;
      };
    built.registerHandlers(host, { override: true });
    registerExtensionHost(built, relayedExtensionHost(peer, init.extensionStatus));
    built.settings.onChange(pushMirror);
    built.microphone.onChange(pushMirror);
    built.onChange((notices) => {
      pushMirror();
      peer.emit('data.changed', notices);
    });
    let grantsDir: string | null = built.currentInfo()?.directory ?? null;
    built.onWorkspaceChanged((info) => {
      // Autre espace (ou aucun) : les chemins choisis pour l'espace précédent ne valent plus.
      const dir = info?.directory ?? null;
      if (dir !== grantsDir) grants.clear();
      grantsDir = dir;
      pushMirror();
      peer.emit('workspace.changed', info);
    });
    built.onWorkspaceOpening((opening) => {
      pushMirror();
      peer.emit('workspace.opening', opening);
    });
    // Processus principal disparu sans prévenir (arrêt brutal ; sous Linux, un processus utilitaire lui survit) : l'espace
    // est fermé, verrou et base libérés, puis ce processus s'arrête ; une relance rouvre l'espace aussitôt.
    if (init.parentPid !== null) {
      const parent = init.parentPid;
      // Sous Linux, un principal tué reste un moment « zombie » (le signal 0 le dit vivant) ; ce processus-ci est alors aussitôt
      // rattaché à un autre parent : le changement de parent suffit à conclure.
      const ownParent = process.ppid === parent;
      const alive = options.alive ?? ((pid: number) => (!ownParent || process.ppid === pid) && processAlive(pid));
      const watch = setInterval(() => {
        if (alive(parent)) return;
        clearInterval(watch);
        try {
          built.dispose();
        } finally {
          (options.exit ?? (() => process.exit(0)))();
        }
      }, options.watchMs ?? 250);
      watch.unref();
    }
    const m = mirror()!;
    lastMirror = JSON.stringify(m);
    return m;
  });

  const need = (): BackendApp => {
    if (!app) throw new Error('Partie locale pas encore démarrée.');
    return app;
  };

  peer.handle<InvokeRequest, ApiResponse | PackedResponse>('invoke', async (r) => {
    const a = need();
    // SEC-N11 (D-425) : un chemin hors de l'espace n'est lu ou écrit pour l'écran que s'il a été choisi par la personne.
    const inBatch = r.batch !== undefined;
    const run = (params: unknown) => a.invoke(r.method, params, r.batch === undefined ? undefined : { batch: r.batch });
    const guarded = async (): Promise<ApiResponse> => {
      const session = a.currentSession;
      const context = pathContext(a);
      const settled = { documentsDir: context.documentsDir, projectFolders: session ? (projectFoldersOf(session.db)?.folders() ?? []) : [] };
      const paths = Object.keys(guardedPathParams(r.method)).map((key) => (r.params as Record<string, unknown> | null | undefined)?.[key]);
      // Rien n'est attendu quand tout est sur le poste : l'ordre des appels de l'écran est gardé.
      const facts = chosen.factsOf(paths.some((p) => typeof p === 'string') ? [...paths, context.documentsDir] : [], inBatch);
      const known = facts === null ? undefined : await facts;
      if (a.currentSession !== session) return WORKSPACE_CHANGED;
      const judged = grants.check(r.method, r.params, context, known);
      const refused = judged instanceof Promise ? await judged : judged;
      if (refused) return refused;
      // Pendant l'attente d'un serveur, la personne a pu fermer cet espace, ou en ouvrir un autre : l'appel n'était pas pour celui-là.
      const done = await chosen.run(r.method, r.params, inBatch, settled, (params) => (a.currentSession === session ? run(params) : Promise.resolve(WORKSPACE_CHANGED)));
      grants.settle(r.params, done.ok);
      return done;
    };
    const res = isPathGuarded(r.method) ? await a.busyWith(guarded) : await run(r.params);
    pushMirror();
    // Grande réponse emballée en un texte : le principal la relaie sans la recopier champ par champ (bridge-pack.ts).
    return packResponse(res);
  });
  peer.handle('prepareReopen', () => {
    const r = need().prepareReopen();
    pushMirror();
    return r;
  });
  peer.handle('reopenLast', async () => {
    const r = await need().reopenLast();
    pushMirror();
    return r;
  });
  peer.handle('lockReadiness', () => (app ? app.lockReadiness() : 'none'));
  peer.handle<{ reason: LockReason }>('lockWorkspace', async ({ reason }) => {
    const r = await need().lockWorkspace(reason);
    pushMirror();
    return r;
  });
  peer.handle('shutdown', async () => {
    if (!app) return null;
    await app.shutdown();
    return null;
  });
  peer.on('dispose', () => {
    try {
      app?.dispose();
    } finally {
      (options.exit ?? (() => process.exit(0)))();
    }
  });
  peer.on('abortBatch', () => app?.abortOpenBatch());
  // Réglage écrit par le principal : enregistré ici (seul écrivain de `settings.json`). Refusé (schéma, disque plein, fichier
  // en lecture seule) : l'erreur est rendue au principal, qui la rend à l'appel de l'écran, et il reprend la valeur d'ici.
  peer.handle<SettingsPatch, null>('settings.patch', ({ seq, patch }) => {
    const a = need();
    try {
      a.settings.update((draft) => void Object.assign(draft, patch));
      return null;
    } finally {
      settingsAck = Math.max(settingsAck, seq);
      lastMirror = '';
      pushMirror();
    }
  });

  return {
    get app() {
      return app;
    },
  };
}

/* ------------------------------------------------------------------ hôte des extensions, relayé */

/**
 * Hôte des extensions à code vu d'ici (ADR-N2) : l'exécution isolée a lieu dans le processus principal (fenêtre cachée
 * sur une session dédiée) ; chaque appel du code revient ici au courtier par `ext.broker`, et la pause du décompte
 * (`RunClock.pause`, choix d'un fichier) repart là-bas par `ext.pause` / `ext.resume`.
 */
function relayedExtensionHost(peer: RpcPeer, status: BackendInit['extensionStatus']): ExtensionHost {
  const brokers = new Map<string, (call: HostCall, clock: RunClock) => Promise<HostReply>>();
  let pauses = 0;
  const clockOf = (runId: string): RunClock => ({
    pause: () => {
      const pauseId = ++pauses;
      peer.emit('ext.pause', { runId, pauseId });
      let resumed = false;
      return () => {
        if (resumed) return;
        resumed = true;
        peer.emit('ext.resume', { pauseId });
      };
    },
  });
  peer.handle<{ runId: string; call: HostCall }, HostReply>('ext.broker', async ({ runId, call }) => {
    const broker = brokers.get(runId);
    if (!broker) return { ok: false, error: { code: 'FORBIDDEN', message: 'Exécution terminée.' } };
    return broker(call, clockOf(runId));
  });
  return {
    status: () => status,
    run: async (request: HostRunRequest, broker) => {
      brokers.set(request.runId, broker);
      try {
        return await peer.request<HostRunOutcome>('ext.run', request);
      } finally {
        brokers.delete(request.runId);
      }
    },
    stop: (runId, reason) => {
      peer.emit('ext.stop', { runId, reason });
      return brokers.has(runId);
    },
    dispose: () => undefined,
  };
}

/* ------------------------------------------------------------------ processus Node séparés, relayés */

/**
 * Processus Node séparés (transcription, XLSB, lecteur ONE, texte des PDF) : seul le processus principal peut en lancer
 * (`utilityProcess`, SEC-02) ; il les lance à la demande d'ici et relaie leurs sorties dans l'ordre, puis leur fin.
 */
function relayedNodeHost(peer: RpcPeer): NodeProcessHost {
  let seq = 0;
  const children = new Map<number, { stdout: PassThrough; stderr: PassThrough; events: EventEmitter }>();
  const finish = (id: number, emit: (events: EventEmitter) => void) => {
    const c = children.get(id);
    if (!c) return;
    children.delete(id);
    c.stdout.end();
    c.stderr.end();
    // Sorties terminées d'abord : leurs dernières lignes sont lues avant la fin (comme les hôtes directs).
    setImmediate(() => emit(c.events));
  };
  peer.on<NodeOut>('node.out', ({ id, stream, chunk }) => children.get(id)?.[stream].write(Buffer.from(chunk)));
  peer.on<NodeMessage>('node.message', ({ id, message }) => children.get(id)?.events.emit('message', message));
  peer.on<{ id: number; code: number | null }>('node.exit', ({ id, code }) => finish(id, (e) => e.emit('exit', code)));
  peer.on<{ id: number; message: string }>('node.error', ({ id, message }) => finish(id, (e) => e.emit('error', new Error(message))));
  return {
    fork(modulePath, args, options) {
      const id = ++seq;
      const stdout = new PassThrough();
      const stderr = new PassThrough();
      const events = new EventEmitter();
      children.set(id, { stdout, stderr, events });
      peer.emit('node.fork', { id, modulePath, args: [...args], options: { ...options, env: { ...options.env }, ...(options.execArgv ? { execArgv: [...options.execArgv] } : {}) } } satisfies NodeForkRequest);
      return Object.assign(events, {
        stdout,
        stderr,
        kill: () => {
          if (children.has(id)) peer.emit('node.kill', { id });
        },
        send: (message: unknown) => {
          if (children.has(id)) peer.emit('node.send', { id, message } satisfies NodeMessage);
        },
      }) as EventEmitter & NodeChild;
    },
  };
}

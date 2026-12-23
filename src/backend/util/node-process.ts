/**
 * Processus Node séparés — constat d'audit SEC-02 du 2026-12-11. Dans l'application, il n'en reste qu'un, la transcription
 * locale : les fichiers reçus (PDF, sections OneNote, export XLSB) sont lus dans des pages en bac à sable (SAP-06,
 * `src/main/sealed-page.ts`), et leurs processus ne servent plus qu'aux essais sous Node.
 *
 * Jusqu'ici, ces processus étaient lancés avec le binaire de l'application et `ELECTRON_RUN_AS_NODE=1`, ce qui obligeait
 * à laisser actif le fusible Electron `RunAsNode` : l'exécutable installé servait alors d'interpréteur Node à n'importe
 * quel programme du poste. Ils passent désormais par un **hôte** injecté par le processus principal :
 * - dans l'application (Electron), `utilityProcess.fork` (API prévue par Electron, `src/main/node-process-host.ts`),
 *   qui ne dépend d'aucun fusible ; `RunAsNode` et `EnableNodeCliInspectArguments` sont coupés à la construction ;
 * - sous Node (essais), `child_process.fork` avec les options `execArgv` données (modèle de permissions compris).
 *
 * Limite connue (2026-12-11, essai sur Electron 44.10.2) : un processus utilitaire d'Electron reçoit `execArgv` mais
 * n'applique pas les options de Node (`--permission`, `--max-old-space-size`…) : dans l'application, le confinement de
 * ces processus repose sur le processus séparé, l'environnement fixé, le délai et les bornes de sortie.
 * ATQ-04 (audit du 21/12/2026) : à la place de `--max-old-space-size`, un plafond de mémoire (`maxMemoryBytes`) est surveillé
 * par l'hôte d'Electron, qui arrête le processus au-delà.
 *
 * Le backend n'importe jamais `electron` (frontières, docs/ARCHITECTURE.md) : l'hôte est installé par
 * `registerNodeProcessHost` au démarrage du processus principal.
 */
import { fork } from 'node:child_process';
import { EventEmitter } from 'node:events';
import type { Readable } from 'node:stream';
import type { ExternalProcessResult } from './external-process';

/** Processus lancé : sorties lisibles, arrêt, fin. */
export interface NodeChild {
  readonly stdout: Readable;
  readonly stderr: Readable;
  /** Identifiant du processus, s'il est connu. */
  readonly pid?: number;
  /** Arrête le processus (sans effet s'il est déjà fini). */
  kill(): void;
  /** Envoie un message au processus, dans l'ordre (sans effet s'il est déjà fini). */
  send(message: unknown): void;
  /** `exit` : fin du processus (code, `null` si inconnu) ; `error` : lancement impossible. */
  on(event: 'exit', listener: (code: number | null) => void): this;
  on(event: 'error', listener: (error: Error) => void): this;
  /** Message envoyé par le processus. */
  on(event: 'message', listener: (message: unknown) => void): this;
}

export interface NodeForkOptions {
  cwd?: string;
  /** Environnement complet du processus (jamais hérité en bloc). */
  env: NodeJS.ProcessEnv;
  /** Options de Node, appliquées sous Node seulement (voir la limite ci-dessus). */
  execArgv?: readonly string[];
  /** Nom du processus dans les relevés d'Electron. */
  serviceName: string;
  /**
   * ATQ-04 (audit du 21/12/2026) : plafond de mémoire du processus, en octets. Dans l'application, `--max-old-space-size` est
   * ignoré (limite ci-dessus) : l'hôte d'Electron relève la mémoire du processus (`watchProcessMemory`) et l'arrête au-delà.
   * Sous Node (essais), `execArgv` borne déjà le tas ; ce plafond n'y est pas relevé.
   */
  maxMemoryBytes?: number;
}

/** Intervalle du relevé de la mémoire d'un processus surveillé (ATQ-04). */
export const MEMORY_WATCH_INTERVAL_MS = 250;

/**
 * ATQ-04 : relève la mémoire d'un processus à intervalle fixe et appelle `onExceeded` (une seule fois) dès qu'elle dépasse
 * `maxBytes`. `read` rend la mémoire du processus en octets, ou `null` si elle n'est pas (ou plus) connue. Rend la fonction qui
 * arrête le relevé (à appeler à la fin du processus). Le relevé ne retient pas la fin de l'application (`unref`).
 */
export function watchProcessMemory(opts: { maxBytes: number; read: () => number | null; onExceeded: (bytes: number) => void; intervalMs?: number }): () => void {
  let stopped = false;
  const timer = setInterval(() => {
    if (stopped) return;
    let bytes: number | null = null;
    try {
      bytes = opts.read();
    } catch {
      bytes = null;
    }
    if (bytes !== null && bytes > opts.maxBytes) {
      stop();
      opts.onExceeded(bytes);
    }
  }, opts.intervalMs ?? MEMORY_WATCH_INTERVAL_MS);
  (timer as { unref?: () => void }).unref?.();
  const stop = () => {
    stopped = true;
    clearInterval(timer);
  };
  return stop;
}

export interface NodeProcessHost {
  fork(modulePath: string, args: readonly string[], options: NodeForkOptions): NodeChild;
}

/** Hôte des essais et de Node : `child_process.fork`, sorties en tubes, entrée fermée. */
export const childProcessHost: NodeProcessHost = {
  fork(modulePath, args, options) {
    if (process.versions.electron) {
      // Sous Electron, `fork` exigerait ELECTRON_RUN_AS_NODE, donc le fusible RunAsNode, coupé (SEC-02).
      throw new Error('Hôte des processus Node non installé (application) : lancement refusé.');
    }
    const child = fork(modulePath, [...args], {
      cwd: options.cwd,
      env: options.env,
      execArgv: [...(options.execArgv ?? [])],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      // Mêmes valeurs que par un processus utilitaire d'Electron : dates, grands entiers, octets.
      serialization: 'advanced',
    });
    const events = new EventEmitter() as EventEmitter & NodeChild;
    let ended = false;
    child.on('error', (e) => events.emit('error', e));
    child.on('message', (m) => events.emit('message', m));
    // `close` : sorties entièrement lues (aucune dernière ligne perdue), comme l'hôte d'Electron qui attend ses flux.
    child.on('close', (code) => {
      if (ended) return;
      ended = true;
      events.emit('exit', code);
    });
    return Object.assign(events, {
      stdout: child.stdout!,
      stderr: child.stderr!,
      pid: child.pid,
      kill: () => {
        if (child.exitCode === null && child.signalCode === null) child.kill();
      },
      send: (message: unknown) => {
        if (child.connected) child.send(message as object);
      },
    });
  },
};

let host: NodeProcessHost | null = null;

/** Installé une fois par le processus principal d'Electron (`utilityProcess`). */
export function registerNodeProcessHost(h: NodeProcessHost | null): void {
  host = h;
}

/** Hôte en vigueur : celui du processus principal, sinon `child_process` (Node). */
export function nodeProcessHost(): NodeProcessHost {
  return host ?? childProcessHost;
}

export interface NodeRunOptions extends NodeForkOptions {
  modulePath: string;
  args: readonly string[];
  timeoutMs: number;
  maxStdoutBytes: number;
  maxStderrBytes: number;
}

/**
 * Lance un module dans un processus Node séparé et rend sa sortie bornée (même forme que `runExternal`) : délai dépassé
 * ou sortie excessive arrêtent le processus et sont rendus par des drapeaux, jamais par un texte partiel accepté.
 */
export function runNodeModule(options: NodeRunOptions, h: NodeProcessHost = nodeProcessHost()): Promise<ExternalProcessResult> {
  return new Promise((resolve) => {
    let child: NodeChild;
    try {
      child = h.fork(options.modulePath, options.args, options);
    } catch (e) {
      resolve({ code: null, stdout: '', stderr: e instanceof Error ? e.message : String(e), timedOut: false, outputExceeded: false });
      return;
    }
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let outBytes = 0;
    let errBytes = 0;
    let timedOut = false;
    let outputExceeded = false;
    let settled = false;
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), timedOut, outputExceeded });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, options.timeoutMs);
    child.stdout.on('data', (d: Buffer) => {
      outBytes += d.length;
      if (outBytes > options.maxStdoutBytes) {
        outputExceeded = true;
        child.kill();
        return;
      }
      out.push(d);
    });
    child.stderr.on('data', (d: Buffer) => {
      errBytes += d.length;
      if (errBytes > options.maxStderrBytes) {
        outputExceeded = true;
        child.kill();
        return;
      }
      err.push(d);
    });
    child.on('error', (e) => {
      err.push(Buffer.from(e.message));
      finish(null);
    });
    child.on('exit', (code) => finish(code));
  });
}

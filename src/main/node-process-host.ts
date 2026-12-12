/**
 * Hôte des processus Node séparés dans l'application (SEC-02) : `utilityProcess.fork` d'Electron, qui ne dépend pas
 * du fusible `RunAsNode` (coupé à la construction). Sorties en tubes, entrée fermée (seule forme admise par Electron),
 * environnement fourni en entier. La fin (`exit`) n'est rendue qu'une fois les deux sorties lues jusqu'au bout : aucune
 * dernière ligne perdue. Voir `src/backend/util/node-process.ts`.
 */
import { utilityProcess } from 'electron';
import { EventEmitter } from 'node:events';
import { join } from 'node:path';
import { PassThrough, type Readable } from 'node:stream';
import type { NodeChild, NodeProcessHost } from '../backend/util/node-process';

export const electronNodeProcessHost: NodeProcessHost = {
  fork(modulePath, args, options) {
    // Amorce (`node-entry.ts`) : charge le module puis arrête le processus quand il a fini, ce qu'un processus
    // utilitaire ne fait pas de lui-même.
    const child = utilityProcess.fork(join(__dirname, 'node-entry.js'), [...args], {
      cwd: options.cwd,
      env: { ...(options.env as Record<string, string>), POS_NODE_ENTRY: modulePath },
      stdio: 'pipe',
      serviceName: options.serviceName,
    });
    const events = new EventEmitter() as EventEmitter & NodeChild;
    // Electron type ces sorties comme des flux Node (`stream.Readable`) à l'exécution.
    const stdout = (child.stdout ?? new PassThrough().end()) as unknown as Readable;
    const stderr = (child.stderr ?? new PassThrough().end()) as unknown as Readable;
    let exitCode: number | null | undefined;
    let open = 2;
    let done = false;
    const maybeExit = () => {
      if (done || exitCode === undefined || open > 0) return;
      done = true;
      events.emit('exit', exitCode);
    };
    for (const s of [stdout, stderr]) {
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        open--;
        maybeExit();
      };
      s.once('end', close);
      s.once('close', close);
      s.once('error', close);
    }
    let alive = true;
    child.once('exit', (code) => {
      alive = false;
      exitCode = code;
      // Sorties jamais fermées (processus tué avant d'écrire) : la fin est rendue après un court délai.
      setTimeout(() => {
        open = 0;
        maybeExit();
      }, 2000).unref();
      maybeExit();
    });
    child.once('error', (type: string) => {
      if (done) return;
      done = true;
      alive = false;
      events.emit('error', new Error(`Processus séparé arrêté par une erreur fatale (${type}).`));
    });
    return Object.assign(events, {
      stdout,
      stderr,
      pid: child.pid,
      kill: () => {
        if (alive) child.kill();
      },
    });
  },
};

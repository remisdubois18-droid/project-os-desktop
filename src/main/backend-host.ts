/**
 * Lancement du processus séparé de la partie locale (US-017, D-331) : `utilityProcess.fork` d'Electron, qui ne dépend
 * pas du fusible `RunAsNode` (coupé, SEC-02). Sorties héritées (ses messages apparaissent dans la console de
 * l'application), canal ordonné `postMessage` (`src/backend/process/rpc.ts`).
 */
import { utilityProcess } from 'electron';
import { join } from 'node:path';
import { RpcPeer } from '../backend/process/rpc';

export interface BackendProcess {
  peer: RpcPeer;
  /** Résolue à la fin du processus (code, `null` si inconnu). */
  exited: Promise<number | null>;
  kill(): void;
}

/** Nom du processus dans les relevés d'Electron (`app.getAppMetrics`). */
export const BACKEND_SERVICE_NAME = 'Project OS — partie locale';

export function forkBackendProcess(): BackendProcess {
  // Regroupé à côté de `main.js` (`scripts/build.mjs`) : les chemins calculés depuis `__dirname` par la partie locale
  // (processus de travail, lecteur PDF) restent les mêmes.
  const child = utilityProcess.fork(join(__dirname, 'backend.js'), [], { serviceName: BACKEND_SERVICE_NAME, stdio: 'inherit' });
  const peer = new RpcPeer({
    post: (m) => child.postMessage(m),
    listen: (h) => child.on('message', h),
  });
  let alive = true;
  const exited = new Promise<number | null>((resolve) => {
    child.once('exit', (code) => {
      alive = false;
      peer.close('La partie locale de l’application s’est arrêtée.');
      resolve(code);
    });
  });
  return {
    peer,
    exited,
    kill: () => {
      if (alive) child.kill();
    },
  };
}

/**
 * Point d'entrée du processus séparé de la partie locale (US-017, D-331), lancé par le processus principal avec
 * `utilityProcess.fork` (`src/main/backend-host.ts`). Le canal est le `parentPort` d'Electron, réduit ici à sa forme
 * (le backend n'importe jamais `electron`).
 */
import { RpcPeer } from './rpc';
import { serveBackend } from './service';

interface ParentPort {
  on(event: 'message', listener: (e: { data: unknown }) => void): void;
  postMessage(message: unknown): void;
}

const parentPort = (process as NodeJS.Process & { parentPort?: ParentPort }).parentPort;
if (!parentPort) {
  process.stderr.write('Partie locale : à lancer par le processus principal de l’application.\n');
  process.exit(64);
}

serveBackend(
  new RpcPeer({
    post: (m) => parentPort.postMessage(m),
    listen: (h) => parentPort.on('message', (e) => h(e.data)),
  }),
);

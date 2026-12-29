/**
 * Point d'entrée du processus séparé de la partie locale (US-017, D-331), lancé par le processus principal avec
 * `utilityProcess.fork` (`src/main/backend-host.ts`). Le canal est le `parentPort` d'Electron, réduit ici à sa forme
 * (le backend n'importe jamais `electron`).
 */
import { join } from 'node:path';
import { useDbProgram } from '../db/apart';
import { sharedFolders } from '../shared/folders';
import { programLauncher } from '../shared/runner';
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

// D-490 : les dossiers partagés sont joints par un programme à part, livré à côté de celui-ci dans l'archive de l'application.
sharedFolders.useProgram(programLauncher(join(__dirname, 'shared-program.js')));
// D-1120 : copie, compactage et contrôle d'une grosse base, par un programme à part lui aussi.
useDbProgram(join(__dirname, 'db-program.js'));

serveBackend(
  new RpcPeer({
    post: (m) => parentPort.postMessage(m),
    listen: (h) => parentPort.on('message', (e) => h(e.data)),
  }),
);

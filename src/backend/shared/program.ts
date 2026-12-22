/**
 * Programme des dossiers partagés (`dist/main/shared-program.js`) : un par emplacement, lancé et arrêté par la partie locale
 * (`folders.ts`). Un appel au disque ne s'interrompt pas ; un programme, si. Celui-ci ne reçoit ni clé, ni mot de passe, ni accès à la base,
 * et ne charge aucun module natif.
 */
import { serveGestures } from './serve';
import type { ToProgram } from './wire';

interface ParentPort {
  on(event: 'message', listener: (e: { data: unknown }) => void): void;
  postMessage(message: unknown): void;
}

const { parentPort } = process as NodeJS.Process & { parentPort?: ParentPort };
if (parentPort) {
  const receive = serveGestures((m) => parentPort.postMessage(m));
  parentPort.on('message', (e) => receive(e.data as ToProgram));
  // L'amorce arrête un programme qui n'a plus rien en cours : celui-ci attend la prochaine demande.
  setInterval(() => undefined, 60_000);
} else {
  const receive = serveGestures((m) => void process.send?.(m));
  process.on('message', (m) => receive(m as ToProgram));
  process.on('disconnect', () => process.exit(0));
}

/**
 * Entrée empaquetée du point de synchronisation (chantier O, UC-42, lot C6) : construite par
 * `scripts/build-point.mjs` en `dist/point/point.js`. Enveloppe le point du chantier K (`sync-server/main.ts`, même
 * configuration par l'environnement, inchangé) avec :
 *
 * - un verrou de lancement `point-admin.lock` (`lock.ts` : pid, nonce, battement) dans le dossier du point
 *   (`POS_SYNC_DATA`), retiré à la sortie : la sauvegarde refuse un point en marche ; arrêt demandé par
 *   `point-admin.stop` portant le nonce ;
 * - `POS_POINT_PARENT=1` (lancement par l'application) : arrêt propre quand l'entrée standard reçoit `STOP` ou se
 *   ferme (fermeture de l'application, même sans crochet d'arrêt), arrêt forcé après 10 s.
 *
 * Lancé seul (conteneur, systemd, service Windows) : sans `POS_POINT_PARENT`, l'entrée standard est ignorée.
 */
import { mkdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { HEARTBEAT_MS, heldPointLock, newLockNonce, POINT_LOCK, releasePointLock, stopRequested, writePointLock } from './lock';

let stopping = false;
/** Arrêt propre : même chemin que SIGTERM (fermeture du serveur du point, K) ; forcé si le point ne s'arrête pas. */
const stop = () => {
  if (stopping) return;
  stopping = true;
  process.emit('SIGTERM', 'SIGTERM');
  setTimeout(() => process.exit(0), 10_000).unref();
};

const dataDir = process.env.POS_SYNC_DATA;
if (dataDir) {
  mkdirSync(dataDir, { recursive: true });
  if (heldPointLock(dataDir)) {
    process.stderr.write('Ce dossier de point est déjà utilisé par un point en marche.\n');
    process.exit(2);
  }
  const nonce = newLockNonce();
  writePointLock(dataDir, { pid: process.pid, nonce, startedAt: new Date().toISOString() });
  process.on('exit', () => {
    try {
      releasePointLock(dataDir, nonce);
    } catch {
      // Verrou laissé : son battement s'arrête, il sera jugé périmé.
    }
  });
  // Battement du verrou et demande d'arrêt portant ce nonce (arrêt sans signal, MC10-O-1).
  setInterval(() => {
    try {
      const now = new Date();
      utimesSync(join(dataDir, POINT_LOCK), now, now);
    } catch {
      // Verrou retiré de l'extérieur : le point continue ; un autre lanceur pourrait alors démarrer.
    }
    if (stopRequested(dataDir, nonce)) stop();
  }, HEARTBEAT_MS).unref();
}

if (process.env.POS_POINT_PARENT === '1') {
  delete process.env.POS_POINT_PARENT;
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d: string) => {
    buffer += d;
    if (buffer.split(/\r?\n/).some((l) => l.trim() === 'STOP')) stop();
    if (buffer.length > 1024) buffer = buffer.slice(-16);
  });
  process.stdin.on('end', stop);
  process.stdin.on('error', stop);
}

// Point du chantier K (lecture seule) : sa fonction `main` démarre au chargement.
require('../sync-server/main');

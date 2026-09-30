/**
 * Entrée empaquetée du point de synchronisation (chantier O, UC-42, lot C6) : construite par
 * `scripts/build-point.mjs` en `dist/point/point.js`. Enveloppe le point du chantier K (`sync-server/main.ts`, même
 * configuration par l'environnement, inchangé) avec :
 *
 * - un verrou de lancement `point-admin.lock` (pid) dans le dossier du point (`POS_SYNC_DATA`), retiré à la sortie :
 *   la sauvegarde refuse un point en marche ;
 * - `POS_POINT_PARENT=1` (lancement par l'application) : arrêt propre quand l'entrée standard reçoit `STOP` ou se
 *   ferme (fermeture de l'application, même sans crochet d'arrêt), arrêt forcé après 10 s.
 *
 * Lancé seul (conteneur, systemd, service Windows) : sans `POS_POINT_PARENT`, l'entrée standard est ignorée.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { POINT_LOCK, pointLockPid } from './archive';

const dataDir = process.env.POS_SYNC_DATA;
let lockPath: string | null = null;
if (dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const holder = pointLockPid(dataDir);
  if (holder !== null && holder !== process.pid) {
    process.stderr.write('Ce dossier de point est déjà utilisé par un point en marche.\n');
    process.exit(2);
  }
  lockPath = join(dataDir, POINT_LOCK);
  writeFileSync(lockPath, String(process.pid));
  process.on('exit', () => {
    try {
      if (lockPath && existsSync(lockPath) && readFileSync(lockPath, 'utf8').trim() === String(process.pid)) rmSync(lockPath, { force: true });
    } catch {
      // Verrou d'un pid mort : ignoré par `pointLockPid`.
    }
  });
}

if (process.env.POS_POINT_PARENT === '1') {
  delete process.env.POS_POINT_PARENT;
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    // Même chemin que SIGTERM (fermeture propre du serveur du point, K) ; forcé si le point ne s'arrête pas.
    process.emit('SIGTERM', 'SIGTERM');
    setTimeout(() => process.exit(0), 10_000).unref();
  };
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

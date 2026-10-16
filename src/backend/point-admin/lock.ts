/**
 * Verrou de lancement du dossier du point (chantier O, UC-42, lot C6 ; revue MC10-O-1).
 *
 * Le lanceur (`launcher.ts`) écrit `point-admin.lock` = `{ pid, nonce, startedAt }` (nonce aléatoire) et en rafraîchit
 * l'horodatage toutes les `HEARTBEAT_MS`. Le verrou n'est **tenu** que si son processus vit **et** si le battement est
 * récent : un verrou périmé (point arrêté brutalement, pid réattribué à un processus étranger) est ignoré, puis
 * remplacé au démarrage suivant.
 *
 * Aucun signal n'est jamais envoyé à un pid lu dans ce fichier : l'arrêt d'un point lancé ailleurs se demande par le
 * fichier `point-admin.stop`, qui porte le nonce du verrou ; seul le lanceur qui détient ce nonce s'arrête.
 */
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs';
import { join } from 'node:path';

export const POINT_LOCK = 'point-admin.lock';
export const POINT_STOP = 'point-admin.stop';
export const HEARTBEAT_MS = 2_000;
/** Au-delà, le battement est jugé arrêté (point figé ou disparu). */
export const STALE_MS = 15_000;

export interface PointLock {
  pid: number;
  nonce: string;
  startedAt: string;
}

export const newLockNonce = () => randomBytes(16).toString('hex');

function readLock(directory: string): { lock: PointLock; mtimeMs: number } | null {
  const path = join(directory, POINT_LOCK);
  try {
    const st = statSync(path);
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<PointLock>;
    if (!Number.isInteger(raw.pid) || (raw.pid ?? 0) <= 0 || typeof raw.nonce !== 'string' || !/^[0-9a-f]{32}$/.test(raw.nonce)) return null;
    return { lock: { pid: raw.pid!, nonce: raw.nonce, startedAt: String(raw.startedAt ?? '') }, mtimeMs: st.mtimeMs };
  } catch {
    // Absent, illisible ou d'un ancien format : non tenu.
    return null;
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0); // signal 0 : test d'existence seulement, rien n'est envoyé.
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Verrou tenu par un point en marche (processus vivant, battement récent), sinon `null`. */
export function heldPointLock(directory: string, now = Date.now()): PointLock | null {
  const r = readLock(directory);
  if (!r) return null;
  if (now - r.mtimeMs > STALE_MS) return null;
  return alive(r.lock.pid) ? r.lock : null;
}

/**
 * Verrou écrit par le processus `pid` (le point que ce poste a lancé), quels que soient son âge et la vie du
 * processus : sert à retenir son nonce. `heldPointLock` le rendait nul quand le point avait mis plus de `STALE_MS` à
 * annoncer son écoute sans rafraîchir le verrou (recette Windows 38973630195 : démarrage lent, battement retenu par le
 * travail synchrone du démarrage — déduit des durées, non mesuré) ; le nonce n'était alors pas retenu et, après un
 * arrêt brutal, un pid réattribué faisait paraître le point en marche (MC11-O-7).
 */
export function ownPointLock(directory: string, pid: number): PointLock | null {
  const r = readLock(directory);
  return r && r.lock.pid === pid ? r.lock : null;
}

/**
 * Écrit un fichier neuf, jamais à travers un lien placé à sa place (MC11-O-6) : l'entrée existante (fichier ou lien)
 * est retirée, puis le fichier est créé en exclusivité (`wx`, droits 600).
 */
function writeFresh(path: string, text: string): void {
  rmSync(path, { force: true });
  const fd = openSync(path, 'wx', 0o600);
  try {
    writeSync(fd, text);
  } finally {
    closeSync(fd);
  }
}

/** Écrit le verrou du lanceur (remplace un verrou non tenu). */
export function writePointLock(directory: string, lock: PointLock): void {
  writeFresh(join(directory, POINT_LOCK), JSON.stringify(lock));
  rmSync(join(directory, POINT_STOP), { force: true });
}

/** Retire le verrou seulement s'il porte ce nonce. */
export function releasePointLock(directory: string, nonce: string): void {
  if (readLock(directory)?.lock.nonce === nonce) rmSync(join(directory, POINT_LOCK), { force: true });
  rmSync(join(directory, POINT_STOP), { force: true });
}

/** Demande l'arrêt du point qui tient le verrou (nonce), sans aucun signal. */
export function requestPointStop(directory: string, nonce: string): void {
  writeFresh(join(directory, POINT_STOP), nonce);
}

/** Vrai si une demande d'arrêt vise ce nonce. */
export function stopRequested(directory: string, nonce: string): boolean {
  const p = join(directory, POINT_STOP);
  if (!existsSync(p)) return false;
  try {
    return readFileSync(p, 'utf8').trim() === nonce;
  } catch {
    return false;
  }
}

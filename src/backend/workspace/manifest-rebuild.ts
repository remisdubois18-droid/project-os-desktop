/**
 * Fichier d'identité d'un Espace de travail (`project-os-workspace.json`) absent ou abîmé : il ne dit rien que la base ne sache, il se
 * refait donc d'après elle (D-1284). Jamais d'office : son absence est aussi ce qui distingue d'un espace un dossier incomplet (création
 * ou restauration coupée). La personne le demande ; la clé est exigée comme pour toute ouverture, et la base est contrôlée avant.
 */
import { chmodSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { SqliteDb } from '../db/sqlite';
import { writeFileAtomic } from '../util/files';
import { keyOpensDatabase, readRenewKeyFile, renewalInterruptedError, renewalKey } from './key-renewal';
import { plainDatabase, readKeyFile, resolveWorkspaceKey, type StationKeyStore, type WorkspaceKeyFile } from './keys';
import { DAMAGED_DATABASE_MESSAGE, MANIFEST_FILE, MANIFEST_PARTIAL_FILE, OPERATION_MARKER_FILE, readManifest, tooNewError, WORKSPACE_FORMAT, WORKSPACE_FORMAT_VERSION, workspacePaths, type WorkspaceManifest } from './layout';
import type { WorkspaceLock } from './lock';
import { openWithRecoverySecret } from './recovery-file';
import type { RecoverySecret } from './recovery-key';

/** Le refus de lecture porte sur ce fichier lui-même, et non sur un accès refusé ou sur la base. */
const aboutManifest = (e: unknown): e is PosError => PosError.is(e) && (e.details as { file?: unknown } | undefined)?.file === MANIFEST_FILE;

/** Dossier d'une restauration arrêtée en route : ses données peuvent être incomplètes. */
const unfinishedRestoration = (directory: string): boolean => [OPERATION_MARKER_FILE, MANIFEST_PARTIAL_FILE].some((f) => existsSync(join(directory, f)));

/** Base chiffrée et non vide : la seule d'après laquelle le fichier se refait (une base en clair peut avoir été mise à la place, SEC-N02). */
function usableDatabase(path: string): boolean {
  const st = statSync(path, { throwIfNoEntry: false });
  return st !== undefined && st.isFile() && st.size > 0 && !plainDatabase(path);
}

/** Comme `readManifest` ; le refus propose de refaire le fichier (`details.rebuild`) quand la base est là pour cela. */
export function readManifestOrOffer(directory: string): WorkspaceManifest {
  try {
    return readManifest(directory);
  } catch (e) {
    if (!aboutManifest(e)) throw e;
    const paths = workspacePaths(directory);
    if (unfinishedRestoration(directory)) {
      throw new PosError(e.code, 'Ce dossier vient d’une restauration arrêtée en route : il est peut-être incomplet et ne peut pas s’ouvrir. Recommencez : « Restaurer une sauvegarde… ».', { directory, restore: true });
    }
    if (statSync(paths.db, { throwIfNoEntry: false })?.size === 0) throw new PosError('WORKSPACE_INVALID', DAMAGED_DATABASE_MESSAGE, { directory, restore: true });
    if (!usableDatabase(paths.db)) throw e;
    const what = existsSync(paths.manifest)
      ? `Le fichier « ${MANIFEST_FILE} » de cet Espace de travail est abîmé.`
      : `Il manque un fichier dans le dossier de cet Espace de travail : « ${MANIFEST_FILE} ». Si vous l’avez déplacé, remettez-le dans ce dossier.`;
    throw new PosError(e.code, `${what} Il ne contient aucun de vos projets : Project OS peut le refaire d’après vos données, qui sont dans un autre fichier. Si cela échoue, utilisez « Restaurer une sauvegarde… ».`, {
      ...(e.details as object),
      rebuild: true,
    });
  }
}

/** Clé qui ouvre la base, comme à l'ouverture (poste, mot de passe, feuille de secours) ; rien n'est écrit ni gardé ici. */
function databaseKey(directory: string, dbPath: string, keys: StationKeyStore, secret: { password?: string; recovery?: RecoverySecret }): Uint8Array {
  let file: WorkspaceKeyFile | null = null;
  let damaged: PosError | null = null;
  try {
    file = readKeyFile(directory);
  } catch (e) {
    // Les deux exemplaires abîmés : ce poste garde peut-être la clé, comme à l'ouverture. Illisibles pour l'instant : à refaire.
    if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID' || (e.details as { keyFileUnreadable?: unknown } | undefined)?.keyFileUnreadable) throw e;
    damaged = e;
  }
  if (secret.recovery) return openWithRecoverySecret(directory, dbPath, file?.recovery?.workspaceId ?? '', secret.recovery).key;
  const renewal = readRenewKeyFile(directory);
  const pending = renewal && renewal.keyId !== file?.keyId ? renewal : null;
  const renewed = pending && renewalKey(pending, keys, dbPath, secret.password);
  if (renewed) return renewed.key;
  if (file) {
    const { key } = resolveWorkspaceKey(file, keys, directory, secret.password);
    if (pending && keyOpensDatabase(dbPath, key) === 'no') throw renewalInterruptedError(directory, secret.password !== undefined, true);
    return key;
  }
  const kept = keys.candidates().find((c) => keyOpensDatabase(dbPath, c.key) === 'yes');
  if (kept) return kept.key;
  if (damaged) throw new PosError(damaged.code, damaged.message, { ...(damaged.details as object), restore: true });
  throw new PosError('WORKSPACE_INVALID', 'Le fichier de clé de l’Espace de travail (project-os-key.json) manque aussi, et ce poste ne garde pas la clé : ses données ne peuvent pas être lues ici. Remettez ce fichier dans le dossier, ou utilisez « Restaurer une sauvegarde… ».', { directory, restore: true });
}

/**
 * Refait le fichier d'identité d'après la base. `hold` prend le verrou de l'espace : il est rendu avant de revenir, l'ouverture le reprend.
 * Rend faux, sans rien écrire, si le fichier se lit (remis entre-temps).
 */
export function rebuildManifest(directory: string, keys: StationKeyStore, secret: { password?: string; recovery?: RecoverySecret }, hold: () => WorkspaceLock): boolean {
  try {
    readManifestOrOffer(directory);
    return false;
  } catch (e) {
    if (!PosError.is(e) || (e.details as { rebuild?: unknown } | undefined)?.rebuild !== true) throw e;
  }
  const paths = workspacePaths(directory);
  const key = databaseKey(directory, paths.db, keys, secret);
  const lock = hold();
  try {
    const { id, created_at: createdAt, format_version: version } = databaseIdentity(directory, paths.db, key);
    const formatVersion = Number(version ?? WORKSPACE_FORMAT_VERSION);
    if (!id || !createdAt || !Number.isInteger(formatVersion) || formatVersion < 1) throw new PosError('WORKSPACE_INVALID', DAMAGED_DATABASE_MESSAGE, { directory, restore: true, salvage: true });
    if (formatVersion > WORKSPACE_FORMAT_VERSION) throw tooNewError(formatVersion);
    const manifest: WorkspaceManifest = { format: WORKSPACE_FORMAT, formatVersion, id, createdAt };
    writeFileAtomic(paths.manifest, JSON.stringify(manifest, null, 2), { failure: `Le fichier « ${MANIFEST_FILE} » n’a pas pu être refait : vos données n’ont pas été modifiées.` });
    chmodSync(paths.manifest, 0o600);
    return true;
  } finally {
    // Verrou d'un autre poste repris pour cela : remis tel quel, l'ouverture qui suit le reprend à son tour.
    if (lock.takenOver) lock.restoreTakenOver();
    else lock.release();
  }
}

function databaseIdentity(directory: string, dbPath: string, key: Uint8Array): Record<string, string | undefined> {
  let db: SqliteDb | null = null;
  try {
    db = new SqliteDb(dbPath, { key });
    const check = db.get<{ quick_check: string }>('PRAGMA quick_check')?.quick_check;
    if (check !== 'ok') throw new Error(check ?? 'contrôle impossible');
    return Object.fromEntries(db.all<{ key: string; value: string }>('SELECT key, value FROM workspace_meta').map((r) => [r.key, r.value]));
  } catch (e) {
    throw new PosError('WORKSPACE_INVALID', DAMAGED_DATABASE_MESSAGE, { directory, restore: true, salvage: true, message: e instanceof Error ? e.message : String(e) });
  } finally {
    db?.close();
  }
}

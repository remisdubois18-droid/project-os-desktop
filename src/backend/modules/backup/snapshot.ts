/**
 * Copie figée de la base ouverte : ce qui la lit longtemps (sauvegarde, export de toutes les données) la voit telle qu'elle était à un
 * seul instant, pendant que la personne continue de travailler. Une grosse base est copiée par un programme à part (D-1120).
 */
import { rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DB_ENTRY } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import { ApartUnavailable, runApart, worthApart, type ApartRun } from '../../db/apart';
import { dbStamp, type Db, type HeldKey } from '../../db/sqlite';
import { workspacePaths } from '../../workspace/layout';
import type { FolderBackup } from '../../workspace/project-folders';
import { cancelledError, runAsync, type RunControl } from './operation';
import { FREE_SPACE_MARGIN_BYTES, freeSpace } from './room';

/** Base à copier. `isClosed` : l'Espace de travail a été fermé, plus rien n'est à lire. */
export interface SnapshotSource {
  db: Db;
  directory: string;
  isClosed?: (() => boolean) | undefined;
}

/** Rend `work`, ou l'annulation dès qu'elle est demandée ou que l'Espace de travail est fermé. */
export async function unlessAborted<T>(work: Promise<T>, signal: AbortSignal | undefined, isClosed: () => boolean): Promise<T> {
  work.catch(() => undefined);
  let timer: NodeJS.Timeout | undefined;
  const stopped = new Promise<never>((_, fail) => {
    const check = () => (signal?.aborted || isClosed() ? fail(cancelledError()) : undefined);
    check();
    timer = setInterval(check, STOP_CHECK_MS);
  });
  try {
    return await Promise.race([work, stopped]);
  } finally {
    clearInterval(timer);
  }
}
/** Un dossier muet retient son appel jusqu'à trente secondes : l'arrêt demandé est vu bien avant. */
const STOP_CHECK_MS = 100;

/** Copie de la base telle quelle, dans le dossier de travail, le temps de la compacter. */
const RAW_DB_NAME = 'base-copiee.sqlite';
/** Une base sans cesse modifiée finit par être prise sur place, comme avant. */
const COPY_TRIES = 3;

/** Copie encore tenue (antivirus) : elle part avec le dossier de travail. */
function dropCopy(raw: string): void {
  try {
    rmSync(raw, { force: true });
  } catch {
    /* voir ci-dessus */
  }
}

/** Travail mené par le programme à part : `false` s'il n'a pas pu répondre. Une annulation, ou l'espace fermé, l'arrête. */
export function* apart(start: () => ApartRun, input: Pick<SnapshotSource, 'isClosed'>, ctl?: RunControl): Generator<unknown, boolean> {
  const run = start();
  try {
    yield unlessAborted(run.done, ctl?.signal, input.isClosed ?? (() => false)).finally(() => run.stop());
    return true;
  } catch (e) {
    if (e instanceof ApartUnavailable) return false;
    throw e;
  }
}

/** Relevé des dossiers de projet de la sauvegarde en cours, `null` si aucun projet n'a son dossier ; `retake` : le même, refait. */
export interface TakenFolders {
  now: FolderBackup | null;
  retake: () => Promise<FolderBackup> | null;
}

/** Attente entre deux regards sur une opération en plusieurs étapes, qui tient la base. */
const BATCH_WAIT_MS = 100;

/**
 * Après une attente : l'instantané redevient possible, hors de toute opération en plusieurs étapes, et le relevé des dossiers de projet est
 * refait si la base ne le décrit plus. Sans cela, une version enregistrée pendant la copie partirait avec une copie de travail plus ancienne.
 */
export function* settled(input: SnapshotSource, folders: TakenFolders, ctl?: RunControl): Generator<unknown, void> {
  for (;;) {
    if (input.isClosed?.() || ctl?.signal?.aborted) throw cancelledError();
    if (input.db.inTransaction) yield new Promise((done) => setTimeout(done, BATCH_WAIT_MS));
    else if (folders.now?.current()) return;
    else {
      folders.now?.dispose();
      // Un projet rangé dans son dossier pendant l'attente se relève aussi ; sans aucun dossier, il n'y a rien à attendre.
      folders.now = null;
      const again = folders.retake();
      if (again === null) return;
      yield unlessAborted(again, ctl?.signal, input.isClosed ?? (() => false));
    }
  }
}

/**
 * Copie du fichier de la base faite par le programme à part, si rien n'a été écrit pendant ce temps ; `null` : à prendre sur place. Hors
 * transaction, en journal classique, ce fichier est complet à lui seul. Le code qui suit s'exécute dans le même pas que le dernier contrôle.
 */
export function* copiedApart(input: SnapshotSource, tmp: string, folders: TakenFolders, ctl?: RunControl): Generator<unknown, string | null> {
  const source = workspacePaths(input.directory).db;
  const raw = join(tmp, RAW_DB_NAME);
  const state = () => (input.db.inTransaction ? null : `${dbStamp(input.db)}:${input.db.get<{ schema_version: number }>('PRAGMA schema_version')?.schema_version}`);
  let waited = false;
  for (let attempt = 0; attempt < COPY_TRIES && worthApart(source); attempt++) {
    if (waited) yield* settled(input, folders, ctl);
    // La copie, la base compactée et l'archive tiennent ensemble dans ce dossier un moment : sans cette place, comme avant.
    const free = freeSpace(tmp);
    if (free === null || free < 3 * statSync(source).size + FREE_SPACE_MARGIN_BYTES) return null;
    const before = state();
    if (before === null) return null;
    waited = true;
    try {
      if (!(yield* apart(() => runApart({ kind: 'copy', source, target: raw }), input, ctl))) break;
    } catch (e) {
      if (PosError.is(e)) throw e;
      break; // copie refusée par le système : l'instantané sur place dira pourquoi, s'il l'est aussi
    }
    if (input.isClosed?.()) throw cancelledError();
    if (state() === before) return raw;
    dropCopy(raw);
  }
  dropCopy(raw);
  if (waited) yield* settled(input, folders, ctl);
  return null;
}

/** Base compactée depuis la copie, par le programme à part, sinon sur place. */
export function* compactedApart(raw: string, snapshot: string, held: HeldKey, input: SnapshotSource, ctl?: RunControl): Generator<unknown, void> {
  if (!(yield* apart(() => held.give((key) => runApart({ kind: 'compact', source: raw, target: snapshot, key })), input, ctl))) {
    rmSync(snapshot, { force: true });
    const db = held.open(raw, { readOnly: true });
    try {
      db.run('VACUUM INTO ?', snapshot);
    } finally {
      db.close();
    }
  }
  dropCopy(raw);
}

/**
 * Copie figée de la base, posée dans `tmp`. `atOnce` s'exécute dans le même pas que la copie : ce qu'il relève (fichiers, heure) décrit le
 * même instant qu'elle. La copie est chiffrée comme la base ; elle est ouverte en lecture seule, et à fermer avant de retirer `tmp`.
 */
export async function frozenCopy<T>(source: SnapshotSource, tmp: string, atOnce: (frozen: Db) => T, ctl?: RunControl): Promise<{ db: Db; seen: T }> {
  const alone: TakenFolders = { now: null, retake: () => null };
  const steps = function* (): Generator<unknown, { db: Db; seen: T }> {
    yield* settled(source, alone, ctl);
    const copied = yield* copiedApart(source, tmp, alone, ctl);
    const path = copied ?? join(tmp, DB_ENTRY);
    if (copied === null) source.db.run('VACUUM INTO ?', path);
    const db = source.db.holdKey().open(path, { readOnly: true });
    try {
      return { db, seen: atOnce(db) };
    } catch (e) {
      db.close();
      throw e;
    }
  };
  return runAsync(steps(), ctl);
}

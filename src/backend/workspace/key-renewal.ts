/**
 * Renouvellement de la clé des données d'un espace (D-396, constat SEC-N09 de l'audit du 2026-12-16).
 *
 * Changer le mot de passe ne réécrit que l'enveloppe de la clé (`rewrapKeyFile`) : la clé des données reste la même, et
 * une ancienne copie du fichier de clé, ouverte par l'ancien mot de passe, lit encore la base actuelle. L'option
 * « renouveler aussi la clé » tire une clé neuve (nouvel identifiant), réécrit la base avec elle, puis remplace le fichier
 * de clé, sa copie de secours (D-385) et la clé gardée sur ce poste. Une copie ancienne du dossier ou une ancienne
 * sauvegarde reste ouvrable avec l'ancien mot de passe : elle contient l'ancienne base.
 *
 * Écriture sûre, jamais en place : à tout instant l'une des deux clés ouvre la base.
 * 1. Le fichier de clé neuf est écrit à part (`project-os-key.json.renouvellement`, chiffré par le nouveau mot de passe), avec
 *    la clé de secours si l'espace en a une ; la clé neuve est gardée sur le poste comme l'ancienne (écrite si « Se souvenir
 *    sur ce poste », sinon en mémoire).
 * 2. La base est copiée à côté (`workspace.sqlite.renouvellement`), la copie est rechiffrée avec la clé neuve, contrôlée et
 *    mise sur disque. La clé des projets et celle de chaque dossier de projet sont renouvelées dans cette copie (D-506) : la bascule change
 *    tout, ou rien.
 * 3. Bascule : la copie remplace la base par un renommage (`SqliteDb.replaceFile`). Avant, la base et le fichier de clé
 *    sont les anciens ; après, la base s'ouvre par le fichier de clé neuf.
 * 4. Le fichier de clé et sa copie de secours prennent le contenu neuf ; le fichier à part et l'ancienne clé du poste sont
 *    retirés.
 * Un arrêt avant 3 laisse l'espace tel qu'avant (restes retirés à la prochaine ouverture) ; après 3, la prochaine ouverture
 * trouve que l'ancien fichier de clé n'ouvre plus la base et termine le renouvellement avec le fichier à part (clé gardée
 * sur le poste, ou nouveau mot de passe), voir `manager.ts`.
 */
import { randomBytes } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, fsyncSync, openSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { DB_KEY_BYTES, SqliteDb } from '../db/sqlite';
import { isDiskFull } from '../util/errors';
import { KEY_FILE, openKeyFile, parseKeyFile, sealKeyFile, withRecovery, writeKeyFile, type RecoveryBlock, type StationKeyStore, type WorkspaceKeyFile } from './keys';
import { projectKeysOf } from './project-keys';

/** Fichier de clé neuf d'un renouvellement en cours, dans le dossier de l'espace. */
export const RENEW_KEY_FILE = `${KEY_FILE}.renouvellement`;
/** Suffixe de la copie rechiffrée de la base pendant un renouvellement. */
export const RENEW_DB_SUFFIX = '.renouvellement';

/** Retire la copie rechiffrée laissée par un renouvellement interrompu avant la bascule. */
export function removeRenewalCopy(dbPath: string): void {
  for (const f of [`${dbPath}${RENEW_DB_SUFFIX}`, `${dbPath}${RENEW_DB_SUFFIX}-journal`]) rmSync(f, { force: true });
}

/** Fichier de clé d'un renouvellement en cours ou interrompu ; `null` s'il est absent ou illisible (jamais modifié ici). */
export function readRenewKeyFile(directory: string): WorkspaceKeyFile | null {
  const path = join(directory, RENEW_KEY_FILE);
  if (!existsSync(path)) return null;
  try {
    return parseKeyFile(readFileSync(path), directory);
  } catch {
    return null;
  }
}

/** Retire le fichier de clé d'un renouvellement. */
export function removeRenewKeyFile(directory: string): void {
  rmSync(join(directory, RENEW_KEY_FILE), { force: true });
}

/** Oublie la clé `keyId` sur ce poste (écrite et en mémoire), sans jamais faire échouer l'appelant. */
export function forgetStationKey(keys: StationKeyStore, keyId: string): void {
  keys.release(keyId);
  try {
    keys.delete(keyId);
  } catch {
    /* fichier des clés du poste illisible : rien n'y est écrit (il n'est jamais lu comme vide) */
  }
}

/**
 * La clé `key` ouvre-t-elle la base `dbPath` (lecture seule, rien n'est écrit) ? `no` seulement quand SQLite répond que
 * ce n'est pas une base pour cette clé (`SQLITE_NOTADB`) ; `unknown` pour tout autre refus (fichier retenu, accès) : on
 * n'en déduit rien.
 */
export function keyOpensDatabase(dbPath: string, key: Uint8Array): 'yes' | 'no' | 'unknown' {
  let probe: SqliteDb | null = null;
  try {
    probe = new SqliteDb(dbPath, { readOnly: true, key });
    return 'yes';
  } catch (e) {
    return (e as { code?: unknown }).code === 'SQLITE_NOTADB' ? 'no' : 'unknown';
  } finally {
    try {
      probe?.close();
    } catch {
      /* déjà fermée */
    }
  }
}

/**
 * Clé du fichier `renewal` d'un renouvellement interrompu, si elle ouvre la base : gardée sur ce poste, sinon ouverte par
 * `password` (`keep` : à garder une fois la base ouverte, comme une clé ouverte par mot de passe). `null` sinon.
 */
export function renewalKey(renewal: WorkspaceKeyFile, keys: StationKeyStore, dbPath: string, password: string | undefined): { key: Uint8Array; keep: boolean } | null {
  let kept: Uint8Array | null = null;
  try {
    kept = keys.get(renewal.keyId)?.key ?? null;
  } catch {
    kept = null;
  }
  if (kept && keyOpensDatabase(dbPath, kept) === 'yes') return { key: kept, keep: false };
  const opened = password === undefined ? null : openKeyFile(renewal, password);
  if (opened && keyOpensDatabase(dbPath, opened) === 'yes') return { key: opened, keep: true };
  return null;
}

/**
 * Ouverture refusée : un renouvellement de clé a été interrompu et ni la clé du poste ni le mot de passe saisi n'ouvrent la
 * base. `switched` : la base a basculé (l'ancien fichier de clé ne l'ouvre plus), seul le nouveau mot de passe convient ;
 * sinon on ne sait pas si la bascule a eu lieu : l'un ou l'autre mot de passe.
 */
export const renewalInterruptedError = (directory: string, wrongPassword: boolean, switched: boolean) =>
  new PosError(
    'WORKSPACE_KEY_NEEDED',
    switched
      ? 'Le renouvellement de la clé de cet Espace de travail a été interrompu (arrêt du poste ou de l’application) : saisissez le nouveau mot de passe, celui choisi lors du renouvellement, pour le terminer.'
      : 'Un changement du mot de passe de cet Espace de travail, avec renouvellement de la clé, a été interrompu (arrêt du poste ou de l’application) : saisissez le nouveau mot de passe ; s’il est refusé, l’ancien.',
    { directory, wrongPassword, passwordSet: true, renewalInterrupted: true },
  );

/** Renouvellement interrompu avant la bascule, reconnu au nouveau mot de passe : il n'a pas eu lieu, l'ancien reste valable. */
export const renewalAbandonedError = (directory: string) =>
  new PosError(
    'WORKSPACE_KEY_NEEDED',
    'Le changement du mot de passe de cet Espace de travail a été interrompu avant d’être enregistré : il n’a pas eu lieu. Saisissez l’ancien mot de passe, puis changez-le de nouveau si vous le souhaitez.',
    { directory, wrongPassword: false, passwordSet: true, renewalAbandoned: true },
  );

/** Met la copie `path` sur disque. */
function syncFile(path: string): void {
  const fd = openSync(path, 'r+');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

export interface RenewalInput {
  /** Connexion de la session ouverte sur la base de l'espace (hors transaction). */
  db: SqliteDb;
  directory: string;
  /** Fichier de clé actuel, qui ouvre la base avec `oldKey`. */
  oldFile: WorkspaceKeyFile;
  oldKey: Uint8Array;
  /** Vrai si la clé actuelle est écrite sur ce poste (« Se souvenir sur ce poste ») : la clé neuve l'est aussi. */
  remembered: boolean;
  /** Nouveau mot de passe (règle déjà contrôlée par l'appelant et par `sealKeyFile`). */
  password: string;
  /** Referme la clé de secours de l'espace sur la clé neuve, d'après sa base : la feuille reste valable. `null` : pas de clé de secours. */
  sealRecovery: ((key: Uint8Array, keyId: string) => RecoveryBlock) | null;
  keys: StationKeyStore;
  now: string;
  /** Refuse (exception) si l'espace a été repris ailleurs : appelé avant la première écriture, puis juste avant la bascule (V-02). */
  requireOwned: () => void;
  /** Un mot de passe que la personne connaît ouvre l'espace : le refus faute de place peut lui dire qu'il reste le bon. */
  passwordKnown?: boolean;
}

/**
 * Renouvelle la clé des données de l'espace ouvert (voir l'en-tête). Rend le fichier de clé neuf. Une erreur avant la
 * bascule laisse l'espace tel qu'avant (restes retirés), y compris quand un autre poste reprend l'espace pendant la copie de
 * la base (`requireOwned`) ; une erreur après la bascule (fichier de clé non réécrit) rend
 * `INTERNAL` en le disant : la prochaine ouverture termine le renouvellement.
 */
export function renewWorkspaceKey(input: RenewalInput): WorkspaceKeyFile {
  const { db, directory, oldFile, oldKey, keys } = input;
  if (db.inTransaction) throw new PosError('CONFLICT', 'Une modification est en cours d’enregistrement : réessayez dans un instant. Rien n’a été changé.');
  const projectKeys = projectKeysOf(db);
  projectKeys?.beforeRenewal();
  const dbPath = db.path;
  const temp = `${dbPath}${RENEW_DB_SUFFIX}`;
  const key = randomBytes(DB_KEY_BYTES);
  const sealed = sealKeyFile(key, input.password, input.now);
  const file = withRecovery(sealed, input.sealRecovery ? input.sealRecovery(key, sealed.keyId) : null);
  // Après le calcul du fichier neuf, qui dure : rien n'est encore écrit ni retiré.
  input.requireOwned();
  // Restes d'un essai abandonné avant sa bascule : la base s'ouvre avec la clé actuelle, ils ne servent plus.
  const stale = readRenewKeyFile(directory);
  if (stale && stale.keyId !== oldFile.keyId) forgetStationKey(keys, stale.keyId);
  removeRenewKeyFile(directory);
  removeRenewalCopy(dbPath);

  const abandon = () => {
    forgetStationKey(keys, file.keyId);
    // Le poste qui a repris l'espace renouvelle peut-être la clé à son tour : ses fichiers, aux mêmes noms, ne sont pas à nous.
    const present = readRenewKeyFile(directory);
    if (present && present.keyId !== file.keyId) return;
    removeRenewalCopy(dbPath);
    removeRenewKeyFile(directory);
  };
  try {
    // 1. Fichier de clé neuf à part, clé neuve gardée comme l'ancienne.
    writeKeyFile(directory, file, RENEW_KEY_FILE);
    if (input.remembered) keys.set(file.keyId, key);
    else keys.hold(file.keyId, key);
    // 2. Copie de la base (aucune transaction ouverte, journal classique : le fichier est complet), rechiffrée, contrôlée.
    copyFileSync(dbPath, temp);
    const copy = new SqliteDb(temp, { key: oldKey });
    try {
      copy.rekey(key);
      projectKeys?.renewIn(copy);
    } finally {
      copy.close();
    }
    const check = new SqliteDb(temp, { key });
    try {
      if (check.get<{ quick_check: string }>('PRAGMA quick_check')?.quick_check !== 'ok') throw new Error('Copie rechiffrée invalide.');
      const id = (s: { get<T>(sql: string): T | undefined }) => s.get<{ value: string }>("SELECT value FROM workspace_meta WHERE key = 'id'")?.value;
      if (id(check) !== id(db)) throw new Error('Copie rechiffrée d’un autre Espace de travail.');
    } finally {
      check.close();
    }
    if (keyOpensDatabase(temp, oldKey) !== 'no') throw new Error('La copie s’ouvre encore avec l’ancienne clé.');
    syncFile(temp);
    // La copie dure (toute la base) : un autre poste a pu reprendre l'espace et y écrire depuis.
    input.requireOwned();
  } catch (e) {
    abandon();
    throw notRenewed(e, input.passwordKnown);
  }
  // 3. Bascule. La copie a disparu : le renommage est fait, la base est chiffrée par la clé neuve, même si la connexion
  // n'a pas pu être rouverte ; elle est encore là : rien n'a changé.
  let reopenFailure: unknown = null;
  try {
    db.replaceFile(temp, key);
  } catch (e) {
    if (existsSync(temp)) {
      abandon();
      throw notRenewed(e, input.passwordKnown);
    }
    reopenFailure = e;
  }
  // 4. L'ancienne clé n'ouvre plus la base : elle est oubliée par ce poste d'abord (un arrêt ensuite ne peut plus la laisser
  // gardée), puis le fichier neuf devient le fichier de clé (et sa copie de secours), et le fichier à part est retiré.
  forgetStationKey(keys, oldFile.keyId);
  try {
    writeKeyFile(directory, file);
  } catch (e) {
    throw new PosError(
      'INTERNAL',
      `La clé de l’Espace de travail a été renouvelée, mais son fichier de clé n’a pas pu être réécrit. L’Espace de travail a été fermé : à sa prochaine ouverture, le nouveau mot de passe remettra ce fichier. Ne supprimez pas le fichier ${RENEW_KEY_FILE} du dossier de l’Espace de travail.`,
      { message: e instanceof Error ? e.message : String(e), keyRenewed: true, renewedKeyId: file.keyId },
    );
  }
  removeRenewKeyFile(directory);
  if (reopenFailure !== null) {
    throw new PosError('INTERNAL', 'La clé de l’Espace de travail a été renouvelée, mais la base n’a pas pu être rouverte. L’Espace de travail a été fermé : rouvrez-le avec le nouveau mot de passe.', {
      message: reopenFailure instanceof Error ? reopenFailure.message : String(reopenFailure),
      keyRenewed: true,
      renewedKeyId: file.keyId,
    });
  }
  return file;
}

/**
 * Disque plein pendant un changement de mot de passe : la cause, et ce que la personne craint, sont dits (D-1283). `null` : autre cause.
 * `known` : un mot de passe que la personne connaît ouvrait l'espace, et l'ouvre toujours.
 */
export function passwordKeptError(e: unknown, known: boolean): PosError | null {
  if (!isDiskFull(e)) return null;
  return new PosError('STORAGE', `Le disque est plein : le mot de passe n’a pas pu être enregistré. Rien n’a changé${known ? ' : votre mot de passe actuel reste le bon' : ''}. Libérez de la place, puis réessayez.`, { diskFull: true });
}

/** Échec avant la bascule : rien n'a changé. */
function notRenewed(e: unknown, known = false): PosError {
  const full = passwordKeptError(e, known);
  if (full) return full;
  if (PosError.is(e)) return e;
  return new PosError('INTERNAL', 'La clé de l’Espace de travail n’a pas pu être renouvelée : rien n’a été changé, ni la clé ni le mot de passe.', { message: e instanceof Error ? e.message : String(e) });
}

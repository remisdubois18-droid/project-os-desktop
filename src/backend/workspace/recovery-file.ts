/**
 * Clé de secours d'un espace : ce que gardent sa base et son fichier de clé (D-485 ; format : `docs/formats/WORKSPACE_KEY.md`).
 *
 * Le fichier de clé est en clair dans le dossier de l'espace : qui peut y écrire pourrait remplacer la partie publique par la sienne, et
 * l'application lui fermerait la clé de l'espace au prochain renouvellement. **La base chiffrée fait donc foi** : la partie publique y
 * est notée (`workspace_meta`), toute enveloppe est fermée d'après elle, et un fichier de clé qui en diffère est refusé
 * (`requireSameRecovery`), puis remis d'après elle à l'ouverture suivante (`reconcileRecovery`). Jamais l'inverse. La base garde aussi la
 * preuve de la feuille, absente du fichier de clé : une enveloppe fermée par quelqu'un d'autre ne s'ouvre pas avec la feuille.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { PosError } from '../../core/contracts/errors';
import { CONTENTS_KEY_META } from './contents-key';
import { DB_KEY_BYTES, SqliteDb, type Db } from '../db/sqlite';
import { keyOpensDatabase, readRenewKeyFile } from './key-renewal';
import { KEY_FORMAT, keyFileCopies, recoverySheetOf, unreadableKeyFileError, withRecovery, type RecoveryBlock, type WorkspaceKeyFile } from './keys';
import { PENDING_WRITES_KEY_META } from './pending-writes-key';
import { PROJECTS_KEY_META, tellProjectKeys } from './project-keys';
import { ProofSchema, PublicKeySchema, sealRecoveryEnvelope, type RecoverySecret } from './recovery-key';

/** Ligne de `workspace_meta` qui note la clé de secours de l'espace. */
export const RECOVERY_META = 'cle_de_secours';

/** Clé de secours (sa ligne porte la preuve), clé des projets, clé du carnet des écritures en attente, clé du magasin des contenus. */
const SECRET_META: ReadonlySet<unknown> = new Set([RECOVERY_META, PROJECTS_KEY_META, PENDING_WRITES_KEY_META, CONTENTS_KEY_META]);
/** Codes d'invitation d'une équipe, tant qu'ils servent (D-533). */
const SECRET_TABLES: ReadonlySet<string> = new Set(['team_self', 'team_invitations']);
/** Ligne `row` de la table `table` : porte-t-elle un secret de l'espace ? Jamais montrée, ni exportée. */
export const isSecretRow = (table: string, row: Record<string, unknown>): boolean =>
  SECRET_TABLES.has(table) || (table === 'workspace_meta' && SECRET_META.has(row.key));

const ReferenceSchema = z.strictObject({
  publicKey: PublicKeySchema,
  /** Preuve tirée des mots (`recovery-key.ts`) : dans la base chiffrée seulement, jamais dans le fichier de clé ni à l'écran. */
  proof: ProofSchema,
  createdAt: z.string().max(64),
  /** Dernière enveloppe fermée par l'application : pour quelle clé, quel espace, et son empreinte. */
  sealed: z.strictObject({ keyId: z.string().max(64), workspaceId: z.string().max(256), digest: z.string().max(64) }),
});
type StoredReference = z.infer<typeof ReferenceSchema>;
/** Ce qu'il faut pour fermer une enveloppe : la partie publique, la preuve et la date de la feuille. */
export type RecoveryReference = Pick<StoredReference, 'publicKey' | 'proof' | 'createdAt'>;

const digestOf = (block: RecoveryBlock): string => createHash('sha256').update(JSON.stringify([block.publicKey, block.createdAt, block.workspaceId, Object.entries(block.envelope).sort()])).digest('hex');

/** Ferme la clé de données pour la feuille `ref`. */
export function sealRecoveryFor(ref: RecoveryReference, key: Uint8Array, keyId: string, workspaceId: string): RecoveryBlock {
  return { publicKey: ref.publicKey, createdAt: ref.createdAt, workspaceId, envelope: sealRecoveryEnvelope(ref, key, { format: KEY_FORMAT, workspaceId, keyId }) };
}

/** Clé de secours notée dans la base ; `null` si l'espace n'en a pas. */
export function recoveryReference(db: Db): StoredReference | null {
  const row = db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', RECOVERY_META);
  return row ? ReferenceSchema.parse(JSON.parse(row.value)) : null;
}

/**
 * Note dans la base la clé de secours `sheet` écrite dans `file` (`null` : plus aucune), et referme pour elle la clé de chaque dossier de
 * projet. À appeler dans une transaction.
 */
export function storeRecoveryReference(db: Db, sheet: RecoveryReference | null, file: WorkspaceKeyFile): void {
  if (!sheet || !file.recovery) {
    db.run('DELETE FROM workspace_meta WHERE key = ?', RECOVERY_META);
    tellProjectKeys(db, null);
    return;
  }
  const { publicKey, proof, createdAt } = sheet;
  const ref: StoredReference = { publicKey, proof, createdAt, sealed: { keyId: file.keyId, workspaceId: file.recovery.workspaceId, digest: digestOf(file.recovery) } };
  db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', RECOVERY_META, JSON.stringify(ref));
  tellProjectKeys(db, sheet);
}

/**
 * Le fichier de clé dit-il la même chose que la base ? `stale` : la partie publique est la bonne, mais l'enveloppe a été fermée pour une
 * autre clé (renouvellement terminé à l'ouverture) ou un autre espace (copie restaurée sous une nouvelle identité). `different` : clé de
 * secours remplacée, retirée, ajoutée ou abîmée hors de l'application.
 */
function compare(file: WorkspaceKeyFile, ref: StoredReference | null, workspaceId: string): 'same' | 'stale' | 'different' {
  if (!ref || !file.recovery) return !ref && !file.recovery ? 'same' : 'different';
  if (file.recovery.publicKey !== ref.publicKey || file.recovery.createdAt !== ref.createdAt) return 'different';
  if (ref.sealed.keyId !== file.keyId || ref.sealed.workspaceId !== workspaceId) return 'stale';
  return ref.sealed.digest === digestOf(file.recovery) ? 'same' : 'different';
}

/**
 * Refuse un geste sur la clé quand le fichier de clé ne porte pas la clé de secours notée dans la base : rien n'est changé. Une enveloppe
 * seulement périmée ne gêne pas : elle est refermée d'après la base, au renouvellement ou à l'ouverture suivante.
 */
export function requireSameRecovery(db: Db, file: WorkspaceKeyFile, workspaceId: string): void {
  if (compare(file, recoveryReference(db), workspaceId) !== 'different') return;
  throw new PosError(
    'CONFLICT',
    'La clé de secours inscrite dans le fichier de clé n’est pas celle de cet Espace de travail. Le fichier a été modifié hors de l’application. Rien n’a été changé. Fermez puis rouvrez l’Espace de travail : la bonne clé de secours sera remise.',
    { recoveryDiffers: true },
  );
}

export interface ReconciledRecovery {
  file: WorkspaceKeyFile;
  /** Clé de secours de la base, celle que porte `file`. */
  sheet: RecoveryReference | null;
  changed: boolean;
  differed: boolean;
}

/**
 * À l'ouverture, base déjà ouverte avec `key` : fichier de clé dont la clé de secours est celle de la base, refermée si besoin.
 * `differed` : elle avait été modifiée hors de l'application (ou l'arrêt a coupé son enregistrement), à dire à la personne.
 */
export function reconcileRecovery(db: Db, file: WorkspaceKeyFile, key: Uint8Array, workspaceId: string): ReconciledRecovery {
  const ref = recoveryReference(db);
  const state = compare(file, ref, workspaceId);
  if (state === 'same') return { file, sheet: ref, changed: false, differed: false };
  return { sheet: ref, file: withRecovery(file, ref && sealRecoveryFor(ref, key, file.keyId, workspaceId)), changed: true, differed: state === 'different' };
}

/* ------------------------------------------------------------------ ouverture par la feuille */

/** La base ouverte par `key` (lecture seule) note-t-elle la même feuille, fermée pour le même espace que `block` ? */
function databaseSealedFor(dbPath: string, key: Uint8Array, block: RecoveryBlock): boolean {
  let db: SqliteDb | null = null;
  try {
    db = new SqliteDb(dbPath, { readOnly: true, key });
    const ref = recoveryReference(db);
    return ref?.publicKey === block.publicKey && ref.sealed.workspaceId === block.workspaceId;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export interface RecoveredKey {
  file: WorkspaceKeyFile;
  key: Uint8Array;
  /** Fichier de clé d'un renouvellement interrompu après sa bascule : il devient le fichier de clé ; clé qu'il remplace. */
  replacedKeyId: string | null;
}

export const recoveryRefusedError = (directory: string, state: 'none' | 'wrong') =>
  new PosError(
    'WORKSPACE_KEY_NEEDED',
    state === 'none'
      ? 'Cet Espace de travail n’a pas de clé de secours. Ouvrez-le avec son mot de passe, ou restaurez une sauvegarde.'
      : 'Cette clé de secours n’ouvre pas cet Espace de travail. Vérifiez le nom et le repère écrits sur la feuille : elle vient peut-être d’un autre Espace de travail, ou une autre feuille l’a remplacée.',
    { directory, passwordSet: true, wrongPassword: false, wrongRecovery: state === 'wrong', noRecovery: state === 'none' },
  );

/** Base retenue un instant : on ne peut pas dire si la feuille convient. Jamais compté comme un essai manqué. */
const heldDatabaseError = (directory: string) =>
  new PosError(
    'WORKSPACE_INVALID',
    'La base de l’Espace de travail ne peut pas être lue pour l’instant (accès refusé ou fichier retenu par un antivirus) : rien n’a été modifié. Gardez votre feuille et réessayez dans un instant.',
    { directory },
  );

/**
 * Clé de données ouverte par la feuille `secret`, essayée en lecture seule sur la base : rien n'est écrit, ni sur ce poste ni dans
 * l'espace. Le fichier de clé, sa copie de secours et le fichier d'un renouvellement interrompu sont essayés tour à tour : un seul
 * exemplaire intact suffit. Aucun ne convient : `WORKSPACE_KEY_NEEDED`.
 */
export function openWithRecoverySecret(directory: string, dbPath: string, workspaceId: string, secret: RecoverySecret): RecoveredKey {
  const { main, copy } = keyFileCopies(directory, true);
  const renewal = readRenewKeyFile(directory);
  const mainFile = main.state === 'ok' ? main.file : copy?.state === 'ok' ? copy.file : null;
  const unreadable = main.state === 'unreadable' || (!mainFile && copy?.state === 'unreadable');
  const candidates: { file: WorkspaceKeyFile; replacedKeyId: string | null }[] = [];
  if (main.state === 'ok') candidates.push({ file: main.file, replacedKeyId: null });
  // Même clé dans les deux exemplaires : le reste (mot de passe) est pris au fichier, seule la clé de secours vient de la copie.
  if (copy?.state === 'ok') candidates.push({ file: main.state === 'ok' && main.file.keyId === copy.file.keyId ? withRecovery(main.file, copy.file.recovery ?? null) : copy.file, replacedKeyId: null });
  // Fichier de clé illisible pour l'instant : le renouvellement n'est pas adopté, il ne pourrait pas être écrit à sa place.
  if (renewal && !unreadable && renewal.keyId !== mainFile?.keyId) candidates.push({ file: renewal, replacedKeyId: mainFile?.keyId ?? null });
  let undecided: RecoveredKey | null = null;
  let heldDatabase = false;
  for (const c of candidates) {
    const block = c.file.recovery;
    const key = block && secret.open(block.envelope, { format: KEY_FORMAT, workspaceId: block.workspaceId, keyId: c.file.keyId });
    if (!key || key.length !== DB_KEY_BYTES) continue;
    const opens = keyOpensDatabase(dbPath, key);
    // Enveloppe d'un autre espace : admise seulement si la base dit elle-même qu'elle en est la copie (restaurée sous une nouvelle identité).
    if (block.workspaceId !== workspaceId && !(opens === 'yes' && databaseSealedFor(dbPath, key, block))) {
      heldDatabase ||= opens === 'unknown';
      continue;
    }
    if (opens === 'yes') return { ...c, key };
    // La feuille est la bonne : base retenue ou abîmée, l'ouverture elle-même le dira.
    undecided ??= { ...c, key };
  }
  // Fichier de clé illisible pour l'instant : c'est lui, peut-être, qui porte la bonne clé. Rien n'est conclu, ni verrou pris.
  if (undecided && !unreadable) return undecided;
  if (unreadable || copy?.state === 'unreadable') throw unreadableKeyFileError(directory);
  if (heldDatabase) throw heldDatabaseError(directory);
  if (!mainFile && main.state === 'damaged') throw main.error;
  throw recoveryRefusedError(directory, candidates.some((c) => recoverySheetOf(c.file)) ? 'wrong' : 'none');
}

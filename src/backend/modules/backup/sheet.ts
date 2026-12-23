/**
 * Clé de secours imprimée et sauvegardes (D-485, question 6 ; D-501 ; format : `docs/formats/POSENC.md`).
 *
 * Une sauvegarde chiffrée d'un espace qui a une clé de secours porte dans son en-tête une enveloppe de plus : la clé du fichier, fermée
 * pour la feuille. Le mot de passe ouvre toujours la sauvegarde ; la feuille l'ouvre aussi. La feuille est lue dans la base sauvegardée,
 * qui fait foi (D-489), jamais dans le fichier de clé. Une enveloppe ne s'ajoute pas après coup : une sauvegarde déjà faite ne s'ouvre
 * qu'avec son mot de passe, et une feuille refaite n'ouvre pas les sauvegardes d'avant.
 */
import { z } from 'zod';
import { PosError } from '../../../core/contracts/errors';
import type { RecoverySheet } from '../../../core/domain/recovery-key';
import { KEY_FORMAT, readKeyFile, writeKeyFile, type WorkspaceKeyFile } from '../../workspace/keys';
import { workspacePaths } from '../../workspace/layout';
import { SqliteDb, type Db } from '../../db/sqlite';
import { openWithRecoverySecret, reconcileRecovery, recoveryReference, type RecoveryReference } from '../../workspace/recovery-file';
import { PublicKeySchema, RecoveryEnvelopeSchema, recoveryMark, sealRecoveryEnvelope, type EnvelopeContext, type RecoverySecret } from '../../workspace/recovery-key';

/** Format inscrit dans l'enveloppe : celle d'un fichier de clé ou d'un dossier de projet ne s'ouvre pas à sa place. */
const ENVELOPE_FORMAT = 'project-os/encrypted:posbackup';
const FILE_KEY_BYTES = 32;

/** Champs inconnus laissés de côté : une version suivante peut en ajouter. */
const SheetBlockSchema = z.object({
  publicKey: PublicKeySchema,
  createdAt: z.iso.datetime().max(64),
  workspaceId: z.string().min(1).max(256),
  envelope: RecoveryEnvelopeSchema,
});
/** Bloc `recovery` de l'en-tête d'une sauvegarde. */
export type SheetBlock = z.infer<typeof SheetBlockSchema>;

/** Feuille d'un espace, telle que sa base la note, et l'espace qu'elle ouvre. */
export interface BackupSheet {
  reference: RecoveryReference;
  workspaceId: string;
}

/**
 * Clé de secours notée dans la base sauvegardée ; `null` : aucune. Une note que cette version ne sait pas lire n'empêche jamais une
 * sauvegarde : elle se fait sans enveloppe, et s'ouvre avec son mot de passe.
 */
export function sheetOfDatabase(db: Db, workspaceId: string | undefined): BackupSheet | null {
  try {
    const reference = recoveryReference(db);
    return reference && workspaceId ? { reference, workspaceId } : null;
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError) return null;
    throw e;
  }
}

/** L'enveloppe est liée au fichier par son sel, tiré au hasard pour chacun et dont dépend la clé qu'elle enferme. */
const contextOf = (workspaceId: string, salt: string): EnvelopeContext => ({ format: ENVELOPE_FORMAT, workspaceId, keyId: salt });

/** Ferme la clé `key` du fichier de sel `salt` pour la feuille. */
export function sealFileKey({ reference, workspaceId }: BackupSheet, key: Uint8Array, salt: string): SheetBlock {
  return { publicKey: reference.publicKey, createdAt: reference.createdAt, workspaceId, envelope: sealRecoveryEnvelope(reference, key, contextOf(workspaceId, salt)) };
}

/** Bloc lu dans une en-tête ; absent s'il n'est pas reconnu : le mot de passe ouvre le fichier sans lui. */
export function readSheetBlock(raw: unknown): SheetBlock | undefined {
  const parsed = SheetBlockSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

/** Repère et date de la feuille qui ouvre la sauvegarde, à dire avant de demander les mots ; `null` : son mot de passe seul l'ouvre. */
export const sheetOfBlock = (block: SheetBlock | undefined): RecoverySheet | null => (block ? { mark: recoveryMark(block.publicKey), createdAt: block.createdAt } : null);

/** Clé du fichier ouverte par la feuille `secret`. Refus : `VALIDATION`, qui dit laquelle il faut. */
export function openFileKey(secret: RecoverySecret, block: SheetBlock | undefined, salt: string, automatic: boolean): Buffer {
  if (!block) {
    throw new PosError(
      'VALIDATION',
      automatic
        ? 'Aucune clé de secours n’ouvre cette copie automatique : elle ne s’ouvre que sur le poste qui l’a faite.'
        : 'Aucune clé de secours n’ouvre cette sauvegarde : elle ne s’ouvre qu’avec son mot de passe.',
      { sheetRefused: 'none' },
    );
  }
  if (block.publicKey !== secret.publicKey) {
    const sheet = sheetOfBlock(block);
    throw new PosError('VALIDATION', `Ces mots ne sont pas ceux de la bonne feuille : cette sauvegarde s’ouvre avec la feuille au repère ${sheet!.mark}. Une feuille refaite n’ouvre pas les sauvegardes d’avant.`, { sheetRefused: 'wrong', sheet });
  }
  const key = secret.open(block.envelope, contextOf(block.workspaceId, salt));
  if (key?.length !== FILE_KEY_BYTES) throw damagedForSheet('enveloppe de la clé de secours non reconnue');
  return key;
}

/** La feuille est la bonne, le fichier ne l'est plus. */
export const damagedForSheet = (detail: string) =>
  new PosError('VALIDATION', 'Ce fichier est abîmé ou a été modifié. Votre clé de secours n’est pas en cause : utilisez une autre copie du fichier.', { damaged: true, detail });

/**
 * Clé de la base ouverte par la feuille dans le fichier de clé de la sauvegarde : une copie automatique ne joint pas cette clé. `undefined`
 * si le fichier de clé n'est pas fermé pour cette feuille.
 */
export function databaseKeyBySheet(secret: RecoverySecret, file: WorkspaceKeyFile): Uint8Array | undefined {
  const block = file.recovery;
  return (block && secret.open(block.envelope, { format: KEY_FORMAT, workspaceId: block.workspaceId, keyId: file.keyId })) ?? undefined;
}

/**
 * Espace restauré avec la feuille : il doit s'ouvrir avec elle, puisque son mot de passe est oublié. Si le fichier de clé sauvegardé ne le
 * permet pas (modifié hors de l'application avant la sauvegarde), sa clé de secours est remise d'après la base, comme à une ouverture.
 */
export function ensureOpensWithSheet(directory: string, workspaceId: string, key: Uint8Array, secret: RecoverySecret): void {
  const file = readKeyFile(directory);
  if (!file) return;
  const dbPath = workspacePaths(directory).db;
  try {
    openWithRecoverySecret(directory, dbPath, workspaceId, secret);
  } catch (e) {
    if (!PosError.is(e) || e.code !== 'WORKSPACE_KEY_NEEDED') throw e;
    const db = new SqliteDb(dbPath, { readOnly: true, key });
    try {
      writeKeyFile(directory, reconcileRecovery(db, file, key, workspaceId).file);
    } finally {
      db.close();
    }
  }
}

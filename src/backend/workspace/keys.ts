/**
 * Clé de chiffrement d'un espace (constat SEC-01 de l'audit du 2026-12-11, décision D-315).
 *
 * Chaque espace a une **clé de données** de 256 bits, tirée au hasard à sa création, qui chiffre sa base
 * (`workspace.sqlite`, schéma SQLCipher 4 : `db/sqlite.ts`). Elle n'est jamais écrite en clair dans le dossier de l'espace.
 * Elle existe en deux exemplaires protégés :
 *
 * 1. **Sur le poste** (`StationKeyStore`, fichier `workspace-keys.json` des réglages du poste) : protégée par le
 *    chiffrement du système (`safeStorage` d'Electron : protection des données de Windows liée au compte, trousseau de
 *    macOS, libsecret sous Linux), **seulement si la personne a coché « Se souvenir sur ce poste »** (choix du
 *    propriétaire du 2026-12-14, décochée par défaut, comme KeePass : rien n'est gardé sur un poste prêté). Elle ouvre
 *    alors l'espace sans rien demander. Sinon la clé n'est tenue qu'en mémoire tant que l'espace est ouvert, et le mot
 *    de passe est demandé à chaque ouverture. Un espace sans mot de passe garde toujours sa clé sur le poste.
 * 2. **Dans le dossier de l'espace** (`project-os-key.json`, format `docs/formats/WORKSPACE_KEY.md`) : chiffrée par le
 *    **mot de passe de l'espace**, choisi par la personne (décision du propriétaire du 2026-12-14). Ce fichier voyage avec
 *    l'espace (copie du dossier, sauvegarde) ; il permet d'ouvrir l'espace sur un autre poste, ou après une
 *    réinstallation de Windows, en saisissant le mot de passe une fois. Dérivation scrypt (N = 2^17, r = 8, p = 1, comme
 *    les sauvegardes chiffrées), chiffrement AES-256-GCM, données associées = en-tête du fichier. Un espace sans mot de
 *    passe (créé par l'API sans lui, ou chiffré à la conversion d'un espace antérieur) ne s'ouvre que sur ce poste tant
 *    qu'aucun mot de passe n'est choisi ; l'interface le dit.
 *
 * Clé de secours à imprimer (D-485, question 4) : facultative, elle ajoute au fichier de clé une enveloppe que seule la feuille
 * ouvre (`recovery-key.ts`, `recovery-file.ts`). Le fichier est alors écrit en version 2 ; sans elle, la version 1 reste écrite.
 *
 * Le mot de passe n'est jamais gardé, ni sur le poste ni dans l'espace. Sans chiffrement du système (Linux sans
 * trousseau), la clé de données est gardée sur le poste sans protection supplémentaire (fichier privé au compte) et
 * l'interface le dit (`protection: 'none'`) : la base reste illisible hors du poste, mais un programme du même compte
 * peut lire la clé. Limite écrite (D-315).
 */
import { createCipheriv, createDecipheriv, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import { PosError } from '../../core/contracts/errors';
import { workspacePasswordProblem } from '../../core/domain/workspace-password';
import { logTech } from '../app/tech-log';
import { DB_KEY_BYTES, isPlainDatabaseHeader } from '../db/sqlite';
import { hardenFile } from '../util/acl';
import { renameWithRetrySync, writeFileAtomic, writePrivateFileDurable } from '../util/files';
import { PublicKeySchema, RecoveryEnvelopeSchema, recoveryMark } from './recovery-key';
import type { RecoverySheet } from '../../core/domain/recovery-key';

/** Fichier de la clé de l'espace, dans son dossier, à côté du manifeste. */
export const KEY_FILE = 'project-os-key.json';
export const KEY_FORMAT = 'project-os/workspace-key' as const;
export const KEY_FORMAT_VERSION = 1;
/** Version écrite seulement quand le fichier porte une clé de secours : une application plus ancienne le refuse sans y toucher. */
export const KEY_FORMAT_VERSION_RECOVERY = 2;
/**
 * Fichier de clé d'une conversion en cours (SEC-N02) : écrit avant le chiffrement de la base d'un espace antérieur, renommé
 * en `project-os-key.json` juste après. Un fichier de clé définitif à côté d'une base en clair ne peut donc venir que d'une
 * base remplacée : refusé.
 */
export const PENDING_KEY_FILE = `${KEY_FILE}.conversion`;
/** Fichier des clés des espaces gardées sur ce poste, dans les réglages du poste. */
export const STATION_KEYS_FILE = 'workspace-keys.json';
/**
 * Espaces que ce poste a déjà ouverts chiffrés (SEC-N02), dans les réglages du poste : identifiant de l'espace → date.
 * Ne contient ni clé ni nom : seulement de quoi refuser, pour ces espaces, une base en clair ou un fichier de clé retiré.
 */
export const STATION_PROTECTED_FILE = 'protected-workspaces.json';
const SCRYPT = { N: 2 ** 17, r: 8, p: 1 } as const;
const SCRYPT_MAXMEM = 256 * 1024 * 1024;

/** Chiffrement fourni par le processus principal (Electron `safeStorage`) ; même forme que `app/secrets.ts`. */
export interface KeyCipher {
  available(): boolean;
  encrypt(plain: string): Buffer;
  decrypt(encrypted: Buffer): string;
}

/* ------------------------------------------------------------------ fichier de la clé de l'espace */

const WrapSchema = z.strictObject({
  kdf: z.literal('scrypt'),
  N: z.number().int().positive(),
  r: z.number().int().positive(),
  p: z.number().int().positive(),
  salt: z.string().max(64),
  iv: z.string().max(32),
  data: z.string().max(128),
  tag: z.string().max(32),
});

/**
 * Clé de secours du fichier de clé : partie publique de la feuille, et la clé de données fermée pour elle. `workspaceId` : espace pour
 * lequel l'enveloppe a été fermée ; une copie restaurée sous une nouvelle identité garde l'ancien jusqu'à sa première ouverture.
 */
const RecoveryBlockSchema = z.strictObject({ publicKey: PublicKeySchema, createdAt: z.string().max(64), workspaceId: z.string().max(256), envelope: RecoveryEnvelopeSchema });
export type RecoveryBlock = z.infer<typeof RecoveryBlockSchema>;

const KeyFileV1Schema = z.strictObject({
  format: z.literal(KEY_FORMAT),
  formatVersion: z.literal(KEY_FORMAT_VERSION),
  keyId: z.string().regex(/^[0-9a-f-]{36}$/),
  cipher: z.literal('sqlcipher-4'),
  createdAt: z.string().max(64),
  /** Clé de données chiffrée par le mot de passe de l'espace ; `null` : aucun mot de passe choisi. */
  password: WrapSchema.nullable(),
});
const KeyFileSchema = z.union([
  KeyFileV1Schema,
  z.strictObject({ ...KeyFileV1Schema.shape, formatVersion: z.literal(KEY_FORMAT_VERSION_RECOVERY), recovery: RecoveryBlockSchema }),
]);
export type WorkspaceKeyFile = Omit<z.infer<typeof KeyFileV1Schema>, 'formatVersion'> & {
  formatVersion: typeof KEY_FORMAT_VERSION | typeof KEY_FORMAT_VERSION_RECOVERY;
  /** Présente si et seulement si `formatVersion` vaut 2. */
  recovery?: RecoveryBlock;
};

/** Même fichier avec la clé de secours `recovery` (version 2), ou sans (`null` : version 1). L'enveloppe du mot de passe ne change pas. */
export function withRecovery(file: WorkspaceKeyFile, recovery: RecoveryBlock | null): WorkspaceKeyFile {
  const { recovery: _previous, ...rest } = file;
  return recovery ? { ...rest, formatVersion: KEY_FORMAT_VERSION_RECOVERY, recovery } : { ...rest, formatVersion: KEY_FORMAT_VERSION };
}

/** Feuille de secours du fichier de clé (repère et date), ou `null`. */
export function recoverySheetOf(file: WorkspaceKeyFile): RecoverySheet | null {
  return file.recovery ? { mark: recoveryMark(file.recovery.publicKey), createdAt: file.recovery.createdAt } : null;
}

/**
 * Données associées du chiffrement par mot de passe : identité du fichier et paramètres de dérivation. La version y reste celle de
 * l'enveloppe du mot de passe (1), dans les deux versions du fichier : ajouter, refaire ou retirer la clé de secours, ou la remettre
 * d'après la base à l'ouverture, ne demande donc pas de refaire cette enveloppe.
 */
function aad(file: Pick<WorkspaceKeyFile, 'format' | 'keyId' | 'cipher'>, wrap: { kdf: string; N: number; r: number; p: number; salt: string }): Buffer {
  return Buffer.from(JSON.stringify([file.format, KEY_FORMAT_VERSION, file.keyId, file.cipher, wrap.kdf, wrap.N, wrap.r, wrap.p, wrap.salt]), 'utf8');
}

function passwordKek(password: string, salt: Buffer, params: { N: number; r: number; p: number }): Buffer {
  return scryptSync(password.normalize('NFC'), salt, 32, { N: params.N, r: params.r, p: params.p, maxmem: SCRYPT_MAXMEM });
}

/**
 * Refus d'un nouveau mot de passe de l'espace trop court ou trop courant (D-396, constat SEC-N08), avec la même phrase
 * que l'écran. Seulement pour un mot de passe choisi (création, protection, changement) : jamais à l'ouverture.
 */
export function requireWorkspacePassword(password: string): void {
  const problem = workspacePasswordProblem(password);
  if (problem) throw new PosError('VALIDATION', problem);
}

/** Fichier de clé neuf pour la clé `key`, chiffrée par `password` (ou sans mot de passe : `null`). */
export function sealKeyFile(key: Uint8Array, password: string | null, now: string, keyId: string = randomUUID()): WorkspaceKeyFile {
  const head = { format: KEY_FORMAT, formatVersion: KEY_FORMAT_VERSION as typeof KEY_FORMAT_VERSION, keyId, cipher: 'sqlcipher-4' as const, createdAt: now };
  return { ...head, password: password === null ? null : wrapKey(head, key, password) };
}

/** Même fichier, mot de passe remplacé (ou retiré : `null`) ; la clé de données et la clé de secours ne changent pas. */
export function rewrapKeyFile(file: WorkspaceKeyFile, key: Uint8Array, password: string | null): WorkspaceKeyFile {
  return { ...file, password: password === null ? null : wrapKey(file, key, password) };
}

function wrapKey(head: Pick<WorkspaceKeyFile, 'format' | 'keyId' | 'cipher'>, key: Uint8Array, password: string): z.infer<typeof WrapSchema> {
  requireWorkspacePassword(password);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const wrap = { kdf: 'scrypt' as const, ...SCRYPT, salt: salt.toString('base64') };
  const c = createCipheriv('aes-256-gcm', passwordKek(password, salt, SCRYPT), iv);
  c.setAAD(aad(head, wrap));
  const data = Buffer.concat([c.update(key), c.final()]);
  return { ...wrap, iv: iv.toString('base64'), data: data.toString('base64'), tag: c.getAuthTag().toString('base64') };
}

/** Clé de données du fichier `file`, ouverte par `password` ; `null` si le mot de passe ne l'ouvre pas (ou aucun n'est choisi). */
export function openKeyFile(file: WorkspaceKeyFile, password: string): Uint8Array | null {
  const wrap = file.password;
  if (!wrap) return null;
  const { N, r, p } = wrap;
  // Paramètres bornés : un fichier modifié ne doit pas faire travailler le poste sans fin.
  if (N > 2 ** 20 || r > 16 || p > 4 || 128 * N * r * p > SCRYPT_MAXMEM) return null;
  try {
    const d = createDecipheriv('aes-256-gcm', passwordKek(password, Buffer.from(wrap.salt, 'base64'), { N, r, p }), Buffer.from(wrap.iv, 'base64'));
    d.setAAD(aad(file, wrap));
    d.setAuthTag(Buffer.from(wrap.tag, 'base64'));
    const key = Buffer.concat([d.update(Buffer.from(wrap.data, 'base64')), d.final()]);
    return key.length === DB_KEY_BYTES ? key : null;
  } catch {
    return null;
  }
}

/**
 * Copie de secours du fichier de clé (F2, DATA-N15), dans le même dossier : réécrite à chaque écriture du fichier de clé,
 * lue quand il est absent ou abîmé, et recréée à l'ouverture si elle manque. Même contenu : la même clé protégée par le
 * même mot de passe ; elle ne change rien à la sécurité de l'espace. Elle ne voyage pas dans les sauvegardes (recréée).
 */
export const KEY_COPY_FILE = 'project-os-key.copie.json';

const invalidKeyFile = (directory: string) =>
  new PosError(
    'WORKSPACE_INVALID',
    'Le fichier de clé de l’Espace de travail (project-os-key.json) est endommagé ou d’un format inconnu : l’Espace de travail ne peut pas être ouvert. Remettez le fichier d’origine dans le dossier de l’Espace de travail, ou restaurez une sauvegarde. Vous pouvez aussi l’ouvrir sur le poste qui garde sa clé (« Se souvenir sur ce poste »).',
    { directory },
  );

/**
 * État d'un exemplaire du fichier de clé dans le dossier de l'espace : `unreadable` = présent mais lecture refusée par le
 * système (antivirus, accès) ; `damaged` = lu mais contenu non reconnu.
 */
type KeyFileCopy =
  | { state: 'absent' }
  | { state: 'unreadable' }
  | { state: 'damaged'; error: PosError }
  | { state: 'ok'; file: WorkspaceKeyFile; raw: Buffer };

/** Exemplaire du fichier de clé présent mais illisible pour l'instant : jamais remplacé, l'ouverture est à refaire. */
export const unreadableKeyFileError = (directory: string) =>
  new PosError(
    'WORKSPACE_INVALID',
    'Le fichier de clé de l’Espace de travail (project-os-key.json) ne peut pas être lu pour l’instant (accès refusé ou fichier retenu par un antivirus) : rien n’a été modifié. Réessayez dans un instant.',
    { directory, keyFileUnreadable: true },
  );

function readCopy(directory: string, name: string): KeyFileCopy {
  const path = join(directory, name);
  let raw: Buffer;
  try {
    raw = readFileSync(path);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { state: 'absent' };
    return { state: 'unreadable' };
  }
  try {
    return { state: 'ok', file: parseKeyFile(raw, directory), raw };
  } catch (e) {
    // Fichier d'une version plus récente du logiciel : jamais remplacé par la copie, l'erreur est rendue telle quelle.
    if (PosError.is(e) && e.code === 'WORKSPACE_TOO_NEW') throw e;
    return { state: 'damaged', error: PosError.is(e) ? e : invalidKeyFile(directory) };
  }
}

/** Les deux exemplaires du fichier de clé (fichier et copie de secours) ; la copie n'est lue que si le fichier n'est pas lisible. */
export function keyFileCopies(directory: string, both = false): { main: KeyFileCopy; copy: KeyFileCopy | null } {
  const main = readCopy(directory, KEY_FILE);
  if (main.state === 'ok' && !both) return { main, copy: null };
  let copy: KeyFileCopy;
  try {
    copy = readCopy(directory, KEY_COPY_FILE);
  } catch (e) {
    // Copie « trop récente » à côté d'un fichier lisible : le fichier fait foi.
    if (main.state === 'ok') copy = { state: 'damaged', error: PosError.is(e) ? e : invalidKeyFile(directory) };
    else throw e;
  }
  return { main, copy };
}

/** Exemplaire lisible du fichier de clé (le fichier, sinon sa copie), avec ses octets ; `null` si aucun. */
function readableKeyFile(directory: string): { file: WorkspaceKeyFile; raw: Buffer } | null {
  const { main, copy } = keyFileCopies(directory);
  if (main.state === 'ok') return main;
  if (copy?.state === 'ok') return copy;
  if (main.state === 'unreadable' || copy?.state === 'unreadable') throw unreadableKeyFileError(directory);
  if (main.state === 'damaged') throw main.error;
  if (copy?.state === 'damaged') throw copy.error;
  return null;
}

/**
 * Fichier de clé lu dans le dossier `directory` : le fichier, sinon sa copie de secours (F2, DATA-N15) ; `null` si les deux
 * sont absents (espace créé avant le chiffrement, ou fichier retiré). Un exemplaire abîmé sans autre exemplaire lisible :
 * `WORKSPACE_INVALID` qui dit quoi faire ; un exemplaire illisible pour l'instant : `WORKSPACE_INVALID` (`keyFileUnreadable`).
 */
export function readKeyFile(directory: string): WorkspaceKeyFile | null {
  return readableKeyFile(directory)?.file ?? null;
}

/** Octets d'origine de l'exemplaire lisible du fichier de clé (sauvegarde : jamais réécrits) ; `null` si aucun. */
export function readKeyFileBytes(directory: string): Buffer | null {
  return readableKeyFile(directory)?.raw ?? null;
}

/** Vrai si un exemplaire du fichier de clé (lisible ou non) est dans le dossier : l'espace a été chiffré (SEC-N02). */
export function keyFilePresent(directory: string): boolean {
  return existsSync(join(directory, KEY_FILE)) || existsSync(join(directory, KEY_COPY_FILE));
}

/**
 * Remet les deux exemplaires du fichier de clé au contenu de `file` (celui qui vient d'ouvrir la base) quand l'un manque,
 * est abîmé ou diffère. Un exemplaire abîmé n'est jamais écrasé : il est mis de côté (`<nom>.abime-<date>`) ; un exemplaire
 * illisible pour l'instant n'est pas touché. Rend `main` si le fichier lui-même a été écrit, `copy` si seule la copie l'a
 * été, `null` si rien n'a changé.
 */
export function repairKeyFiles(directory: string, file: WorkspaceKeyFile, now: string): 'main' | 'copy' | null {
  const expected = JSON.stringify(file, null, 2);
  const { main, copy } = keyFileCopies(directory, true);
  const put = (name: string, c: KeyFileCopy, failure: string): boolean => {
    if (c.state === 'unreadable') return false;
    if (c.state === 'ok' && JSON.stringify(c.file) === JSON.stringify(file)) return false;
    if (c.state === 'damaged') renameWithRetrySync(join(directory, name), join(directory, `${name}.abime-${now.replace(/[:.]/g, '-')}`));
    writeFileAtomic(join(directory, name), expected, { failure });
    return true;
  };
  const mainWritten = put(KEY_FILE, main, 'Le fichier de clé de l’Espace de travail n’a pas pu être écrit.');
  const copyWritten = put(KEY_COPY_FILE, copy!, 'La copie de secours du fichier de clé de l’Espace de travail n’a pas pu être écrite.');
  return mainWritten ? 'main' : copyWritten ? 'copy' : null;
}

/** Fichier de clé lu depuis ses octets (dossier d'un espace, entrée d'une sauvegarde). */
export function parseKeyFile(raw: Uint8Array, where: string): WorkspaceKeyFile {
  if (raw.length > 8192) throw invalidKeyFile(where);
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw).toString('utf8'));
  } catch {
    throw invalidKeyFile(where);
  }
  const head = parsed as { format?: unknown; formatVersion?: unknown } | null;
  if (head?.format === KEY_FORMAT && typeof head.formatVersion === 'number' && head.formatVersion > KEY_FORMAT_VERSION_RECOVERY) {
    throw new PosError('WORKSPACE_TOO_NEW', 'La clé de cet Espace de travail a été créée par une version plus récente du logiciel : mettez le logiciel à jour pour l’ouvrir.', { directory: where });
  }
  const r = KeyFileSchema.safeParse(parsed);
  if (!r.success) throw invalidKeyFile(where);
  return r.data;
}

/**
 * Écrit le fichier de clé dans le dossier de l'espace (atomique ; ACL Windows héritée du dossier durci), puis sa copie de
 * secours (F2, DATA-N15) si c'est le fichier définitif. Une copie impossible à écrire ne fait pas échouer l'écriture : elle
 * est recréée à la prochaine ouverture (`repairKeyFiles`).
 */
export function writeKeyFile(directory: string, file: WorkspaceKeyFile, name: string = KEY_FILE): void {
  const text = JSON.stringify(file, null, 2);
  writeFileAtomic(join(directory, name), text, { failure: 'Le fichier de clé de l’Espace de travail n’a pas pu être écrit.' });
  if (name !== KEY_FILE) return;
  try {
    writeFileAtomic(join(directory, KEY_COPY_FILE), text, { failure: 'La copie de secours du fichier de clé de l’Espace de travail n’a pas pu être écrite.' });
  } catch {
    // Copie périmée (ancien mot de passe) retirée plutôt que gardée : recréée à la prochaine ouverture.
    try {
      rmSync(join(directory, KEY_COPY_FILE), { force: true });
    } catch {
      /* retirée à la prochaine ouverture */
    }
  }
}

/** Fichier de clé d'une conversion interrompue (`PENDING_KEY_FILE`) ; `null` s'il est absent. */
export function readPendingKeyFile(directory: string): WorkspaceKeyFile | null {
  const path = join(directory, PENDING_KEY_FILE);
  if (!existsSync(path)) return null;
  return parseKeyFile(readFileSync(path), directory);
}

/* ------------------------------------------------------------------ clés gardées sur le poste */

/** Protection des clés gardées sur ce poste : chiffrement du système, ou aucune (poste sans trousseau). */
export type KeyProtection = 'os' | 'none';

/** Bornes des entrées de `protected-workspaces.json` : une entrée plus longue n'est pas inscrite (jamais un fichier illisible ensuite). */
const PROTECTED_ID_MAX = 256;
const PROTECTED_DIR_MAX = 4096;
const ProtectedFileSchema = z.strictObject({
  version: z.literal(1),
  /** Identifiant de l'espace (manifeste) → date de la première ouverture chiffrée. */
  workspaces: z.record(z.string().min(1).max(PROTECTED_ID_MAX), z.string().max(64)),
  /** Dossier de l'espace (chemin complet, en minuscules sous Windows) → date : tient même si le manifeste est réécrit. */
  directories: z.record(z.string().min(1).max(PROTECTED_DIR_MAX), z.string().max(64)),
});

/** Clé de dossier comparable : chemin complet, sans distinction de casse sous Windows (comme le système de fichiers). */
function directoryKey(directory: string): string {
  const full = resolve(directory);
  return process.platform === 'win32' ? full.toLowerCase() : full;
}

const StationEntrySchema = z.strictObject({ protection: z.enum(['os', 'none']), value: z.string().max(4096) });
const StationFileSchema = z.strictObject({ version: z.literal(1), keys: z.record(z.string().regex(/^[0-9a-f-]{36}$/), StationEntrySchema) });
const HEX_KEY = /^[0-9a-f]{64}$/;

export interface StationKey {
  key: Uint8Array;
  protection: KeyProtection;
  /** Vrai : la clé est écrite sur ce poste (case « Se souvenir sur ce poste ») ; faux : tenue en mémoire jusqu'à la fermeture de l'espace. */
  remembered: boolean;
}

const unreadableProtected = (file: string) =>
  new PosError('INTERNAL', 'La liste des Espaces de travail protégés de ce poste (protected-workspaces.json) est illisible ou d’une version inconnue : elle n’a pas été modifiée.', { file });

const unreadableStation = (file: string) =>
  new PosError('INTERNAL', 'Le fichier des clés des Espaces de travail de ce poste est illisible ou d’une version inconnue : il n’a pas été modifié.', { file });

/**
 * Clés des espaces gardées sur ce poste (`workspace-keys.json`, réglages du poste, privé au compte, ACL Windows posée).
 * Une entrée par clé (`keyId`, partagé par les copies d'un même espace) : clé de données, chiffrée par le chiffrement du
 * système quand il existe. Une entrée que le système ne sait plus déchiffrer (autre compte, profil Windows recréé) est
 * tenue pour absente : le mot de passe de l'espace est alors demandé.
 */
export class StationKeyStore {
  readonly file: string;
  /** Espaces déjà ouverts chiffrés sur ce poste (`STATION_PROTECTED_FILE`, SEC-N02). */
  readonly protectedFile: string;
  /**
   * Clés tenues en mémoire seulement (D-315, choix du propriétaire du 2026-12-14 : case « Se souvenir sur ce poste »
   * décochée par défaut) : la clé ouverte par le mot de passe sert le temps que l'espace reste ouvert, puis est oubliée
   * (`release`) ; rien n'est écrit sur un poste prêté.
   */
  private readonly memory = new Map<string, Uint8Array>();

  constructor(
    settingsDir: string,
    private readonly cipher: KeyCipher | null,
  ) {
    this.file = join(settingsDir, STATION_KEYS_FILE);
    this.protectedFile = join(settingsDir, STATION_PROTECTED_FILE);
  }

  private loadProtected(): z.infer<typeof ProtectedFileSchema> {
    if (!existsSync(this.protectedFile)) return { version: 1, workspaces: {}, directories: {} };
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(this.protectedFile, 'utf8'));
    } catch {
      throw unreadableProtected(this.protectedFile);
    }
    const r = ProtectedFileSchema.safeParse(parsed);
    // Jamais lu comme vide : ce serait oublier quels espaces doivent refuser une base en clair.
    if (!r.success) throw unreadableProtected(this.protectedFile);
    return r.data;
  }

  /**
   * Vrai si ce poste a déjà ouvert (ou créé) chiffré l'espace d'identifiant `workspaceId`, ou un espace dans le dossier
   * `directory` (SEC-N02) : une base en clair y est alors refusée au lieu d'être prise pour un espace antérieur au
   * chiffrement. Le dossier compte aussi : le manifeste, en clair, peut être réécrit avec un autre identifiant.
   * Fichier illisible : vrai (prudence ; seule une base en clair pose la question).
   */
  knownProtected(workspaceId: string, directory: string): boolean {
    let data: z.infer<typeof ProtectedFileSchema>;
    try {
      data = this.loadProtected();
    } catch {
      return true;
    }
    return Object.hasOwn(data.workspaces, workspaceId) || Object.hasOwn(data.directories, directoryKey(directory));
  }

  /**
   * Inscrit l'espace `workspaceId` du dossier `directory` comme chiffré sur ce poste (sans rien écrire s'il l'est déjà).
   * Lève si le fichier est illisible ou ne peut être écrit : l'appelant décide (l'ouverture ne s'arrête pas pour lui).
   */
  markProtected(workspaceId: string, directory: string, now: string): void {
    const data = this.loadProtected();
    const dir = directoryKey(directory);
    const id = workspaceId.length <= PROTECTED_ID_MAX ? workspaceId : null;
    const d = dir.length <= PROTECTED_DIR_MAX ? dir : null;
    if ((id === null || Object.hasOwn(data.workspaces, id)) && (d === null || Object.hasOwn(data.directories, d))) return;
    if (id !== null && !Object.hasOwn(data.workspaces, id)) data.workspaces[id] = now;
    if (d !== null && !Object.hasOwn(data.directories, d)) data.directories[d] = now;
    this.writeProtected(data);
  }

  /**
   * Retire l'inscription de l'espace `workspaceId` et du dossier `directory` : seulement après la restauration, demandée par
   * la personne, d'une sauvegarde antérieure au chiffrement (base en clair), qu'elle protégera ensuite par un mot de passe.
   */
  forgetProtected(workspaceId: string, directory: string): void {
    const data = this.loadProtected();
    const dir = directoryKey(directory);
    if (!Object.hasOwn(data.workspaces, workspaceId) && !Object.hasOwn(data.directories, dir)) return;
    delete data.workspaces[workspaceId];
    delete data.directories[dir];
    this.writeProtected(data);
  }

  private writeProtected(data: z.infer<typeof ProtectedFileSchema>): void {
    mkdirSync(dirname(this.protectedFile), { recursive: true });
    writePrivateFileDurable(this.protectedFile, JSON.stringify(data, null, 2));
    hardenFile(this.protectedFile);
  }

  /** Le fichier des clés lu en dernier est abîmé (`load`). */
  private damaged = false;

  private write(data: z.infer<typeof StationFileSchema>): void {
    if (this.damaged) {
      renameWithRetrySync(this.file, `${this.file}.abime-${randomBytes(4).toString('hex')}`);
      logTech({ code: 'STATION_KEYS_DAMAGED' });
      this.damaged = false;
    }
    writePrivateFileDurable(this.file, JSON.stringify(data, null, 2));
  }

  /** Le fichier des clés de ce poste est abîmé : la clé d'un Espace de travail sans mot de passe y était peut-être. */
  isDamaged(): boolean {
    this.load();
    return this.damaged;
  }

  /** Protection appliquée aux clés écrites maintenant sur ce poste. */
  protection(): KeyProtection {
    return this.cipher?.available() ? 'os' : 'none';
  }

  /**
   * Un fichier vide ou coupé (coupure de courant) ne porte plus aucune clé lisible : tenu pour absent, le mot de passe de chaque Espace de
   * travail l'ouvre (D-844). Il est mis de côté, jamais effacé, avant qu'un neuf soit écrit. Un fichier que le système refuse de lire, ou
   * d'une autre version, reste refusé : il porte peut-être encore toutes les clés.
   */
  private load(): z.infer<typeof StationFileSchema> {
    this.damaged = false;
    if (!existsSync(this.file)) return { version: 1, keys: {} };
    let content: string;
    try {
      content = readFileSync(this.file, 'utf8');
    } catch {
      throw unreadableStation(this.file);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      this.damaged = true;
      return { version: 1, keys: {} };
    }
    const r = StationFileSchema.safeParse(parsed);
    // Jamais lu comme vide : une écriture effacerait les clés des autres espaces.
    if (!r.success) throw unreadableStation(this.file);
    return r.data;
  }

  get(keyId: string): StationKey | null {
    const held = this.memory.get(keyId);
    let stored: StationKey | null;
    try {
      stored = this.stored(keyId);
    } catch (e) {
      // Fichier des clés du poste illisible : une clé tenue en mémoire (espace ouvert) sert encore.
      if (held) return { key: held, protection: this.protection(), remembered: false };
      throw e;
    }
    if (stored) return stored;
    return held ? { key: held, protection: this.protection(), remembered: false } : null;
  }

  /** Vrai si la clé `keyId` est écrite sur ce poste (et lisible par lui). */
  remembered(keyId: string): boolean {
    return this.stored(keyId) !== null;
  }

  /** Tient la clé en mémoire seulement, sans rien écrire sur le poste. */
  hold(keyId: string, key: Uint8Array): void {
    if (key.length !== DB_KEY_BYTES) throw new TypeError('Clé invalide.');
    this.memory.set(keyId, Buffer.from(key));
  }

  /** Oublie la copie en mémoire de la clé `keyId` (fermeture de l'espace) ; la copie écrite sur le poste, s'il y en a une, reste. */
  release(keyId: string): void {
    this.memory.delete(keyId);
  }

  private stored(keyId: string): StationKey | null {
    const entry = this.load().keys[keyId];
    if (!entry) return null;
    let plain: string;
    if (entry.protection === 'os') {
      if (!this.cipher?.available()) return null;
      try {
        plain = this.cipher.decrypt(Buffer.from(entry.value, 'base64'));
      } catch {
        return null;
      }
    } else {
      plain = Buffer.from(entry.value, 'base64').toString('utf8');
    }
    if (!HEX_KEY.test(plain)) return null;
    return { key: Buffer.from(plain, 'hex'), protection: entry.protection, remembered: true };
  }

  /**
   * Clés écrites sur ce poste (« Se souvenir sur ce poste », espaces sans mot de passe), pour retrouver celle d'un espace dont
   * le fichier de clé et sa copie sont perdus (F2, DATA-N15). Jamais les clés seulement tenues en mémoire : la personne a
   * choisi de ne pas les garder sur ce poste. Fichier des clés illisible : aucune.
   */
  candidates(): { keyId: string; key: Uint8Array }[] {
    let ids: string[];
    try {
      ids = Object.keys(this.load().keys);
    } catch {
      return [];
    }
    const out: { keyId: string; key: Uint8Array }[] = [];
    for (const keyId of ids) {
      try {
        const k = this.stored(keyId);
        if (k) out.push({ keyId, key: k.key });
      } catch {
        /* clé illisible sur ce poste : ignorée */
      }
    }
    return out;
  }

  /** Écrit la clé sur ce poste (« Se souvenir sur ce poste ») ; elle est aussi tenue en mémoire. */
  set(keyId: string, key: Uint8Array): KeyProtection {
    if (key.length !== DB_KEY_BYTES) throw new TypeError('Clé invalide.');
    this.memory.set(keyId, Buffer.from(key));
    const data = this.load();
    const plain = Buffer.from(key).toString('hex');
    const protection = this.protection();
    const value = protection === 'os' ? this.cipher!.encrypt(plain).toString('base64') : Buffer.from(plain, 'utf8').toString('base64');
    data.keys[keyId] = { protection, value };
    mkdirSync(dirname(this.file), { recursive: true });
    this.write(data);
    hardenFile(this.file);
    return protection;
  }

  /** Efface la clé écrite sur ce poste (« Oublier ce poste ») ; la copie en mémoire reste jusqu'à `release`. */
  delete(keyId: string): boolean {
    const data = this.load();
    if (!(keyId in data.keys)) return false;
    delete data.keys[keyId];
    this.write(data);
    return true;
  }
}

/* ------------------------------------------------------------------ résolution de la clé d'un espace */

/**
 * Erreur « mot de passe de l'espace demandé » : l'interface affiche la saisie puis rappelle avec `password`.
 * `passwordSet` faux : l'espace n'a pas de mot de passe, il ne peut être ouvert que sur le poste qui garde sa clé.
 * `recoverySheet` : feuille de secours de l'espace, s'il en a une (repère et date) ; l'accueil propose alors de s'en servir.
 */
export const workspacePasswordNeededError = (directory: string, state: 'needed' | 'wrong' | 'none' | 'lost', sheet: RecoverySheet | null = null) =>
  new PosError(
    'WORKSPACE_KEY_NEEDED',
    state === 'wrong'
      ? 'Ce mot de passe n’ouvre pas cet Espace de travail. Vérifiez-le (majuscules, accents) et réessayez.'
      : state === 'lost' && !sheet
        ? 'Le fichier des clés de ce poste est abîmé, sans doute par une coupure, et cet Espace de travail n’a pas de mot de passe : sa clé ne peut plus être lue ici. Restaurez une de ses sauvegardes.'
      : state === 'none' || state === 'lost'
        ? sheet
          ? 'Cet Espace de travail est chiffré, sa clé n’est pas sur ce poste et il n’a pas de mot de passe : il s’ouvre ici avec sa clé de secours imprimée.'
          : 'Cet Espace de travail est chiffré, sa clé n’est pas sur ce poste et aucun mot de passe n’a été choisi pour lui : il ne peut être ouvert que sur le poste qui l’a créé. Ouvrez-le là-bas pour lui choisir un mot de passe, ou restaurez une de ses sauvegardes.'
        : 'Cet Espace de travail est chiffré et sa clé n’est pas encore sur ce poste : saisissez son mot de passe pour l’ouvrir ici.',
    { directory, wrongPassword: state === 'wrong', passwordSet: state !== 'none' && state !== 'lost', ...(sheet ? { recoverySheet: sheet } : {}) },
  );

/**
 * Clé de données de l'espace décrit par `file` : celle gardée sur ce poste, sinon celle jointe à une sauvegarde chiffrée
 * (`archived`), sinon celle qu'ouvre le mot de passe `password`. Sans aucune : `WORKSPACE_KEY_NEEDED`. Rien n'est écrit
 * ici : `keep` dit que l'appelant garde la clé (`keepWorkspaceKey`) une fois la base ouverte avec elle.
 */
export function resolveWorkspaceKey(
  file: WorkspaceKeyFile,
  store: StationKeyStore,
  where: string,
  password?: string,
  archived?: Uint8Array,
): { key: Uint8Array; fromPassword: boolean; keep: boolean } {
  // La clé gardée sur ce poste prime : une clé n'est jamais remplacée sous le même identifiant.
  const kept = store.get(file.keyId);
  if (kept) return { key: kept.key, fromPassword: false, keep: false };
  // Clé portée par une sauvegarde chiffrée par mot de passe (déjà ouverte par ce mot de passe). Elle n'est gardée sur ce
  // poste (`keepWorkspaceKey`) qu'une fois la base ouverte avec elle (revue indépendante, I2 : une archive fabriquée
  // ne doit pas inscrire une fausse clé sur le poste).
  if (archived) return { key: archived, fromPassword: false, keep: true };
  if (!file.password) throw workspacePasswordNeededError(where, store.isDamaged() ? 'lost' : 'none', recoverySheetOf(file));
  if (password === undefined) throw workspacePasswordNeededError(where, 'needed', recoverySheetOf(file));
  const key = openKeyFile(file, password);
  if (!key) throw workspacePasswordNeededError(where, 'wrong', recoverySheetOf(file));
  return { key, fromPassword: true, keep: true };
}

/**
 * Clé neuve d'un espace : clé de données et fichier de clé (chiffrée par `password`, ou sans). La clé est écrite sur ce
 * poste si `remember` est vrai, ou s'il n'y a pas de mot de passe (sinon l'espace ne se rouvrirait plus) ; sinon elle est
 * seulement tenue en mémoire.
 */
export function newWorkspaceKey(store: StationKeyStore, now: string, password: string | null, remember = false): { key: Uint8Array; file: WorkspaceKeyFile } {
  if (password !== null) requireWorkspacePassword(password);
  const key = randomBytes(DB_KEY_BYTES);
  const file = sealKeyFile(key, password, now);
  keepWorkspaceKey(store, file, key, remember);
  return { key, file };
}

/**
 * Garde la clé `key` de l'espace décrit par `file` une fois la base ouverte avec elle : écrite sur ce poste si `remember`
 * est vrai ou si l'espace n'a pas de mot de passe (seul moyen de le rouvrir), sinon tenue en mémoire seulement.
 */
export function keepWorkspaceKey(store: StationKeyStore, file: WorkspaceKeyFile, key: Uint8Array, remember: boolean): void {
  if (remember || file.password === null) store.set(file.keyId, key);
  else store.hold(file.keyId, key);
}

/** Clé de données de l'espace du dossier `directory` gardée sur ce poste ; `null` si l'espace n'est pas chiffré ou si elle n'y est pas. */
export function stationKeyOf(store: StationKeyStore, directory: string): { keyId: string; key: Uint8Array } | null {
  const file = readKeyFile(directory);
  const kept = file ? store.get(file.keyId) : null;
  return file && kept ? { keyId: file.keyId, key: kept.key } : null;
}

/** Vrai si la base `path` existe et est en clair (espace créé avant le chiffrement, ou base remplacée). */
export function plainDatabase(path: string): boolean {
  // Pas un fichier ordinaire lisible (absent, dossier, accès refusé) : l'ouverture par SQLite dira pourquoi, expliqué (EC-60).
  let fd: number;
  try {
    if (!statSync(path).isFile()) return false;
    fd = openSync(path, 'r');
  } catch {
    return false;
  }
  try {
    const head = Buffer.alloc(16);
    return readSync(fd, head, 0, 16, 0) === 16 && isPlainDatabaseHeader(head);
  } finally {
    closeSync(fd);
  }
}

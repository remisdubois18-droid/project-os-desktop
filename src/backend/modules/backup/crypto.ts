/**
 * Format chiffré « POSENC » des fichiers de données qui quittent l'espace (CH-85 / SEC-01, constats
 * D-4 et E-6) : `.posbackup` manuelles, export JSON chiffré (`backup.exportData` avec mot de passe ; l'export
 * en clair choisi après avertissement, REV-DE-2, n'a pas d'enveloppe), export CSV du journal
 * (`backup.auditExportCsv`) et sauvegardes automatiques avant migration.
 *
 * Format v1 (voir `docs/formats/POSENC.md`) :
 *
 * - ligne 1 (terminée par `\n`) : en-tête JSON **en clair** qui déclare `format`, version, genre
 *   (`kind`), paramètres KDF scrypt (`N`, `r`, `p`, sel base64), algorithme de chiffrement
 *   (AES-256-GCM), taille des blocs en clair et préfixe de nonce base64 ; peut contenir `keyId`
 *   (référence d'une clé gardée dans le coffre du poste, jamais la clé), `recovery` (sauvegarde : clé du fichier fermée pour la
 *   clé de secours imprimée, `sheet.ts`) et `documentation` (rappel de spécification pour un déchiffrement tiers) ;
 * - corps : blocs `[uint32 LE longueur][chiffré + étiquette GCM 16 octets]` ; le nonce du bloc `i`
 *   est `préfixe 4 octets || index 8 octets gros-boutien` ; la donnée authentifiée (AAD) lie
 *   l'en-tête exacte, l'index du bloc et le marqueur « dernier bloc ».
 *
 * Tout ce qui relève du mot de passe est borné à l'ouverture : version et algorithmes exacts,
 * `N ≤ 2^20`, `r ≤ 8`, `p ≤ 8`, mémoire KDF plafonnée, `chunkBytes ≤ 64 Mio`, sel 16 à 64 octets.
 * Un bloc qui ne s'authentifie pas rend « mot de passe incorrect ou fichier modifié/endommagé »,
 * jamais l'erreur brute de la bibliothèque de chiffrement ; mais quand la clé ouvre un **autre** bloc,
 * ou quand la trame est coupée (contrôlée sans clé), le mot de passe n'est pas en cause et le message
 * dit que le fichier est abîmé (FSE-04, audit du 21/12/2026). Cela n'apprend rien à un attaquant : qui a
 * le fichier peut déjà essayer un mot de passe sur son premier bloc. Les entrées non conformes rendent
 * `PosError('VALIDATION', …)`.
 */
import { randomBytes, scrypt, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';
import { closeSync, fstatSync, fsyncSync, openSync, readSync, writeSync } from 'node:fs';
import { promisify } from 'node:util';
import { PosError } from '../../../core/contracts/errors';
import { READ_NONBLOCK } from '../../util/bounded-file';
import type { RecoverySecret } from '../../workspace/recovery-key';
import { damagedForSheet, openFileKey, readSheetBlock, sealFileKey, sheetOfBlock, type BackupSheet, type SheetBlock } from './sheet';

/* ------------------------------------------------------------------ constantes du format */

export const POSENC_FORMAT = 'project-os/encrypted';
export const POSENC_VERSION = 1;
// `vault` (CH-87) : coffre applicatif du poste `.posvault` — même enveloppe, contenu = JSON des secrets
// (`src/backend/app/vault.ts`, `docs/formats/POSVAULT.md`) ; il ne quitte pas l'espace, il est déclaré ou incorporé.
// `dossier` (mandat D-288, s36a1, D-302) : dossier complet d'un projet `.posdossier` — même enveloppe, contenu = archive ZIP
// `project-os/project-dossier` (`docs/formats/DOSSIER.md`).
export const POSENC_KINDS = ['posbackup', 'export', 'audit-csv', 'vault', 'dossier'] as const;
export type PosencKind = (typeof POSENC_KINDS)[number];

/**
 * Paramètres KDF émis (scrypt) : N = 2^17, r = 8, p = 1 — niveau recommandé par l'OWASP (décision 4C du propriétaire,
 * 2026-10-15 ; revue du 2026-10-14 zone 1 m-12). environ 0,5 s sous Node, 1 s sous Electron, 128 Mio par dérivation (mesuré le 2026-10-15, `docs/formats/POSENC.md`). Rétrocompatible : N est
 * porté par l'en-tête, les fichiers écrits en 2^15 restent lisibles ; la borne synchrone (`POSENC_SYNC_KDF_MAX_WORK`)
 * admet exactement ce niveau.
 */
export const POSENC_KDF = { N: 2 ** 17, r: 8, p: 1, saltBytes: 16 } as const;
/** Taille d'un bloc en clair à l'écriture. */
export const POSENC_CHUNK_BYTES = 4 * 1024 * 1024;
const NONCE_PREFIX_BYTES = 4;
const GCM_TAG_BYTES = 16;

/* Bornes de validation à l'ouverture (anti en-tête hostile : aucune allocation ni KDF démesuré). */
export const POSENC_LIMITS = {
  headerBytes: 64 * 1024,
  kdfN: 2 ** 20,
  kdfR: 8,
  kdfP: 8,
  /** Mémoire maximale autorisée pour le KDF (scrypt ≈ 128·N·r + marge) : au-delà, refus. */
  kdfMaxMem: 512 * 1024 * 1024,
  saltMin: 16,
  saltMax: 64,
  chunkBytes: 64 * 1024 * 1024,
} as const;

/**
 * Coût maximal (N·r·p) d'une dérivation **synchrone** — processus principal : déverrouillage du coffre `.posvault`,
 * relectures de contrôle. Égale aux paramètres émis depuis la décision 4C (2^17·8·1), **sans marge** : relever N, r
 * ou p à l'émission rendrait le coffre illisible par la voie synchrone — relever cette borne en même temps.
 * Une en-tête hostile que le format accepte (N = 2^18, r = 8, p = 8 : ~7 s mesurées) ne gèle plus l'interface : refus
 * immédiat (revue du 2026-10-14 zone 1 m-2). La voie asynchrone (pool de threads) garde les bornes du format.
 */
export const POSENC_SYNC_KDF_MAX_WORK = 2 ** 17 * 8;

/** Forme autorisée d'un `keyId` (la clé elle-même ne figure jamais dans le fichier). */
const KEY_ID_PATTERN = /^[A-Za-z0-9._:@-]{1,200}$/;

const DOC =
  'project-os/encrypted v1 — ligne 1 : en-tête JSON ; corps : blocs [uint32 LE longueur][AES-256-GCM(clé scrypt, nonce = préfixe||index BE)] ; AAD = en-tête || index || dernier.';

/* ------------------------------------------------------------------ erreurs normalisées */

/** En-tête ou paramètres hors des bornes du format. */
const invalidHeader = (detail: string) =>
  new PosError('VALIDATION', 'Ce fichier chiffré n’est pas un fichier Project OS valide ou il est endommagé.', { detail });

/** Fichier abîmé, quel que soit le mot de passe (FSE-04) : une autre copie est la seule issue. */
export const DAMAGED_FILE_MESSAGE =
  'Ce fichier est abîmé ou incomplet, par exemple après une copie interrompue. Le mot de passe n’est pas en cause : utilisez une autre copie du fichier.';

/** Corps incohérent, constaté sans la clé (bloc hors bornes, fin de fichier inattendue, bloc intermédiaire incomplet). */
const invalidBody = (detail: string) => new PosError('VALIDATION', DAMAGED_FILE_MESSAGE, { damaged: true, detail });

/** Aucun bloc ne s'ouvre avec cette clé : mot de passe faux, ou fichier entièrement altéré (indiscernables). */
export const invalidKey = () =>
  new PosError('VALIDATION', 'Mot de passe incorrect ou fichier modifié/endommagé.', { decryptionFailed: true });

/** Fichier abîmé alors que la clé est juste ou sans objet (`invalidBody`). */
const isDamaged = (e: unknown): boolean => PosError.is(e) && (e.details as { damaged?: unknown } | undefined)?.damaged === true;

/** Feuille de secours qui ouvre aussi le fichier, à dire à l'écran (`details.sheet`) ; rien pour un fichier qui n'en a pas. */
const sheetDetail = (header: PosencHeader) => (header.recovery ? { sheet: sheetOfBlock(header.recovery) } : {});

/** Refus du coffre du poste (verrouillé) : la feuille, si elle ouvre le fichier, reste proposée. */
const withSheet = (e: unknown, header: PosencHeader): unknown =>
  PosError.is(e) && header.recovery ? new PosError(e.code, e.message, { ...(e.details as object | undefined), ...sheetDetail(header) }) : e;

/** Le fichier est chiffré et aucun mot de passe n'a été fourni (interface : demander puis réessayer). */
const passwordRequired = (header: PosencHeader) =>
  new PosError('VALIDATION', 'Ce fichier est chiffré : indiquez son mot de passe.', { passwordRequired: true, ...sheetDetail(header) });

/** Sauvegarde automatique dont la clé d'espace n'est pas dans le coffre de ce poste. */
const keyMissing = (header: PosencHeader) =>
  new PosError(
    'VALIDATION',
    header.recovery
      ? 'La clé de cette copie automatique n’est pas sur ce poste. « Restaurer une sauvegarde… » l’ouvre avec la clé de secours imprimée.'
      : 'Sauvegarde automatique chiffrée, clé absente du coffre de ce poste : elle ne peut pas être lue ici.',
    { keyMissing: true, ...sheetDetail(header) },
  );

/* ------------------------------------------------------------------ en-tête */

export interface PosencHeader {
  format: typeof POSENC_FORMAT;
  v: typeof POSENC_VERSION;
  kind: PosencKind;
  kdf: { algo: 'scrypt'; N: number; r: number; p: number; salt: string };
  cipher: { algo: 'aes-256-gcm'; chunkBytes: number; noncePrefix: string };
  keyId?: string;
  /** Sauvegarde d'un espace qui a une clé de secours : clé du fichier, fermée pour la feuille imprimée. */
  recovery?: SheetBlock;
  documentation: string;
}

const record = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);

/**
 * Valide la forme et les bornes d'une en-tête analysée. Toute entorse à la forme attendue est refusée
 * (`VALIDATION`) ; les champs supplémentaires sont tolérés (liés par l'AAD).
 */
function validateHeader(raw: unknown): PosencHeader {
  const h = record(raw);
  if (!h || h.format !== POSENC_FORMAT) throw invalidHeader('en-tête absente ou format inconnu');
  if (h.v !== POSENC_VERSION) throw invalidHeader(`version ${String(h.v)} non prise en charge`);
  if (!POSENC_KINDS.includes(h.kind as PosencKind)) throw invalidHeader('genre de fichier inconnu');
  const kdf = record(h.kdf);
  const cipher = record(h.cipher);
  if (!kdf || kdf.algo !== 'scrypt') throw invalidHeader('algorithme KDF non pris en charge');
  const N = int(kdf.N);
  const r = int(kdf.r);
  const p = int(kdf.p);
  if (N === null || N <= 0 || N > POSENC_LIMITS.kdfN || (N & (N - 1)) !== 0) throw invalidHeader('paramètre N du KDF hors bornes');
  if (r === null || r <= 0 || r > POSENC_LIMITS.kdfR) throw invalidHeader('paramètre r du KDF hors bornes');
  if (p === null || p <= 0 || p > POSENC_LIMITS.kdfP) throw invalidHeader('paramètre p du KDF hors bornes');
  if (typeof kdf.salt !== 'string') throw invalidHeader('sel KDF absent');
  const salt = Buffer.from(kdf.salt, 'base64');
  if (salt.length < POSENC_LIMITS.saltMin || salt.length > POSENC_LIMITS.saltMax || salt.toString('base64') !== kdf.salt) {
    throw invalidHeader('sel KDF invalide');
  }
  if (!cipher || cipher.algo !== 'aes-256-gcm') throw invalidHeader('algorithme de chiffrement non pris en charge');
  const chunkBytes = int(cipher.chunkBytes);
  if (chunkBytes === null || chunkBytes <= 0 || chunkBytes > POSENC_LIMITS.chunkBytes) {
    throw invalidHeader('taille de bloc hors bornes');
  }
  if (typeof cipher.noncePrefix !== 'string') throw invalidHeader('préfixe de nonce absent');
  const noncePrefix = Buffer.from(cipher.noncePrefix, 'base64');
  if (noncePrefix.length !== NONCE_PREFIX_BYTES || noncePrefix.toString('base64') !== cipher.noncePrefix) {
    throw invalidHeader('préfixe de nonce invalide');
  }
  const keyId = h.keyId;
  if (keyId !== undefined && (typeof keyId !== 'string' || !KEY_ID_PATTERN.test(keyId))) throw invalidHeader('keyId invalide');
  const recovery = h.kind === 'posbackup' && h.recovery !== undefined ? readSheetBlock(h.recovery) : undefined;
  const header: PosencHeader = {
    format: POSENC_FORMAT,
    v: POSENC_VERSION,
    kind: h.kind as PosencKind,
    kdf: { algo: 'scrypt', N, r, p, salt: kdf.salt },
    cipher: { algo: 'aes-256-gcm', chunkBytes, noncePrefix: cipher.noncePrefix },
    documentation: typeof h.documentation === 'string' ? h.documentation : '',
    ...(typeof keyId === 'string' ? { keyId } : {}),
    ...(recovery ? { recovery } : {}),
  };
  return header;
}

/** Préfixe écrit par cette version : détection rapide avant analyse complète. */
const POSENC_PREFIX = `{"format":"${POSENC_FORMAT}"`;

/**
 * Lit la première ligne (en-tête) d'un fichier candidat POSENC.
 * Rend `{ header, line }` quand la ligne déclare notre format ; `null` pour un fichier qui ne le
 * déclare pas (archive ZIP héritée, autre contenu) ; lève `VALIDATION` pour une en-tête reconnue
 * mais non conforme ou tronquée.
 */
export function readPosencHeader(fd: number): { header: PosencHeader; line: Buffer } | null {
  const probe = Buffer.allocUnsafe(POSENC_LIMITS.headerBytes);
  let n: number;
  try {
    n = readSync(fd, probe, 0, POSENC_LIMITS.headerBytes, 0);
  } catch (e) {
    // Erreur d'E/S en cours de lecture (descripteur refermé, support défaillant) : normalisée,
    // jamais l'erreur brute (revue CH-90).
    throw invalidHeader(`en-tête illisible : ${e instanceof Error ? e.message : String(e)}`);
  }
  if (n === 0) return null;
  const buf = probe.subarray(0, n);
  const end = buf.indexOf(0x0a);
  const startsPosenc = buf.subarray(0, Math.min(buf.length, POSENC_PREFIX.length)).toString('utf8').startsWith(POSENC_PREFIX);
  let parsed: unknown = null;
  if (end >= 0) {
    const text = buf.subarray(0, end).toString('utf8');
    if (text.trimStart().startsWith('{')) {
      try {
        parsed = JSON.parse(text);
      } catch {
        if (startsPosenc) throw invalidHeader('en-tête illisible');
        return null;
      }
    }
  } else if (startsPosenc) {
    throw invalidHeader(n === POSENC_LIMITS.headerBytes ? 'en-tête trop grande' : 'fichier tronqué avant la fin de l’en-tête');
  }
  const obj = record(parsed);
  if (!obj || obj.format !== POSENC_FORMAT) return null;
  return { header: validateHeader(obj), line: Buffer.from(buf.subarray(0, end + 1)) };
}

/** Détecte un fichier POSENC sans l'ouvrir (en-tête analysée et validée). `null` sinon. */
export function peekPosencHeader(path: string): PosencHeader | null {
  const fd = openSync(path, READ_NONBLOCK);
  try {
    // Pas un fichier ordinaire (FIFO, dossier, périphérique) : jamais lu, jamais d'attente (revue zone 1 m-3).
    if (!fstatSync(fd).isFile()) return null;
    return readPosencHeader(fd)?.header ?? null;
  } finally {
    closeSync(fd);
  }
}

/* ------------------------------------------------------------------ chiffrement */

const u64be = (n: number): Buffer => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(n));
  return b;
};

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number, options: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer<ArrayBufferLike>>;

function deriveKeySync(password: string, header: PosencHeader): Buffer {
  if (header.kdf.N * header.kdf.r * header.kdf.p > POSENC_SYNC_KDF_MAX_WORK) {
    throw invalidHeader('paramètres KDF trop coûteux pour une ouverture synchrone sur ce poste');
  }
  try {
    return scryptSync(password, Buffer.from(header.kdf.salt, 'base64'), 32, {
      N: header.kdf.N,
      r: header.kdf.r,
      p: header.kdf.p,
      maxmem: POSENC_LIMITS.kdfMaxMem,
    });
  } catch (e) {
    throw invalidHeader(`paramètres KDF impossibles sur ce poste : ${e instanceof Error ? e.message : String(e)}`);
  }
}

async function deriveKey(password: string, header: PosencHeader): Promise<Buffer> {
  try {
    return await scryptAsync(password, Buffer.from(header.kdf.salt, 'base64'), 32, {
      N: header.kdf.N,
      r: header.kdf.r,
      p: header.kdf.p,
      maxmem: POSENC_LIMITS.kdfMaxMem,
    });
  } catch (e) {
    throw invalidHeader(`paramètres KDF impossibles sur ce poste : ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * Matières à essayer pour un mot de passe saisi : sa forme normalisée (NFC, celle des sauvegardes récentes) puis, si elle
 * diffère, la saisie d'origine (sauvegardes faites avant la normalisation : elles ne doivent jamais devenir illisibles).
 */
const typedCandidates = (typed: string): string[] => {
  const nfc = typed.normalize('NFC');
  return nfc === typed ? [typed] : [nfc, typed];
};

/** Options d'écriture : `password` est la matière de la clé (mot de passe choisi ou clé d'espace). */
export interface PosencEncryptOptions {
  kind: PosencKind;
  password: string;
  /** Référence d'une clé gardée dans le coffre du poste (sauvegardes automatiques) ; jamais la clé. */
  keyId?: string;
  /** Sauvegarde seulement : clé de secours de l'espace, qui ouvrira aussi le fichier. */
  sheet?: BackupSheet;
}

/** Chiffre un flux d'octets vers la trame POSENC : `headerLine` puis `update()`/`final()`. */
export class PosencEncryptor {
  readonly header: PosencHeader;
  /** Ligne d'en-tête à écrire en premier (terminée par `\n`, liée par l'AAD de chaque bloc). */
  readonly headerLine: Buffer;
  private readonly key: Buffer;
  /**
   * Clé dérivée à la construction, pour la relecture de contrôle du fichier qu'on vient d'écrire
   * (`PosencReader.openSync(path, { derivedKey })`) : évite une seconde dérivation synchrone (~1 s sous Electron,
   * décision 4C). Réservée à ce processus, jamais journalisée ni écrite ; les blocs relus restent authentifiés par
   * cette même clé (GCM) : un fichier altéré ou une clé fausse échouent comme avant.
   */
  derivedKey(): Buffer {
    return Buffer.from(this.key);
  }
  private readonly salt: Buffer;
  private readonly noncePrefix: Buffer;
  /** Octets en clair en attente d'un bloc complet : file de segments (concaténer à chaque appel serait O(n²)). */
  private pending: Buffer[] = [];
  private pendingLen = 0;
  private index = 0;
  private sealed = false;

  constructor(opts: PosencEncryptOptions) {
    this.salt = randomBytes(POSENC_KDF.saltBytes);
    this.noncePrefix = randomBytes(NONCE_PREFIX_BYTES);
    const base = {
      format: POSENC_FORMAT,
      v: POSENC_VERSION,
      kind: opts.kind,
      kdf: { algo: 'scrypt', N: POSENC_KDF.N, r: POSENC_KDF.r, p: POSENC_KDF.p, salt: this.salt.toString('base64') },
      cipher: { algo: 'aes-256-gcm', chunkBytes: POSENC_CHUNK_BYTES, noncePrefix: this.noncePrefix.toString('base64') },
      ...(opts.keyId !== undefined ? { keyId: opts.keyId } : {}),
      documentation: DOC,
    } as const satisfies PosencHeader;
    // Mot de passe saisi : forme normalisée (NFC), pour que « é » en un signe ou en deux ouvre la même sauvegarde. Une clé d'espace
    // (`keyId`) est une matière générée, gardée telle quelle.
    this.key = deriveKeySync(opts.keyId === undefined ? opts.password.normalize('NFC') : opts.password, base);
    this.header = opts.sheet ? { ...base, recovery: sealFileKey(opts.sheet, this.key, base.kdf.salt) } : base;
    this.headerLine = Buffer.from(`${JSON.stringify(this.header)}\n`, 'utf8');
  }

  private aad(index: number, last: boolean): Buffer {
    return Buffer.concat([this.headerLine, u64be(index), Buffer.from([last ? 1 : 0])]);
  }

  private nonce(index: number): Buffer {
    return Buffer.concat([this.noncePrefix, u64be(index)]);
  }

  private seal(plain: Buffer, last: boolean): Buffer {
    const cipher = createCipheriv('aes-256-gcm', this.key, this.nonce(this.index), { authTagLength: GCM_TAG_BYTES });
    cipher.setAAD(this.aad(this.index, last));
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    const tag = cipher.getAuthTag();
    const len = Buffer.alloc(4);
    len.writeUInt32LE(body.length + GCM_TAG_BYTES, 0);
    this.index += 1;
    return Buffer.concat([len, body, tag]);
  }

  /** Consomme `n` octets en tête de la file d'attente (une seule concaténation par bloc émis). */
  private takePending(n: number): Buffer {
    const out = Buffer.allocUnsafe(n);
    let done = 0;
    while (done < n) {
      const head = this.pending[0]!;
      const take = Math.min(head.length, n - done);
      head.copy(out, done, 0, take);
      done += take;
      if (take === head.length) this.pending.shift();
      else this.pending[0] = head.subarray(take);
    }
    this.pendingLen -= n;
    return out;
  }

  /** Chiffre un bout de flux ; rend les blocs complets (non terminaux) à écrire, sinon `[]`. */
  update(data: Buffer): Buffer {
    if (this.sealed) throw new Error('POSENC : flux déjà terminé');
    if (data.length === 0) return Buffer.alloc(0);
    this.pending.push(data);
    this.pendingLen += data.length;
    const out: Buffer[] = [];
    // Garde le dernier bloc plein en réserve : seul `final()` sait le marquer « dernier ».
    while (this.pendingLen > POSENC_CHUNK_BYTES) {
      out.push(this.seal(this.takePending(POSENC_CHUNK_BYTES), false));
    }
    return out.length === 0 ? Buffer.alloc(0) : Buffer.concat(out);
  }

  /** Termine le flux : un bloc « dernier » même si le reste est vide (au moins un bloc au corps). */
  final(): Buffer {
    if (this.sealed) throw new Error('POSENC : flux déjà terminé');
    this.sealed = true;
    const out = this.seal(this.takePending(this.pendingLen), true);
    return out;
  }
}

/** Chiffre un contenu complet déjà en mémoire (export JSON, CSV) : en-tête + corps complet. */
export function encryptPayload(kind: PosencKind, password: string, data: Buffer, keyId?: string): Buffer {
  const enc = new PosencEncryptor({ kind, password, ...(keyId !== undefined ? { keyId } : {}) });
  return Buffer.concat([enc.headerLine, enc.update(data), enc.final()]);
}

/* ------------------------------------------------------------------ déchiffrement */

export interface PosencKeySource {
  /** Mot de passe saisi ; prioritaire sur la résolution de `keyId`. */
  password?: string;
  /** Résout la matière d'une clé d'espace depuis le coffre ; `null` si absente. */
  resolveKey?: (keyId: string) => string | null | Promise<string | null>;
  /** Feuille de secours recopiée : passe avant le mot de passe, qui n'est alors pas essayé. */
  recovery?: RecoverySecret;
}

interface Block {
  /** Position du chiffré (après ses 4 octets de longueur). */
  offset: number;
  /** Octets chiffrés + étiquette. */
  length: number;
  /** Position du bloc en clair dans le contenu. */
  plainOffset: number;
}

/**
 * Source d'octets en clair d'un fichier POSENC, positionnelle et en flux (`ZipSource` de
 * `stream-zip.ts`). La clé est dérivée une fois à l'ouverture ; chaque bloc est authentifié au
 * déchiffrement (`plainBlock` : mot de passe refusé, ou fichier abîmé quand la clé est juste).
 */
export class PosencReader {
  private readonly cache = new Map<number, Buffer>();
  private closed = false;

  private constructor(
    readonly path: string,
    private readonly fd: number,
    readonly header: PosencHeader,
    private readonly headerLine: Buffer,
    private readonly key: Buffer,
    private readonly blocks: Block[],
    /** Taille du contenu en clair (ZIP déchiffré). */
    readonly size: number,
  ) {}

  /**
   * Ouvre un fichier POSENC : en-tête validée, matière de clé résolue (mot de passe ou `keyId`
   * résolu par le coffre) et trame des blocs contrôlée — sans déchiffrer.
   */
  static async open(path: string, opts: PosencKeySource = {}): Promise<PosencReader> {
    let fd: number;
    try {
      fd = openSync(path, READ_NONBLOCK);
    } catch (e) {
      throw new PosError('NOT_FOUND', 'Le fichier de sauvegarde est introuvable ou illisible.', {
        path,
        message: e instanceof Error ? e.message : String(e),
      });
    }
    try {
      const st = fstatSync(fd);
      if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier de sauvegarde.', { path });
      const found = readPosencHeader(fd);
      if (!found) throw new PosError('VALIDATION', 'Ce fichier n’est pas un fichier Project OS chiffré.', { path });
      const { header, line } = found;
      // Copie automatique faite avant que les sauvegardes portent l'enveloppe : le coffre de ce poste l'ouvre, et la feuille ouvrira sa base.
      const fromVault = opts.recovery && !header.recovery && header.keyId !== undefined ? ((await opts.resolveKey?.(header.keyId)) ?? null) : null;
      if (opts.recovery && fromVault === null) {
        const key = openFileKey(opts.recovery, header.recovery, header.kdf.salt, header.keyId !== undefined);
        const { blocks, plainSize } = scanBlocks(fd, st.size, line.length, header.cipher.chunkBytes);
        const reader = new PosencReader(path, fd, header, line, key, blocks, plainSize);
        // Clé juste, premier bloc refusé : l'en-tête ou le bloc a changé, aucun mot de passe n'y ferait rien.
        if (reader.openBlock(0, blocks.length === 1) === null) throw damagedForSheet('premier bloc non authentifié, clé de secours juste');
        return reader;
      }
      const password = fromVault === null ? opts.password : undefined;
      let material: string | null = fromVault ?? password ?? null;
      if (material === null && header.keyId !== undefined) {
        try {
          material = opts.resolveKey ? ((await opts.resolveKey(header.keyId)) ?? null) : null;
        } catch (e) {
          throw withSheet(e, header);
        }
        if (material === null) throw keyMissing(header);
      } else if (material === null) {
        throw passwordRequired(header);
      }
      const { blocks, plainSize } = scanBlocks(fd, st.size, line.length, header.cipher.chunkBytes);
      const candidates = password !== undefined ? typedCandidates(material) : [material];
      for (let i = 0; ; i++) {
        const reader = new PosencReader(path, fd, header, line, await deriveKey(candidates[i]!, header), blocks, plainSize);
        // Coffre recréé depuis : il a une autre clé sous le même nom. Aucun mot de passe n'est en cause, la feuille est proposée.
        if (password === undefined && header.recovery && reader.openBlock(0, blocks.length === 1) === null && !reader.keyOpensAnotherBlock(0)) throw keyMissing(header);
        if (i === candidates.length - 1) return reader;
        try {
          reader.plainBlock(0);
          return reader;
        } catch (e) {
          // Clé juste, premier bloc abîmé : la lecture le dira. Sinon : autre forme du mot de passe saisi.
          if (isDamaged(e)) return reader;
        }
      }
    } catch (e) {
      try {
        closeSync(fd);
      } catch {
        // Descripteur déjà en défaut : l'erreur d'origine prime (revue CH-90).
      }
      throw e;
    }
  }

  /** Variante synchrone (relecture de contrôle à la création, boucles en générateurs). */
  static openSync(path: string, opts: { password?: string; resolveKey?: (keyId: string) => string | null; derivedKey?: Buffer } = {}): PosencReader {
    let fd: number;
    try {
      fd = openSync(path, READ_NONBLOCK);
    } catch (e) {
      throw new PosError('NOT_FOUND', 'Le fichier de sauvegarde est introuvable ou illisible.', {
        path,
        message: e instanceof Error ? e.message : String(e),
      });
    }
    try {
      const st = fstatSync(fd);
      if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier de sauvegarde.', { path });
      const found = readPosencHeader(fd);
      if (!found) throw new PosError('VALIDATION', 'Ce fichier n’est pas un fichier Project OS chiffré.', { path });
      const { header, line } = found;
      let key: Buffer | null;
      if (opts.derivedKey !== undefined) {
        // Clé déjà dérivée par l'écriture de ce fichier : aucune dérivation ; chaque bloc reste authentifié par elle.
        if (opts.derivedKey.length !== 32) throw new PosError('VALIDATION', 'Clé de relecture invalide.');
        key = Buffer.from(opts.derivedKey);
      } else {
        let material: string | null = opts.password ?? null;
        if (material === null && header.keyId !== undefined) {
          material = opts.resolveKey?.(header.keyId) ?? null;
          if (material === null) throw keyMissing(header);
        } else if (material === null) {
          throw passwordRequired(header);
        }
        key = null;
        const candidates = opts.password !== undefined ? typedCandidates(material) : [material];
        const { blocks, plainSize } = scanBlocks(fd, st.size, line.length, header.cipher.chunkBytes);
        for (let i = 0; ; i++) {
          const reader = new PosencReader(path, fd, header, line, deriveKeySync(candidates[i]!, header), blocks, plainSize);
          if (i === candidates.length - 1) return reader;
          try {
            reader.plainBlock(0);
            return reader;
          } catch (e) {
            // Clé juste, premier bloc abîmé : la lecture le dira. Sinon : autre forme du mot de passe saisi.
            if (isDamaged(e)) return reader;
          }
        }
      }
      const { blocks, plainSize } = scanBlocks(fd, st.size, line.length, header.cipher.chunkBytes);
      return new PosencReader(path, fd, header, line, key, blocks, plainSize);
    } catch (e) {
      try {
        closeSync(fd);
      } catch {
        // Descripteur déjà en défaut : l'erreur d'origine prime (revue CH-90).
      }
      throw e;
    }
  }

  private aad(index: number, last: boolean): Buffer {
    return Buffer.concat([this.headerLine, u64be(index), Buffer.from([last ? 1 : 0])]);
  }

  private nonce(index: number): Buffer {
    return Buffer.concat([Buffer.from(this.header.cipher.noncePrefix, 'base64'), u64be(index)]);
  }

  /** Lecture hors contrat (lecteur fermé, erreur d'E/S) : erreur normalisée, jamais l'erreur brute (revue CH-90). */
  private requireOpen(): void {
    if (this.closed) throw new PosError('INTERNAL', 'Ce lecteur de fichier chiffré est fermé : rouvrez le fichier pour lire son contenu.');
  }

  /** Octets chiffrés du bloc `index`, étiquette comprise. */
  private sealedBlock(index: number): Buffer {
    const b = this.blocks[index]!;
    const buf = Buffer.allocUnsafe(b.length);
    let done = 0;
    while (done < b.length) {
      let n: number;
      try {
        n = readSync(this.fd, buf, done, b.length - done, b.offset + done);
      } catch (e) {
        throw invalidBody(`bloc illisible : ${e instanceof Error ? e.message : String(e)}`);
      }
      if (n === 0) throw invalidBody('fin de fichier inattendue dans un bloc');
      done += n;
    }
    return buf;
  }

  /** Bloc en clair, ou `null` s'il ne s'authentifie pas avec cette clé. `last` : marque « dernier bloc » attendue. */
  private openBlock(index: number, last: boolean): Buffer | null {
    const buf = this.sealedBlock(index);
    const bodyLength = buf.length - GCM_TAG_BYTES;
    const cipher = createDecipheriv('aes-256-gcm', this.key, this.nonce(index), { authTagLength: GCM_TAG_BYTES });
    cipher.setAAD(this.aad(index, last));
    cipher.setAuthTag(buf.subarray(bodyLength));
    try {
      return Buffer.concat([cipher.update(buf.subarray(0, bodyLength)), cipher.final()]);
    } catch {
      return null;
    }
  }

  /**
   * Le bloc `failed` ne s'ouvre pas : la clé est-elle juste (FSE-04) ? Oui si elle ouvre un autre bloc, ou si le bloc unique était
   * un bloc intermédiaire (fichier coupé juste après lui).
   */
  private keyOpensAnotherBlock(failed: number): boolean {
    const end = this.blocks.length - 1;
    if (end === 0) return this.openBlock(0, false) !== null;
    try {
      const other = failed === 0 ? 1 : 0;
      return this.openBlock(other, other === end) !== null;
    } catch {
      return false;
    }
  }

  /** Déchiffre et authentifie le bloc `index` (petit cache pour les lectures positionnelles voisines). */
  private plainBlock(index: number): Buffer {
    const hit = this.cache.get(index);
    if (hit) return hit;
    this.requireOpen();
    const plain = this.openBlock(index, index === this.blocks.length - 1);
    if (plain === null) throw this.keyOpensAnotherBlock(index) ? invalidBody(`bloc ${index} non authentifié, clé juste`) : invalidKey();
    if (this.cache.size >= 8) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(index, plain);
    return plain;
  }

  /** Index du bloc contenant la position `pos` en clair. */
  private blockAt(plainPos: number): number {
    let lo = 0;
    let hi = this.blocks.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.blocks[mid]!.plainOffset <= plainPos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Lit `length` octets en clair à `position` (répertoire central, en-têtes locaux). */
  readAt(position: number, length: number): Buffer {
    this.requireOpen();
    if (position < 0 || length < 0 || position + length > this.size) throw invalidBody('lecture hors des bornes du contenu');
    const out = Buffer.allocUnsafe(length);
    let done = 0;
    while (done < length) {
      const i = this.blockAt(position + done);
      const b = this.blocks[i]!;
      const plain = this.plainBlock(i);
      const start = position + done - b.plainOffset;
      const take = Math.min(plain.length - start, length - done);
      plain.copy(out, done, start, start + take);
      done += take;
    }
    return out;
  }

  /** Octets en clair `[position, position+length)` — itérateur synchrone (relecture de contrôle). */
  *chunks(position: number, length: number): Iterable<Buffer> {
    this.requireOpen();
    // Mêmes bornes que `readAt` : une position négative ou hors contenu est refusée explicitement,
    // jamais lue comme une autre tranche (revue CH-90 — `subarray` repliant un indice négatif).
    if (position < 0 || length < 0 || position + length > this.size) throw invalidBody('lecture hors des bornes du contenu');
    let remaining = length;
    let pos = position;
    while (remaining > 0) {
      const i = this.blockAt(pos);
      const plain = this.plainBlock(i);
      const start = pos - this.blocks[i]!.plainOffset;
      const take = Math.min(plain.length - start, remaining);
      yield plain.subarray(start, start + take);
      pos += take;
      remaining -= take;
    }
  }

  /** Flux séquentiel des octets en clair de `[position, position+length)`. */
  async *stream(position: number, length: number): AsyncIterable<Buffer> {
    yield* this.chunks(position, length);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.cache.clear();
    closeSync(this.fd);
  }
}

/** Vérifie la trame `[uint32 longueur][bloc]` et rend la table des blocs (aucun déchiffrement). */
function scanBlocks(fd: number, fileSize: number, bodyStart: number, chunkBytes: number): { blocks: Block[]; plainSize: number } {
  if (bodyStart >= fileSize) throw invalidBody('aucun bloc chiffré');
  const blocks: Block[] = [];
  const head = Buffer.allocUnsafe(4);
  let pos = bodyStart;
  let plainOffset = 0;
  for (;;) {
    if (pos + 4 > fileSize) throw invalidBody('longueur de bloc tronquée');
    let n: number;
    try {
      n = readSync(fd, head, 0, 4, pos);
    } catch (e) {
      throw invalidBody(`trame illisible : ${e instanceof Error ? e.message : String(e)}`);
    }
    if (n !== 4) throw invalidBody('fin de fichier inattendue');
    const len = head.readUInt32LE(0);
    const plainLen = len - GCM_TAG_BYTES;
    if (plainLen < 0 || plainLen > chunkBytes) throw invalidBody('longueur de bloc hors bornes');
    if (pos + 4 + len > fileSize) throw invalidBody('bloc tronqué');
    const last = pos + 4 + len === fileSize;
    if (!last && plainLen !== chunkBytes) throw invalidBody('bloc intermédiaire incomplet');
    blocks.push({ offset: pos + 4, length: len, plainOffset });
    plainOffset += plainLen;
    pos += 4 + len;
    if (last) break;
  }
  return { blocks, plainSize: plainOffset };
}

/* ------------------------------------------------------------------ réceptacle chiffré */

/**
 * Puits d'écriture POSENC pour `StreamZipWriter` (`ZipSink`) : le ZIP est chiffré **au fil de
 * l'écriture**, jamais écrit en clair sur disque — y compris le fichier temporaire.
 */
export class PosencSink {
  private readonly fd: number;
  private headerWritten = false;
  private closed = false;

  constructor(
    path: string,
    private readonly enc: PosencEncryptor,
  ) {
    this.fd = openSync(path, 'wx');
  }

  private raw(buf: Buffer): void {
    let done = 0;
    while (done < buf.length) done += writeSync(this.fd, buf, done, buf.length - done);
  }

  write(buf: Buffer): void {
    if (!this.headerWritten) {
      this.headerWritten = true;
      this.raw(this.enc.headerLine);
    }
    const out = this.enc.update(buf);
    if (out.length > 0) this.raw(out);
  }

  /** Appelé après le répertoire central : écrit le bloc GCM terminal. */
  finish(): void {
    if (!this.headerWritten) {
      this.headerWritten = true;
      this.raw(this.enc.headerLine);
    }
    this.raw(this.enc.final());
  }

  fsync(): void {
    fsyncSync(this.fd);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    closeSync(this.fd);
  }
}

/**
 * Déchiffre entièrement un fichier POSENC en mémoire (petits contenus : exports à relire en test,
 * utilitaires). Pour les archives, passer par `PosencReader` (lecture bornée).
 */
export async function decryptPayload(path: string, opts: PosencKeySource = {}): Promise<{ header: PosencHeader; plain: Buffer }> {
  const reader = await PosencReader.open(path, opts);
  try {
    const parts: Buffer[] = [];
    for await (const c of reader.stream(0, reader.size)) parts.push(Buffer.from(c));
    return { header: reader.header, plain: Buffer.concat(parts) };
  } finally {
    reader.close();
  }
}


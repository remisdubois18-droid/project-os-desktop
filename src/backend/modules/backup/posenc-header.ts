/**
 * En-tête des fichiers chiffrés POSENC (`crypto.ts`, `docs/formats/POSENC.md`) : forme, bornes et lecture, sans la clé. À part, sans la
 * base ni le chiffrement : le programme des dossiers partagés la lit pour reconnaître une sauvegarde.
 */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { PosError } from '../../../core/contracts/errors';
import { READ_NONBLOCK } from '../../util/bounded-file';
import { readSheetBlock, type SheetBlock } from './sheet-block';

export const POSENC_FORMAT = 'project-os/encrypted';
export const POSENC_VERSION = 1;
// `vault` (CH-87) : coffre applicatif du poste `.posvault` — même enveloppe, contenu = JSON des secrets
// (`src/backend/app/vault.ts`, `docs/formats/POSVAULT.md`) ; il ne quitte pas l'espace, il est déclaré ou incorporé.
// `dossier` (mandat D-288, s36a1, D-302) : dossier complet d'un projet `.posdossier` — même enveloppe, contenu = archive ZIP
// `project-os/project-dossier` (`docs/formats/DOSSIER.md`).
export const POSENC_KINDS = ['posbackup', 'export', 'audit-csv', 'vault', 'dossier'] as const;
export type PosencKind = (typeof POSENC_KINDS)[number];

export const NONCE_PREFIX_BYTES = 4;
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

/** Forme autorisée d'un `keyId` (la clé elle-même ne figure jamais dans le fichier). */
const KEY_ID_PATTERN = /^[A-Za-z0-9._:@-]{1,200}$/;

/** En-tête ou paramètres hors des bornes du format. */
export const invalidHeader = (detail: string) =>
  new PosError('VALIDATION', 'Ce fichier chiffré n’est pas un fichier Project OS valide ou il est endommagé.', { detail });

/** L'en-tête n'a pas pu être lu : rien n'est dit de ce qu'il contient. */
export const isHeaderUnread = (e: unknown): boolean => PosError.is(e) && (e.details as { unread?: unknown } | undefined)?.unread === true;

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
    throw new PosError('VALIDATION', invalidHeader('').message, { detail: `en-tête illisible : ${e instanceof Error ? e.message : String(e)}`, unread: true });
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

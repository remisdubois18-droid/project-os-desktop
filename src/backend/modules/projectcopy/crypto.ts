/**
 * Primitives de la clé d'un projet et de ses fichiers chiffrés : `node:crypto` seulement, dans les formes déjà employées par le fichier de
 * clé de l'Espace de travail (`workspace/keys.ts`) et la clé de secours (`workspace/recovery-key.ts`).
 *
 * Une clé n'est jamais employée telle quelle : chaque usage en tire la sienne (HKDF-SHA-256), nommée par `use` et par ce à quoi elle est
 * liée. Deux usages, deux dossiers ou deux fichiers n'ont donc jamais la même clé de chiffrement.
 */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, scrypt } from 'node:crypto';
import { z } from 'zod';
import { PROJECT_COPY_PHRASES, type ProjectCopyReason } from '../../../core/contracts/project-copy';
import { PosError } from '../../../core/contracts/errors';

export const KEY_BYTES = 32;
export const SALT_BYTES = 32;
export const TAG_BYTES = 16;
const IV_BYTES = 12;

export const copyError = (reason: ProjectCopyReason): PosError => new PosError(reason === 'tooNew' ? 'UNSUPPORTED' : 'VALIDATION', PROJECT_COPY_PHRASES[reason], { reason });
export const sha256Hex = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex');

/** Suite de textes et de nombres, sans ambiguïté possible entre deux suites différentes. */
export const bind = (...parts: (string | number)[]): Buffer => Buffer.from(JSON.stringify(parts), 'utf8');

export const derive = (secret: Uint8Array, salt: Uint8Array, use: string, ...boundTo: (string | number)[]): Buffer =>
  Buffer.from(hkdfSync('sha256', secret, salt, bind(`project-os/projet/${use}/1`, ...boundTo), KEY_BYTES));

/** Texte base64 de `bytes` octets exactement. */
export const base64Of = (bytes: number) =>
  z
    .string()
    .max(Math.ceil(bytes / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .refine((s) => Buffer.from(s, 'base64').length === bytes);

/** Une clé enfermée par une autre. */
export const closedKeyShape = { iv: base64Of(IV_BYTES), data: base64Of(KEY_BYTES), tag: base64Of(TAG_BYTES) };
export type ClosedKey = { iv: string; data: string; tag: string };

export function closeKey(kek: Uint8Array, key: Uint8Array, aad: Uint8Array): ClosedKey {
  const iv = randomBytes(IV_BYTES);
  const c = createCipheriv('aes-256-gcm', kek, iv);
  c.setAAD(aad);
  const data = Buffer.concat([c.update(key), c.final()]);
  return { iv: iv.toString('base64'), data: data.toString('base64'), tag: c.getAuthTag().toString('base64') };
}

/** `null` : fermée par une autre clé, pour autre chose, ou abîmée. */
export function openKey(kek: Uint8Array, closed: ClosedKey, aad: Uint8Array): Buffer | null {
  try {
    const d = createDecipheriv('aes-256-gcm', kek, Buffer.from(closed.iv, 'base64'), { authTagLength: TAG_BYTES });
    d.setAAD(aad);
    d.setAuthTag(Buffer.from(closed.tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(closed.data, 'base64')), d.final()]);
  } catch {
    return null;
  }
}

/** Calcul lent du mot de passe d'un projet : mêmes paramètres que le mot de passe de l'Espace de travail. */
export const PASSWORD_KDF = { N: 2 ** 17, r: 8, p: 1 } as const;
/** Ce qu'accepte un lecteur : un fichier modifié ne doit pas faire travailler le poste sans fin (256 Mio au plus). */
export const PASSWORD_KDF_BOUNDS = { minN: 2 ** 15, maxN: 2 ** 18, r: 8, maxP: 4 } as const;
const PASSWORD_MAXMEM = 300 * 1024 * 1024;

/** Hors du fil principal : le calcul dure une demi-seconde à une seconde. */
export const passwordKey = (password: string, salt: Uint8Array, params: { N: number; r: number; p: number }): Promise<Buffer> =>
  new Promise((done, fail) => {
    scrypt(password.normalize('NFC'), salt, KEY_BYTES, { N: params.N, r: params.r, p: params.p, maxmem: PASSWORD_MAXMEM }, (e, key) => (e ? fail(e) : done(key)));
  });

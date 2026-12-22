/**
 * Fichier chiffré d'un dossier de projet (`docs/formats/CLE_ET_COPIE_DU_PROJET.md`) : une ligne d'en-tête en clair, puis des blocs
 * AES-256-GCM. La clé de chaque fichier est tirée de celle du projet avec un sel neuf : jamais deux fichiers sous la même clé, donc le
 * numéro du bloc suffit comme nonce. Chaque bloc est lié à l'en-tête entier, à son numéro et au fait d'être le dernier : un bloc déplacé,
 * retiré, ajouté ou venu d'un autre fichier est refusé.
 */
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import {
  PROJECT_SEALED_CHUNK_BYTES,
  PROJECT_SEALED_FORMAT,
  PROJECT_SEALED_HEADER_MAX_BYTES,
  PROJECT_SEALED_KINDS,
  PROJECT_SEALED_VERSION,
  projectSealedHeaderSchema,
  type ProjectSealedHeader,
  type ProjectSealedKind,
} from '../../../core/contracts/project-copy';
import { copyError, derive, SALT_BYTES, TAG_BYTES } from './crypto';
import type { ProjectKeyring } from './key-file';

const EOL = 10;

/**
 * Taille au plus d'un fichier chiffré dont le contenu fait `content` octets : en-tête, étiquettes des blocs (16 octets pour 4 Kio dans le pire
 * des cas), et ce que gzip ajoute à un contenu qu'il ne réduit pas.
 */
export const sealedMaxBytes = (content: number): number => content + Math.ceil(content / 128) + 64 * 1024;

const fileKey = (ring: ProjectKeyring, h: ProjectSealedHeader): Buffer =>
  derive(ring.key(h.keyId), Buffer.from(h.salt, 'base64'), 'fichier', h.format, h.formatVersion, h.kind, h.id, h.folderId, h.projectId, h.keyId);

function nonceOf(index: number): Buffer {
  const nonce = Buffer.alloc(12);
  nonce.writeUIntBE(index, 6, 6);
  return nonce;
}

function chunkAad(line: Buffer, index: number, last: boolean): Buffer {
  const place = Buffer.alloc(9);
  place.writeUIntBE(index, 2, 6);
  place[8] = last ? 1 : 0;
  return Buffer.concat([line, place]);
}

/** Ferme `content` avec la clé d'aujourd'hui du projet. */
export async function sealFile(ring: ProjectKeyring, kind: ProjectSealedKind, content: Uint8Array, compression: ProjectSealedHeader['compression'] = 'gzip'): Promise<{ data: Buffer; header: ProjectSealedHeader }> {
  const header: ProjectSealedHeader = {
    format: PROJECT_SEALED_FORMAT,
    formatVersion: PROJECT_SEALED_VERSION,
    kind,
    id: randomUUID(),
    folderId: ring.folderId,
    projectId: ring.projectId,
    keyId: ring.keyId,
    salt: randomBytes(SALT_BYTES).toString('base64'),
    cipher: 'aes-256-gcm',
    chunkBytes: PROJECT_SEALED_CHUNK_BYTES,
    compression,
  };
  const line = Buffer.from(`${JSON.stringify(header)}\n`, 'utf8');
  const plain = compression === 'gzip' ? await promisify(gzip)(content) : content;
  const key = fileKey(ring, header);
  // Un contenu vide a quand même son dernier bloc.
  const chunks = Math.max(1, Math.ceil(plain.length / header.chunkBytes));
  const parts: Buffer[] = [line];
  for (let i = 0; i < chunks; i++) {
    const c = createCipheriv('aes-256-gcm', key, nonceOf(i));
    c.setAAD(chunkAad(line, i, i === chunks - 1));
    parts.push(c.update(plain.subarray(i * header.chunkBytes, (i + 1) * header.chunkBytes)), c.final(), c.getAuthTag());
  }
  return { data: Buffer.concat(parts), header };
}

/** Première ligne d'un fichier chiffré, lue sans aucune clé : elle dit seulement avec laquelle l'ouvrir. */
export function readSealedHeader(bytes: Uint8Array): { header: ProjectSealedHeader; line: Buffer } {
  const eol = bytes.subarray(0, PROJECT_SEALED_HEADER_MAX_BYTES).indexOf(EOL);
  if (eol < 0) throw copyError('notSealed');
  const line = Buffer.from(bytes.subarray(0, eol + 1));
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(line));
  } catch {
    throw copyError('notSealed');
  }
  const head = raw as { format?: unknown; formatVersion?: unknown; kind?: unknown } | null;
  if (head?.format !== PROJECT_SEALED_FORMAT) throw copyError('notSealed');
  // Un genre ajouté plus tard ne change pas la version : un lecteur d'aujourd'hui le dit plus récent, pas abîmé.
  if (typeof head.kind === 'string' && !(PROJECT_SEALED_KINDS as readonly string[]).includes(head.kind)) throw copyError('tooNew');
  if (Number.isInteger(head.formatVersion) && (head.formatVersion as number) > PROJECT_SEALED_VERSION) throw copyError('tooNew');
  const parsed = projectSealedHeaderSchema.safeParse(raw);
  if (!parsed.success) throw copyError('altered');
  return { header: parsed.data, line };
}

/**
 * Contenu d'un fichier chiffré. `maxContent` borne le contenu avant déchiffrement comme à la décompression : un petit fichier qui se
 * déplierait sans fin est arrêté à cette taille. Tout refus est une erreur (`details.reason`) ; rien n'est rendu en partie.
 */
export async function openSealedFile(bytes: Uint8Array, ring: ProjectKeyring, kind: ProjectSealedKind, maxContent: number): Promise<{ content: Buffer; header: ProjectSealedHeader }> {
  if (bytes.length > sealedMaxBytes(maxContent)) throw copyError('tooBig');
  const { header, line } = readSealedHeader(bytes);
  if (header.folderId !== ring.folderId || header.projectId !== ring.projectId) throw copyError('otherFolder');
  if (header.kind !== kind) throw copyError('notSealed');
  const key = fileKey(ring, header);
  const body = bytes.subarray(line.length);
  const step = header.chunkBytes + TAG_BYTES;
  const parts: Buffer[] = [];
  for (let i = 0, at = 0; ; i++, at += step) {
    const chunk = body.subarray(at, at + step);
    const last = at + step >= body.length;
    if (chunk.length < TAG_BYTES) throw copyError('altered');
    try {
      const d = createDecipheriv('aes-256-gcm', key, nonceOf(i), { authTagLength: TAG_BYTES });
      d.setAAD(chunkAad(line, i, last));
      d.setAuthTag(chunk.subarray(chunk.length - TAG_BYTES));
      parts.push(d.update(chunk.subarray(0, chunk.length - TAG_BYTES)), d.final());
    } catch {
      throw copyError('altered');
    }
    if (last) break;
  }
  const plain = Buffer.concat(parts);
  if (header.compression === 'none') {
    if (plain.length > maxContent) throw copyError('tooBig');
    return { content: plain, header };
  }
  try {
    return { content: await promisify(gunzip)(plain, { maxOutputLength: maxContent }), header };
  } catch (e) {
    throw copyError((e as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE' ? 'tooBig' : 'altered');
  }
}

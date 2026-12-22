/**
 * Fichier chiffré d'un dossier de projet (`docs/formats/CLE_ET_COPIE_DU_PROJET.md`) : une ligne d'en-tête en clair, puis des blocs
 * AES-256-GCM. La clé de chaque fichier est tirée de celle du projet avec un sel neuf : jamais deux fichiers sous la même clé, donc le
 * numéro du bloc suffit comme nonce. Chaque bloc est lié à l'en-tête entier, à son numéro et au fait d'être le dernier : un bloc déplacé,
 * retiré, ajouté ou venu d'un autre fichier est refusé.
 *
 * Écriture et lecture se font par morceaux : la partie locale ne travaille jamais sur plus d'un bloc à la fois.
 */
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { createGunzip, gzip } from 'node:zlib';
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
import { PosError } from '../../../core/contracts/errors';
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

/** Regroupe des morceaux de toute taille en blocs de `size` octets ; le dernier, plus court ou vide, est rendu avec `last`. */
function* blocks(parts: Iterable<Uint8Array>, size: number): Generator<{ block: Buffer; last: boolean }> {
  let held: Uint8Array[] = [];
  let length = 0;
  for (const part of parts) {
    for (let at = 0; at < part.length; ) {
      // Un bloc plein n'est rendu qu'à l'arrivée de la suite : sans elle, c'est le dernier.
      if (length === size) {
        yield { block: Buffer.concat(held), last: false };
        held = [];
        length = 0;
      }
      const taken = part.subarray(at, at + size - length);
      held.push(taken);
      length += taken.length;
      at += taken.length;
    }
  }
  yield { block: Buffer.concat(held), last: true };
}

/** Ferme un contenu avec la clé d'aujourd'hui du projet, bloc après bloc. `plain` est déjà compressé si `compression` le dit. */
export function sealParts(ring: ProjectKeyring, kind: ProjectSealedKind, plain: Iterable<Uint8Array>, compression: ProjectSealedHeader['compression'], id: string = randomUUID()): { header: ProjectSealedHeader; parts: Iterable<Buffer> } {
  const header: ProjectSealedHeader = {
    format: PROJECT_SEALED_FORMAT,
    formatVersion: PROJECT_SEALED_VERSION,
    kind,
    id,
    folderId: ring.folderId,
    projectId: ring.projectId,
    keyId: ring.keyId,
    salt: randomBytes(SALT_BYTES).toString('base64'),
    cipher: 'aes-256-gcm',
    chunkBytes: PROJECT_SEALED_CHUNK_BYTES,
    compression,
  };
  const line = Buffer.from(`${JSON.stringify(header)}\n`, 'utf8');
  const key = fileKey(ring, header);
  function* parts(): Generator<Buffer> {
    yield line;
    let i = 0;
    for (const { block, last } of blocks(plain, header.chunkBytes)) {
      const c = createCipheriv('aes-256-gcm', key, nonceOf(i));
      c.setAAD(chunkAad(line, i, last));
      yield Buffer.concat([c.update(block), c.final(), c.getAuthTag()]);
      i += 1;
    }
  }
  return { header, parts: parts() };
}

/** Ferme un contenu entier, gardé en mémoire. */
export async function sealFile(ring: ProjectKeyring, kind: ProjectSealedKind, content: Uint8Array, compression: ProjectSealedHeader['compression'] = 'gzip'): Promise<{ data: Buffer; header: ProjectSealedHeader }> {
  const { header, parts } = sealParts(ring, kind, [compression === 'gzip' ? await promisify(gzip)(content) : content], compression);
  return { data: Buffer.concat([...parts]), header };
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

export type Bytes = AsyncIterable<Uint8Array> | Iterable<Uint8Array>;

/** Contenu décompressé, morceau par morceau ; un petit fichier qui se déplierait sans fin est arrêté à `max`. */
async function* inflate(source: AsyncIterable<Buffer>, max: number): AsyncGenerator<Buffer> {
  const gz = createGunzip();
  const failed = (e: unknown) => (PosError.is(e) ? e : copyError('altered'));
  let ready: Buffer[] = [];
  let total = 0;
  gz.on('data', (part: Buffer) => {
    total += part.length;
    if (total > max) gz.destroy(copyError('tooBig'));
    else ready.push(part);
  });
  const ended = new Promise<void>((done, fail) => gz.once('end', done).once('error', fail));
  ended.catch(() => undefined);
  try {
    for await (const chunk of source) {
      await Promise.race([new Promise<void>((done, fail) => gz.write(chunk, (e) => (e ? fail(failed(e)) : done()))), ended.catch((e: unknown) => Promise.reject(failed(e)))]);
      yield* ready;
      ready = [];
    }
    gz.end();
    await ended.catch((e: unknown) => Promise.reject(failed(e)));
    yield* ready;
  } finally {
    gz.destroy();
  }
}

/**
 * Ouvre un fichier chiffré de `size` octets, lu par morceaux. `maxContent` borne le contenu avant déchiffrement comme à la décompression.
 * Tout refus est une erreur (`details.reason`), à l'ouverture ou pendant la lecture de `content` : tant que `content` n'est pas lu
 * jusqu'au bout, rien ne prouve que le fichier est entier. Une erreur de `source` est rendue telle quelle.
 */
export async function openSealed(source: Bytes, size: number, ring: ProjectKeyring, kind: ProjectSealedKind, maxContent: number): Promise<{ header: ProjectSealedHeader; content: AsyncGenerator<Buffer> }> {
  if (size > sealedMaxBytes(maxContent)) throw copyError('tooBig');
  const input = (async function* () {
    yield* source;
  })();
  let held: Buffer = Buffer.alloc(0);
  /** Lit jusqu'à avoir `n` octets, ou la fin. */
  const fill = async (n: number): Promise<void> => {
    const parts: Uint8Array[] = [held];
    let length = held.length;
    while (length < n) {
      const next = await input.next();
      if (next.done) break;
      parts.push(next.value);
      length += next.value.length;
    }
    if (parts.length > 1) held = Buffer.concat(parts);
  };
  await fill(PROJECT_SEALED_HEADER_MAX_BYTES);
  const { header, line } = readSealedHeader(held);
  if (header.folderId !== ring.folderId || header.projectId !== ring.projectId) throw copyError('otherFolder');
  if (header.kind !== kind) throw copyError('notSealed');
  const key = fileKey(ring, header);
  held = held.subarray(line.length);
  const step = header.chunkBytes + TAG_BYTES;
  const plain = (async function* (): AsyncGenerator<Buffer> {
    let total = 0;
    for (let i = 0; ; i++) {
      // Un octet de plus que le bloc : c'est lui qui dit qu'il en vient un autre.
      await fill(step + 1);
      const last = held.length <= step;
      const chunk = held.subarray(0, step);
      if (chunk.length < TAG_BYTES) throw copyError('altered');
      let opened: Buffer;
      try {
        const d = createDecipheriv('aes-256-gcm', key, nonceOf(i), { authTagLength: TAG_BYTES });
        d.setAAD(chunkAad(line, i, last));
        d.setAuthTag(chunk.subarray(chunk.length - TAG_BYTES));
        opened = Buffer.concat([d.update(chunk.subarray(0, chunk.length - TAG_BYTES)), d.final()]);
      } catch {
        throw copyError('altered');
      }
      total += opened.length;
      if (total > sealedMaxBytes(maxContent) || (header.compression === 'none' && total > maxContent)) throw copyError('tooBig');
      yield opened;
      if (last) return;
      held = held.subarray(step);
    }
  })();
  return { header, content: header.compression === 'none' ? plain : inflate(plain, maxContent) };
}

/** Contenu entier d'un fichier chiffré déjà en mémoire. */
export async function openSealedFile(bytes: Uint8Array, ring: ProjectKeyring, kind: ProjectSealedKind, maxContent: number): Promise<{ content: Buffer; header: ProjectSealedHeader }> {
  const { header, content } = await openSealed([bytes], bytes.length, ring, kind, maxContent);
  const parts: Buffer[] = [];
  for await (const part of content) parts.push(part);
  return { content: Buffer.concat(parts), header };
}

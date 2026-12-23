/**
 * Son en cours d'enregistrement (D-500 ; format : `docs/formats/MAGASIN.md`) : une ligne d'en-tête en clair, puis chaque morceau reçu, fermé
 * à part et vidé sur le disque avant d'être acquitté. Après un arrêt brutal, tout morceau acquitté se relit ; un morceau abîmé n'emporte que
 * lui, un lecteur de sons saute le trou. Le premier porte la description du son : sans lui, aucun lecteur n'ouvre le reste. Sa taille et son empreinte ne sont
 * connues qu'à la fin : le contenu rejoint alors le magasin, et ce fichier part.
 *
 * Un fichier laissé par une version d'avant est en clair : il se lit tel quel.
 */
import { randomBytes } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import { z } from 'zod';
import { UUID_PATTERN } from '../../core/domain/ids';
import { createAppendWriter, type AppendWriter } from '../util/files';
import { BLOCK_TAG_BYTES, openBlock, sealBlock } from '../util/sealed-blocks';
import type { ContentsKey } from '../workspace/contents-key';
import { deriveKey, readFully, storedError, STORED_BLOCK_BYTES, type BytesSource } from './sealed-content';

export const STREAM_FORMAT = 'project-os/workspace-stream';
export const STREAM_VERSION = 1;
const HEADER_MAX_BYTES = 4 * 1024;
/** Devant chaque morceau fermé : sa longueur, puis son numéro. */
const PART_HEAD_BYTES = 8;
/** Un morceau du micro fait 1 Mio au plus ; au-delà de cette taille, une longueur lue est abîmée. */
const PART_MAX_BYTES = 16 * 1024 * 1024;
/** Après un morceau abîmé, le suivant porte un numéro proche : une écriture refusée en saute un. */
const INDEX_MAX_JUMP = 1000;
const SCAN_BYTES = 1024 * 1024;
const NOTHING = Buffer.alloc(0);
const START = Buffer.from(`{"format":"${STREAM_FORMAT}"`, 'utf8');
/** Premiers octets d'un son du micro, WebM ou Ogg : un fichier en clair commence par là. Sinon, c'est un en-tête abîmé. */
const CLEAR_STARTS = [Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('OggS')];
const READ_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

const headerSchema = z.strictObject({
  format: z.literal(STREAM_FORMAT),
  formatVersion: z.literal(STREAM_VERSION),
  keyId: z.string().regex(UUID_PATTERN),
  salt: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
  cipher: z.literal('aes-256-gcm'),
});
type StreamHeader = z.infer<typeof headerSchema>;
const partsKey = (key: ContentsKey, h: StreamHeader): Buffer => deriveKey(key, Buffer.from(h.salt, 'base64'), 'enregistrement', h.format, h.formatVersion, h.keyId);

/** Écrit les morceaux d'un son dans `<target>.project-os-partial`. `maxBytes` : taille du son. */
export async function createSealedWriter(key: ContentsKey, target: string, opts: { failure: string; maxBytes: number }): Promise<AppendWriter> {
  const header: StreamHeader = { format: STREAM_FORMAT, formatVersion: STREAM_VERSION, keyId: key.keyId, salt: randomBytes(32).toString('base64'), cipher: 'aes-256-gcm' };
  const line = Buffer.from(`${JSON.stringify(header)}\n`, 'utf8');
  const own = partsKey(key, header);
  let index = 0;
  return createAppendWriter(target, {
    ...opts,
    head: line,
    seal: (chunk) => {
      const sealed = sealBlock(own, line, index, false, chunk);
      const head = Buffer.alloc(PART_HEAD_BYTES);
      head.writeUInt32BE(sealed.length);
      head.writeUInt32BE(index, 4);
      // Un numéro ne sert qu'une fois, même si l'écriture échoue et que le morceau revient.
      index += 1;
      return Buffer.concat([head, sealed]);
    },
  });
}

/**
 * Morceaux d'un son, dans l'ordre. `complete` devient faux quand un morceau abîmé, ou coupé par un arrêt, est sauté ; `startLost`, quand rien de
 * lisible ne le précédait.
 */
export interface StreamRead {
  blocks: Generator<Buffer, void>;
  complete: boolean;
  startLost: boolean;
}

export function readStream(key: ContentsKey, path: string): StreamRead {
  const read: StreamRead = { blocks: parts(), complete: true, startLost: false };
  return read;

  function* parts(): Generator<Buffer, void> {
    const fd = openSync(path, READ_FLAGS);
    try {
      const st = fstatSync(fd);
      if (!st.isFile()) throw storedError('altered');
      const line = headerLine(fd, st.size);
      if (line === null) {
        yield* clearParts(fd);
        return;
      }
      const header = headerSchema.safeParse(parsed(line));
      if (!header.success) throw storedError('altered');
      if (header.data.keyId !== key.keyId) throw storedError('otherKey');
      const own = partsKey(key, header.data);
      const openAt = (at: number, next: number): { plain: Buffer; index: number; end: number } | null => {
        const part = partAt(fd, at, st.size);
        if (part === null || part.index < next || part.index > next + INDEX_MAX_JUMP) return null;
        const sealed = Buffer.allocUnsafe(part.length);
        const plain = readFully(fd, sealed, at + PART_HEAD_BYTES) ? openBlock(own, line, part.index, false, sealed) : null;
        return plain && { plain, index: part.index, end: at + PART_HEAD_BYTES + part.length };
      };
      let at = line.length;
      for (let next = 0; at < st.size; ) {
        let found = openAt(at, next);
        if (found === null) {
          read.complete = false;
          if (next === 0) read.startLost = true;
          // Sa longueur peut être abîmée elle aussi : le morceau suivant se cherche octet par octet.
          for (const candidate of partsAfter(fd, at, st.size, next)) {
            found = candidate === null ? null : openAt(candidate, next);
            if (found !== null) break;
            if (candidate === null) yield NOTHING;
          }
          if (found === null) return;
        }
        at = found.end;
        next = found.index + 1;
        yield found.plain;
      }
    } finally {
      closeSync(fd);
    }
  }
}

/** Positions, après `at`, où un morceau peut commencer : longueur et numéro plausibles. `null` : rien dans ces octets, l'appelant peut souffler. */
function* partsAfter(fd: number, at: number, size: number, next: number): Generator<number | null, void> {
  const seen = Buffer.allocUnsafe(SCAN_BYTES + PART_HEAD_BYTES);
  for (let from = at + 1; from + PART_HEAD_BYTES <= size; from += SCAN_BYTES) {
    const n = readSync(fd, seen, 0, Math.min(seen.length, size - from), from);
    for (let i = 0; i < SCAN_BYTES && i + PART_HEAD_BYTES <= n; i += 1) {
      const index = seen.readUInt32BE(i + 4);
      if (index >= next && index <= next + INDEX_MAX_JUMP && plausible(seen.readUInt32BE(i), from + i, size)) yield from + i;
    }
    yield null;
  }
}

function* clearParts(fd: number): Generator<Buffer, void> {
  for (;;) {
    const block = Buffer.allocUnsafe(STORED_BLOCK_BYTES);
    const n = readSync(fd, block, 0, block.length, null);
    if (n === 0) return;
    yield block.subarray(0, n);
  }
}

/** Octets de son que porte ce fichier, d'après la longueur de ses morceaux entiers : rien n'est déchiffré. S'arrête à une longueur abîmée. */
export function streamSize(path: string): number {
  const fd = openSync(path, READ_FLAGS);
  try {
    const { size } = fstatSync(fd);
    const line = headerLine(fd, size);
    if (line === null) return size;
    let bytes = 0;
    for (let at = line.length; at < size; ) {
      const part = partAt(fd, at, size);
      if (part === null) break;
      bytes += part.length - BLOCK_TAG_BYTES;
      at += PART_HEAD_BYTES + part.length;
    }
    return bytes;
  } finally {
    closeSync(fd);
  }
}

/** Ligne d'en-tête ; `null` : fichier en clair d'une version d'avant. Un arrêt pendant sa création laisse un en-tête coupé : aucun son. */
function headerLine(fd: number, size: number): Buffer | null {
  const start = Buffer.alloc(Math.min(HEADER_MAX_BYTES, size));
  if (!readFully(fd, start, 0)) throw storedError('altered');
  const common = Math.min(START.length, start.length);
  if (CLEAR_STARTS.some((clear) => start.subarray(0, clear.length).equals(clear))) return null;
  if (!start.subarray(0, common).equals(START.subarray(0, common))) throw storedError('altered');
  const eol = start.indexOf('\n');
  return eol < 0 ? start : Buffer.from(start.subarray(0, eol + 1));
}

function parsed(line: Buffer): unknown {
  try {
    return JSON.parse(line.toString('utf8'));
  } catch {
    return null;
  }
}

const plausible = (length: number, at: number, size: number): boolean => length >= BLOCK_TAG_BYTES && length <= PART_MAX_BYTES && at + PART_HEAD_BYTES + length <= size;

/** Longueur et numéro du morceau fermé posé à `at` ; `null` : longueur abîmée, ou morceau coupé. */
function partAt(fd: number, at: number, size: number): { length: number; index: number } | null {
  const head = Buffer.alloc(PART_HEAD_BYTES);
  if (!readFully(fd, head, at)) return null;
  const length = head.readUInt32BE();
  return plausible(length, at, size) ? { length, index: head.readUInt32BE(4) } : null;
}

/** Les blocs, donnés dans l'ordre, à qui demande des positions qui se suivent (`sealStored`). */
export function inOrder(blocks: Iterator<Buffer, void>): BytesSource {
  let left: Buffer = Buffer.alloc(0);
  return (into) => {
    for (let done = 0; done < into.length; ) {
      if (left.length === 0) {
        const next = blocks.next();
        if (next.done) return false;
        left = next.value;
        continue;
      }
      const n = left.copy(into, done);
      done += n;
      left = left.subarray(n);
    }
    return true;
  };
}

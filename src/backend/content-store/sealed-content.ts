/**
 * Contenu chiffré du magasin de l'Espace de travail (D-500 ; format : `docs/formats/MAGASIN.md`) : une ligne d'en-tête en clair, puis des
 * blocs AES-256-GCM de 1 Mio. Le contenu n'est pas compressé : sa taille se lit dans l'en-tête et se vérifie sans rien déchiffrer, et une
 * partie se lit sans le reste.
 *
 * Le nom d'un contenu est tiré de son empreinte avec une clé. Ni ce nom ni l'en-tête ne disent l'empreinte, un titre ou une date.
 */
import { createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync } from 'node:fs';
import { z } from 'zod';
import { SHA256_HEX } from '../../core/contracts/capture';
import { PosError } from '../../core/contracts/errors';
import { UUID_PATTERN } from '../../core/domain/ids';
import { readSync } from '../util/fs';
import { BLOCK_TAG_BYTES, openBlock, releaseBlock, sealBlock } from '../util/sealed-blocks';
import { CONTENTS_KEY_BYTES, type ContentsKey } from '../workspace/contents-key';

export const STORED_FORMAT = 'project-os/workspace-content';
export const STORED_VERSION = 1;
export const STORED_BLOCK_BYTES = 1024 * 1024;
const HEADER_MAX_BYTES = 4 * 1024;
const SALT_BYTES = 32;
const EOL = 10;
/** Jamais à travers un lien, jamais bloqué par une FIFO, quand le système l'offre. */
const READ_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

const headerSchema = z.strictObject({
  format: z.literal(STORED_FORMAT),
  formatVersion: z.literal(STORED_VERSION),
  name: z.string().regex(SHA256_HEX),
  keyId: z.string().regex(UUID_PATTERN),
  /** Sel de la clé propre à ce fichier : 32 octets en base64. */
  salt: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
  cipher: z.literal('aes-256-gcm'),
  blockBytes: z.literal(STORED_BLOCK_BYTES),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});
type StoredHeader = z.infer<typeof headerSchema>;

export type StoredRefusal = 'missing' | 'altered' | 'otherKey' | 'tooNew';
const PHRASES: Record<StoredRefusal, string> = {
  missing: 'Ce contenu manque dans l’Espace de travail.',
  altered: 'Ce contenu est abîmé dans l’Espace de travail : il n’est pas rendu.',
  otherKey: 'Ce contenu vient d’un autre Espace de travail : il n’est pas rendu.',
  tooNew: 'Ce contenu a été écrit par une version plus récente du logiciel. Mettez le logiciel à jour pour le lire.',
};
export const storedError = (reason: StoredRefusal): PosError => new PosError(reason === 'missing' ? 'NOT_FOUND' : reason === 'tooNew' ? 'UNSUPPORTED' : 'WORKSPACE_INVALID', PHRASES[reason], { reason });

/** Clé tirée de celle du magasin pour un seul usage. */
export const deriveKey = (key: ContentsKey, salt: Uint8Array, ...use: (string | number)[]): Buffer => Buffer.from(hkdfSync('sha256', key.key, salt, JSON.stringify(['project-os/magasin/1', ...use]), CONTENTS_KEY_BYTES));

function requireSha(sha256: string): string {
  if (!SHA256_HEX.test(sha256)) throw new PosError('VALIDATION', 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).');
  return sha256;
}

/** Nom du contenu d'empreinte `sha256`, le même à chaque fois : un contenu n'est rangé qu'une fois. */
export const storedName = (key: ContentsKey, sha256: string): string => createHmac('sha256', deriveKey(key, Buffer.alloc(0), 'nom', key.keyId)).update(requireSha(sha256), 'hex').digest('hex');

const fileKey = (key: ContentsKey, h: StoredHeader): Buffer => deriveKey(key, Buffer.from(h.salt, 'base64'), 'contenu', h.format, h.formatVersion, h.keyId, h.name, h.size);
const blockCount = (size: number): number => Math.max(1, Math.ceil(size / STORED_BLOCK_BYTES));

/** D'où viennent les octets à fermer : remplit `into` depuis `position` ; faux si la source s'arrête avant. */
export type BytesSource = (into: Buffer, position: number) => boolean;
/** `fd` : ouvert par `util/fs.ts`. */
export const sourceBytes = (fd: number): BytesSource => (into, position) => readFully(fd, into, position);
export const bufferBytes = (bytes: Buffer): BytesSource => (into, position) => bytes.copy(into, 0, position) === into.length;

/**
 * Ferme le contenu lu dans `source`, bloc après bloc. Son empreinte et sa taille sont connues d'avance : un fichier qui a changé depuis qu'elles
 * ont été relevées est refusé après le dernier bloc, et l'appelant ne garde rien.
 */
export function* sealStored(key: ContentsKey, content: { sha256: string; size: number }, source: BytesSource): Generator<Buffer, void> {
  const header: StoredHeader = {
    format: STORED_FORMAT,
    formatVersion: STORED_VERSION,
    name: storedName(key, content.sha256),
    keyId: key.keyId,
    salt: randomBytes(SALT_BYTES).toString('base64'),
    cipher: 'aes-256-gcm',
    blockBytes: STORED_BLOCK_BYTES,
    size: content.size,
  };
  const line = Buffer.from(`${JSON.stringify(header)}\n`, 'utf8');
  yield line;
  const own = fileKey(key, header);
  const hash = createHash('sha256');
  const count = blockCount(content.size);
  const block = Buffer.allocUnsafe(Math.min(STORED_BLOCK_BYTES, content.size));
  for (let i = 0; i < count; i++) {
    const start = i * STORED_BLOCK_BYTES;
    const plain = block.subarray(0, Math.min(STORED_BLOCK_BYTES, content.size - start));
    if (!source(plain, start)) throw changed();
    hash.update(plain);
    yield sealBlock(own, line, i, i === count - 1, plain);
  }
  if (hash.digest('hex') !== content.sha256) throw changed();
}
const changed = () => new PosError('CONFLICT', 'Le fichier a changé pendant sa copie : rien n’est gardé. Recommencez.');

/** Remplit `into` depuis `position` ; faux si le fichier s'arrête avant. */
export function readFully(fd: number, into: Buffer, position: number): boolean {
  for (let done = 0; done < into.length; ) {
    const n = readSync(fd, into, done, into.length - done, position + done);
    if (n === 0) return false;
    done += n;
  }
  return true;
}

/**
 * Contenu chiffré ouvert en lecture, entier ou par parties, sans copie sur le disque. Chaque bloc est contrôlé avant d'être rendu ; l'en-tête
 * et la taille du fichier le sont à l'ouverture.
 */
export class StoredReader {
  readonly size: number;
  private readonly count: number;
  /** Derniers blocs ouverts : un lecteur d'archive revient souvent sur le même. */
  private readonly recent = new Map<number, Buffer>();
  /** Bloc lu sur le disque, pas encore ouvert. */
  private sealed: Buffer | null = null;

  private constructor(
    private readonly fd: number,
    private readonly line: Buffer,
    private readonly key: Buffer,
    size: number,
  ) {
    this.size = size;
    this.count = blockCount(size);
  }

  /** `sha256` : le contenu attendu. Un autre contenu du magasin, posé sous son nom, est refusé. */
  static open(key: ContentsKey, path: string, sha256: string): StoredReader {
    let fd: number;
    try {
      fd = openSync(path, READ_FLAGS);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw storedError('missing');
      // Un lien à la place du contenu.
      if ((e as NodeJS.ErrnoException).code === 'ELOOP') throw storedError('altered');
      throw e;
    }
    try {
      const st = fstatSync(fd);
      if (!st.isFile()) throw storedError('altered');
      const { header, line } = readHeader(fd, st.size);
      if (header.keyId !== key.keyId) throw storedError('otherKey');
      if (header.name !== storedName(key, sha256)) throw storedError('altered');
      if (st.size !== line.length + header.size + blockCount(header.size) * BLOCK_TAG_BYTES) throw storedError('altered');
      return new StoredReader(fd, line, fileKey(key, header), header.size);
    } catch (e) {
      closeSync(fd);
      throw e;
    }
  }

  private block(index: number): Buffer {
    const known = this.recent.get(index);
    if (known) return known;
    const plain = this.opened(index);
    if (this.recent.size >= 4) {
      const [oldest, block] = this.recent.entries().next().value!;
      this.recent.delete(oldest);
      releaseBlock(block);
    }
    this.recent.set(index, plain);
    return plain;
  }

  /** Bloc lu, contrôlé et ouvert, à la charge de l'appelant. */
  private opened(index: number): Buffer {
    const sealed = (this.sealed ??= Buffer.allocUnsafe(Math.min(STORED_BLOCK_BYTES, this.size) + BLOCK_TAG_BYTES)).subarray(0, Math.min(STORED_BLOCK_BYTES, this.size - index * STORED_BLOCK_BYTES) + BLOCK_TAG_BYTES);
    const whole = readFully(this.fd, sealed, this.line.length + index * (STORED_BLOCK_BYTES + BLOCK_TAG_BYTES));
    const plain = whole ? openBlock(this.key, this.line, index, index === this.count - 1, sealed) : null;
    if (plain === null) throw storedError('altered');
    return plain;
  }

  /** Remplit `into` depuis `position`. */
  readInto(into: Buffer, position: number): void {
    if (position < 0 || position + into.length > this.size) throw new RangeError('Lecture hors du contenu.');
    for (let done = 0; done < into.length; ) {
      const at = position + done;
      done += this.block(Math.floor(at / STORED_BLOCK_BYTES)).copy(into, done, at % STORED_BLOCK_BYTES);
    }
  }

  /** Tout le contenu, bloc après bloc. Un contenu vide est contrôlé aussi. */
  *blocks(): Generator<Buffer, void> {
    for (let i = 0; i < this.count; i++) yield this.opened(i);
  }

  close(): void {
    this.recent.clear();
    closeSync(this.fd);
  }
}

function readHeader(fd: number, size: number): { header: StoredHeader; line: Buffer } {
  const start = Buffer.alloc(Math.min(HEADER_MAX_BYTES, size));
  const eol = readFully(fd, start, 0) ? start.indexOf(EOL) : -1;
  if (eol < 0) throw storedError('altered');
  const line = Buffer.from(start.subarray(0, eol + 1));
  let raw: unknown;
  try {
    raw = JSON.parse(line.toString('utf8'));
  } catch {
    throw storedError('altered');
  }
  const head = raw as { format?: unknown; formatVersion?: unknown } | null;
  if (head?.format === STORED_FORMAT && Number.isInteger(head.formatVersion) && (head.formatVersion as number) > STORED_VERSION) throw storedError('tooNew');
  const parsed = headerSchema.safeParse(raw);
  if (!parsed.success) throw storedError('altered');
  return { header: parsed.data, line };
}

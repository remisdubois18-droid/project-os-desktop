/**
 * Archive ZIP en flux pour les sauvegardes (chantier A) : mémoire bornée quelle que soit la taille des
 * fichiers, ZIP64 au-delà de 4 Gio ou de 65 535 entrées, lecture des archives existantes (v1, non ZIP64).
 *
 * Écriture : chaque fichier est lu par blocs de 256 Kio ; chaque bloc est compressé indépendamment
 * (`deflateRawSync` + vidage complet) et les blocs sont concaténés en un flux « deflate » unique et
 * standard, lisible par tout outil ZIP. L'écriture est un générateur : le pilote asynchrone rend la
 * main à la boucle d'événements entre deux blocs (interface réactive, annulation possible), y compris
 * pour la sauvegarde automatique avant migration depuis l'écart EC-25.
 *
 * Lecture : répertoire central (ZIP64 compris) contrôlé ; contenu décompressé en flux avec contrôle
 * de la taille déclarée, du CRC-32 et, par l'appelant, de l'empreinte SHA-256.
 *
 * Remarque : `src/backend/util/zip.ts` (utilitaire partagé, responsable coordination) reste inchangé ;
 * ce module peut le remplacer à terme (demande au coordinateur).
 */
import { createHash } from 'node:crypto';
import { createReadStream, closeSync, fstatSync, fsyncSync, openSync, readSync, writeSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { constants, crc32, createInflateRaw, deflateRawSync } from 'node:zlib';
import { PosError } from '../../../core/contracts/errors';
import { READ_NONBLOCK } from '../../util/bounded-file';

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;
const SIG_Z64_END = 0x06064b50;
const SIG_Z64_LOCATOR = 0x07064b50;
const SIG_DATA_DESCRIPTOR = 0x08074b50;
const FLAG_UTF8 = 0x0800;
/** Bit 3 : CRC et tailles annoncés dans un descripteur après les données (écriture en un seul passage). */
const FLAG_DATA_DESCRIPTOR = 0x0008;
export const METHOD_STORE = 0;
export const METHOD_DEFLATE = 8;
const U32 = 0xffffffff;
const U16 = 0xffff;
/** Taille des blocs lus, compressés et écrits (mémoire utilisée par entrée ≈ 2 blocs). */
export const CHUNK = 256 * 1024;
/** Au-delà, l'entrée est écrite en ZIP64 dès l'en-tête local (la taille compressée peut dépasser l'originale). */
const Z64_ENTRY_THRESHOLD = U32 - 64 * CHUNK;

export const corrupted = (detail: string) =>
  new PosError('WORKSPACE_INVALID', 'L’archive est endommagée ou tronquée : elle ne peut pas être utilisée.', { detail });

function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/* =================================================================== Écriture */

interface Record_ {
  name: Buffer;
  crc: number;
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
  time: number;
  date: number;
  zip64: boolean;
}

/** Source d'une entrée : un fichier du disque (lu par blocs), un contenu en mémoire (petit), ou un contenu gardé, déchiffré par blocs. */
export type EntrySource = { kind: 'file'; path: string; size: number } | { kind: 'buffer'; data: Buffer } | { kind: 'blocks'; size: number; read: () => Iterable<Buffer> };

/** Pas élémentaire de l'écriture, pour la progression et l'annulation. */
export interface WriteStep {
  entry: string;
  bytes: number;
}

export interface WrittenEntry {
  name: string;
  size: number;
  compressedSize: number;
  crc: number;
  dataOffset: number;
  /** SHA-256 des octets compressés écrits (relecture de contrôle sur le disque). */
  payloadSha256: string;
}

/**
 * Puits d'écriture d'un fichier ZIP (SEC-01) : reçoit les octets au fil de l'écriture, en un seul
 * passage — le flux ne peut pas être relu pour compléter les en-têtes locaux, donc l'écrivain émet
 * alors des descripteurs de données (bit 3) et le puits termine le fichier (`finish` appelé après le
 * répertoire central). Sert au chiffrement POSENC : le ZIP n'existe jamais en clair sur disque.
 */
export interface ZipSink {
  write(buf: Buffer): void;
  /** Termine le flux après le répertoire central (ex. bloc GCM final). */
  finish(): void;
  fsync(): void;
  close(): void;
}

export class StreamZipWriter {
  private readonly fd: number | null;
  private readonly sink: ZipSink | null;
  private offset = 0;
  private readonly records: Record_[] = [];
  private closed = false;
  readonly written: WrittenEntry[] = [];

  /**
   * `forceZip64` : écrit les structures ZIP64 même pour une petite archive (contrôle de compatibilité).
   * `sink` : puits en un seul passage (chiffrement) — le descripteur de fichier n'est pas ouvert ici
   * mais par le puits, et les en-têtes locaux sont suivis d'un descripteur de données.
   */
  constructor(
    path: string,
    private readonly opts: { forceZip64?: boolean; sink?: ZipSink } = {},
  ) {
    this.sink = opts.sink ?? null;
    this.fd = this.sink === null ? openSync(path, 'wx') : null;
  }

  private write(buf: Buffer): void {
    if (this.sink !== null) {
      this.sink.write(buf);
    } else {
      let done = 0;
      while (done < buf.length) done += writeSync(this.fd!, buf, done, buf.length - done);
    }
    this.offset += buf.length;
  }

  private writeAt(buf: Buffer, position: number): void {
    if (this.sink !== null) throw new Error('writeAt impossible en écriture à puits unique');
    let done = 0;
    while (done < buf.length) done += writeSync(this.fd!, buf, done, buf.length - done, position + done);
  }

  /**
   * Ajoute une entrée. Générateur : un pas par bloc écrit. `onChunk` reçoit chaque bloc non compressé
   * (calcul de l'empreinte SHA-256 par l'appelant, sans relire le fichier).
   */
  *add(name: string, source: EntrySource, mtime: Date, onChunk?: (chunk: Buffer) => void): Generator<WriteStep, WrittenEntry> {
    const nameBuf = Buffer.from(name, 'utf8');
    const expected = source.kind === 'buffer' ? source.data.length : source.size;
    const zip64 = !!this.opts.forceZip64 || expected >= Z64_ENTRY_THRESHOLD;
    const { time, date } = dosDateTime(mtime);

    const chunks = readChunks(source);
    const first = chunks.next();
    const firstChunk = first.done ? Buffer.alloc(0) : first.value;
    // Méthode décidée sur un essai de compression du premier bloc : données déjà compressées
    // (images, documents Office) → stockées telles quelles.
    const method = storedWithoutCompression(firstChunk) ? METHOD_STORE : METHOD_DEFLATE;

    const headerOffset = this.offset;
    // Écriture à puits unique (chiffrement) : pas de retour en arrière → CRC et tailles partent dans
    // un descripteur de données après le contenu (bit 3), et l'en-tête local les annonce à zéro.
    const descriptor = this.sink !== null;
    const extra = zip64 ? Buffer.alloc(20) : Buffer.alloc(0);
    if (zip64) {
      extra.writeUInt16LE(0x0001, 0);
      extra.writeUInt16LE(16, 2);
    }
    const header = Buffer.alloc(30);
    header.writeUInt32LE(SIG_LOCAL, 0);
    header.writeUInt16LE(zip64 ? 45 : 20, 4);
    header.writeUInt16LE(descriptor ? FLAG_UTF8 | FLAG_DATA_DESCRIPTOR : FLAG_UTF8, 6);
    header.writeUInt16LE(method, 8);
    header.writeUInt16LE(time, 10);
    header.writeUInt16LE(date, 12);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(extra.length, 28);
    this.write(header);
    this.write(nameBuf);
    this.write(extra);
    const dataOffset = this.offset;

    let crc = 0;
    let size = 0;
    let compressedSize = 0;
    const payload = createHash('sha256');
    const emit = (raw: Buffer, isLast: boolean) => {
      crc = crc32(raw, crc);
      size += raw.length;
      onChunk?.(raw);
      // Blocs compressés indépendamment ; seul le dernier porte la marque de fin du flux deflate.
      const out = method === METHOD_STORE ? raw : deflateRawSync(raw, { finishFlush: isLast ? constants.Z_FINISH : constants.Z_FULL_FLUSH });
      this.write(out);
      payload.update(out);
      compressedSize += out.length;
    };

    if (first.done) {
      emit(firstChunk, true);
      yield { entry: name, bytes: 0 };
    } else {
      let current: Buffer = first.value;
      for (;;) {
        const next = chunks.next();
        emit(current, !!next.done);
        yield { entry: name, bytes: current.length };
        if (next.done) break;
        current = next.value;
      }
    }
    if (source.kind !== 'buffer' && size !== source.size) {
      throw new PosError('CONFLICT', `Le fichier ${name} a été modifié pendant la sauvegarde. Recommencez la sauvegarde.`, { path: name });
    }
    if (!zip64 && (compressedSize >= U32 || size >= U32)) {
      throw new PosError('CONFLICT', `Le fichier ${name} a grossi pendant la sauvegarde. Recommencez la sauvegarde.`, { path: name });
    }

    if (descriptor) {
      // Descripteur de données (signature + CRC + tailles) : l'en-tête local reste à zéro.
      const dd = Buffer.alloc(zip64 ? 28 : 16);
      dd.writeUInt32LE(SIG_DATA_DESCRIPTOR, 0);
      dd.writeUInt32LE(crc, 4);
      if (zip64) {
        dd.writeBigUInt64LE(BigInt(compressedSize), 8);
        dd.writeBigUInt64LE(BigInt(size), 16);
      } else {
        dd.writeUInt32LE(compressedSize, 8);
        dd.writeUInt32LE(size, 12);
      }
      this.write(dd);
    } else {
      // Complète l'en-tête local (CRC et tailles connus après écriture).
      const fix = Buffer.alloc(12);
      fix.writeUInt32LE(crc, 0);
      fix.writeUInt32LE(zip64 ? U32 : compressedSize, 4);
      fix.writeUInt32LE(zip64 ? U32 : size, 8);
      this.writeAt(fix, headerOffset + 14);
      if (zip64) {
        const sizes = Buffer.alloc(16);
        sizes.writeBigUInt64LE(BigInt(size), 0);
        sizes.writeBigUInt64LE(BigInt(compressedSize), 8);
        this.writeAt(sizes, headerOffset + 30 + nameBuf.length + 4);
      }
    }
    const rec: Record_ = { name: nameBuf, crc, method, compressedSize, size, offset: headerOffset, time, date, zip64: zip64 || headerOffset >= U32 };
    this.records.push(rec);
    const written = { name, size, compressedSize, crc, dataOffset, payloadSha256: payload.digest('hex') };
    this.written.push(written);
    return written;
  }

  /** Écrit le répertoire central (ZIP64 si nécessaire), force l'écriture sur disque et ferme le fichier. */
  finish(): void {
    const cdStart = this.offset;
    for (const r of this.records) {
      const extra = r.zip64 ? Buffer.alloc(28) : Buffer.alloc(0);
      if (r.zip64) {
        extra.writeUInt16LE(0x0001, 0);
        extra.writeUInt16LE(24, 2);
        extra.writeBigUInt64LE(BigInt(r.size), 4);
        extra.writeBigUInt64LE(BigInt(r.compressedSize), 12);
        extra.writeBigUInt64LE(BigInt(r.offset), 20);
      }
      const h = Buffer.alloc(46);
      h.writeUInt32LE(SIG_CENTRAL, 0);
      h.writeUInt16LE((3 << 8) | (r.zip64 ? 45 : 20), 4);
      h.writeUInt16LE(r.zip64 ? 45 : 20, 6);
      h.writeUInt16LE(FLAG_UTF8 | (this.sink !== null ? FLAG_DATA_DESCRIPTOR : 0), 8);
      h.writeUInt16LE(r.method, 10);
      h.writeUInt16LE(r.time, 12);
      h.writeUInt16LE(r.date, 14);
      h.writeUInt32LE(r.crc, 16);
      h.writeUInt32LE(r.zip64 ? U32 : r.compressedSize, 20);
      h.writeUInt32LE(r.zip64 ? U32 : r.size, 24);
      h.writeUInt16LE(r.name.length, 28);
      h.writeUInt16LE(extra.length, 30);
      h.writeUInt32LE((0o100644 << 16) >>> 0, 38);
      h.writeUInt32LE(r.zip64 ? U32 : r.offset, 42);
      this.write(h);
      this.write(r.name);
      this.write(extra);
    }
    const cdSize = this.offset - cdStart;
    const count = this.records.length;
    const zip64 = !!this.opts.forceZip64 || count >= U16 || cdStart >= U32 || cdSize >= U32 || this.records.some((r) => r.zip64);
    if (zip64) {
      const z64EndOffset = this.offset;
      const z = Buffer.alloc(56);
      z.writeUInt32LE(SIG_Z64_END, 0);
      z.writeBigUInt64LE(44n, 4);
      z.writeUInt16LE((3 << 8) | 45, 12);
      z.writeUInt16LE(45, 14);
      z.writeBigUInt64LE(BigInt(count), 24);
      z.writeBigUInt64LE(BigInt(count), 32);
      z.writeBigUInt64LE(BigInt(cdSize), 40);
      z.writeBigUInt64LE(BigInt(cdStart), 48);
      this.write(z);
      const loc = Buffer.alloc(20);
      loc.writeUInt32LE(SIG_Z64_LOCATOR, 0);
      loc.writeBigUInt64LE(BigInt(z64EndOffset), 8);
      loc.writeUInt32LE(1, 16);
      this.write(loc);
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(SIG_END, 0);
    end.writeUInt16LE(zip64 ? U16 : count, 8);
    end.writeUInt16LE(zip64 ? U16 : count, 10);
    end.writeUInt32LE(zip64 ? U32 : cdSize, 12);
    end.writeUInt32LE(zip64 ? U32 : cdStart, 16);
    this.write(end);
    if (this.sink !== null) {
      this.sink.finish();
      this.sink.fsync();
    } else {
      fsyncSync(this.fd!);
    }
    this.close();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.sink !== null) this.sink.close();
    else closeSync(this.fd!);
  }
}

/** Vrai si un fichier dont voici le premier bloc est copié tel quel (la compression ne gagnerait rien). */
export function storedWithoutCompression(firstChunk: Buffer): boolean {
  return firstChunk.length > 0 && deflateRawSync(firstChunk).length >= firstChunk.length * 0.97;
}

/** Contenu d'une source, bloc après bloc. */
export function* readChunks(source: EntrySource): Generator<Buffer> {
  if (source.kind === 'blocks') {
    yield* source.read();
    return;
  }
  if (source.kind === 'buffer') {
    for (let i = 0; i < source.data.length; i += CHUNK) yield source.data.subarray(i, i + CHUNK);
    return;
  }
  const fd = openSync(source.path, 'r');
  try {
    for (;;) {
      const buf = Buffer.allocUnsafe(CHUNK);
      const n = readSync(fd, buf, 0, CHUNK, null);
      if (n === 0) return;
      yield n === CHUNK ? buf : buf.subarray(0, n);
    }
  } finally {
    closeSync(fd);
  }
}

/* =================================================================== Lecture */

export interface StreamZipEntry {
  name: string;
  size: number;
  compressedSize: number;
  crc: number;
  method: number;
  dataOffset: number;
}

/**
 * Source d'octets d'une archive : un fichier ZIP du disque ou le contenu déchiffré d'un fichier
 * POSENC (`PosencReader`, mêmes formes). Les positions sont celles du contenu **en clair**.
 */
export interface ZipSource {
  /** Taille du contenu (taille du fichier, ou taille déchiffrée pour POSENC). */
  readonly size: number;
  /** Lecture positionnelle bornée (répertoire central, en-têtes locaux). */
  readAt(position: number, length: number): Buffer;
  /** Flux des octets de `[position, position+length)` — lecture d'une entrée (asynchrone). */
  stream(position: number, length: number): AsyncIterable<Buffer>;
  /** Mêmes octets en itérateur synchrone (relecture de contrôle de `createArchive`). */
  chunks(position: number, length: number): Iterable<Buffer>;
  /** Libère les ressources gardées ouvertes (descripteur POSENC) ; sans effet pour un fichier. */
  close(): void;
}

/**
 * Source d'octets d'un fichier ZIP du disque. Le descripteur est gardé ouvert : la lecture du
 * répertoire central fait deux lectures positionnelles par entrée — rouvrir le fichier à chacune
 * coûtait des dizaines de milliers d'ouvertures sur les grosses archives (Windows, indexation).
 */
export class FileZipSource implements ZipSource {
  private readonly fd: number;
  private closed = false;

  constructor(
    readonly path: string,
    readonly size: number,
  ) {
    // Rouvert après le contrôle de `open` : même drapeau non bloquant, type revérifié sur ce descripteur (revue zone 1 m-3).
    this.fd = openSync(path, READ_NONBLOCK);
    if (!fstatSync(this.fd).isFile()) {
      closeSync(this.fd);
      throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier de sauvegarde.', { path });
    }
  }

  /** Mêmes bornes que `readAt` sur chaque voie de lecture : position/longueur hors du fichier = erreur, jamais d'octets ailleurs (revue CH-90). */
  private checkRange(position: number, length: number): void {
    if (this.closed) throw new PosError('INTERNAL', 'Cette source d’archive est fermée : rouvrez le fichier pour lire son contenu.');
    if (position < 0 || length < 0 || position + length > this.size) throw corrupted('lecture hors des bornes du fichier');
  }

  readAt(position: number, length: number): Buffer {
    this.checkRange(position, length);
    return readAt(this.fd, this.size, position, length);
  }

  stream(position: number, length: number): AsyncIterable<Buffer> {
    this.checkRange(position, length);
    if (length === 0) return (async function* () {})();
    // Flux dédié (descripteur propre au flux) : la position partagée conviendrait mal aux lectures concurrentes.
    return createReadStream(this.path, { start: position, end: position + length - 1, highWaterMark: CHUNK });
  }

  *chunks(position: number, length: number): Iterable<Buffer> {
    this.checkRange(position, length);
    const buf = Buffer.allocUnsafe(CHUNK);
    let done = 0;
    while (done < length) {
      let n: number;
      try {
        n = readSync(this.fd, buf, 0, Math.min(CHUNK, length - done), position + done);
      } catch (e) {
        throw corrupted(`lecture impossible : ${e instanceof Error ? e.message : String(e)}`);
      }
      if (n === 0) throw corrupted('fin de fichier inattendue à la relecture');
      done += n;
      yield buf.subarray(0, n);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    closeSync(this.fd);
  }
}

/** Répertoire d'une archive ZIP (ZIP64 compris), contrôlé ; le contenu se lit en flux par `readEntry`. */
export class StreamZipReader {
  readonly entries: StreamZipEntry[];
  readonly path: string;
  readonly fileSize: number;
  private readonly source: ZipSource;

  private constructor(path: string, source: ZipSource) {
    this.path = path;
    this.source = source;
    this.fileSize = source.size;
    try {
      this.entries = readDirectory(source.readAt.bind(source), source.size);
    } catch (e) {
      source.close();
      throw e;
    }
  }

  static open(path: string): StreamZipReader {
    let fd: number;
    try {
      fd = openSync(path, READ_NONBLOCK);
    } catch (e) {
      throw new PosError('NOT_FOUND', 'Le fichier de sauvegarde est introuvable ou illisible.', { path, message: e instanceof Error ? e.message : String(e) });
    }
    let st;
    try {
      st = fstatSync(fd);
      if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier de sauvegarde.', { path });
    } finally {
      closeSync(fd);
    }
    try {
      return new StreamZipReader(path, new FileZipSource(path, st.size));
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw new PosError('NOT_FOUND', 'Le fichier de sauvegarde est introuvable ou illisible.', { path, message: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Lecteur sur une source d'octets quelconque (contenu déchiffré POSENC, mémoire de test…). */
  static fromSource(path: string, source: ZipSource): StreamZipReader {
    return new StreamZipReader(path, source);
  }

  /** Libère la source (descripteur d'un `PosencReader`) ; à appeler après usage. */
  close(): void {
    this.source.close();
  }

  find(name: string): StreamZipEntry | undefined {
    return this.entries.find((e) => e.name === name);
  }

  /** Octets compressés d'une entrée, en itérateur synchrone borné (relecture de contrôle). */
  rawChunks(entry: StreamZipEntry): Iterable<Buffer> {
    return this.source.chunks(entry.dataOffset, entry.compressedSize);
  }

  /**
   * Lit une entrée en flux : `onChunk` reçoit chaque bloc décompressé (asynchrone : écriture sur disque
   * avec contre-pression). Contrôle la taille déclarée et le CRC-32. `signal` interrompt la lecture.
   */
  async readEntry(entry: StreamZipEntry, onChunk: (chunk: Buffer) => void | Promise<void>, signal?: AbortSignal): Promise<void> {
    let crc = 0;
    let size = 0;
    const input = this.source.stream(entry.dataOffset, entry.compressedSize);
    const consume = async (it: AsyncIterable<Buffer>) => {
      for await (const chunk of it) {
        size += chunk.length;
        if (size > entry.size) throw corrupted(`taille décompressée supérieure à la taille déclarée (${entry.name})`);
        crc = crc32(chunk, crc);
        await onChunk(chunk);
      }
    };
    try {
      if (entry.compressedSize === 0) {
        // rien à lire : le contrôle de taille et de CRC ci-dessous valide l'entrée vide
      } else if (entry.method === METHOD_STORE) {
        await pipeline(input, consume, signal ? { signal } : {});
      } else {
        await pipeline(input, createInflateRaw({ chunkSize: 64 * 1024 }), consume, signal ? { signal } : {});
      }
    } catch (e) {
      if (PosError.is(e)) throw e;
      if ((e as { name?: string }).name === 'AbortError') throw e;
      const code = (e as NodeJS.ErrnoException).code ?? '';
      if (code.startsWith('Z_') || code === 'ERR_STREAM_PREMATURE_CLOSE') throw corrupted(`décompression impossible (${entry.name}) : ${(e as Error).message}`);
      throw e;
    }
    if (size !== entry.size) throw corrupted(`taille incorrecte (${entry.name})`);
    if (crc !== entry.crc) throw corrupted(`somme de contrôle incorrecte (${entry.name})`);
  }

  /** Contenu complet d'une petite entrée (manifestes), borné. */
  async readSmall(entry: StreamZipEntry, max = 64 * 1024 * 1024): Promise<Buffer> {
    if (entry.size > max) throw corrupted(`élément trop volumineux (${entry.name})`);
    const parts: Buffer[] = [];
    await this.readEntry(entry, (c) => {
      parts.push(Buffer.from(c));
    });
    return Buffer.concat(parts);
  }
}

function readAt(fd: number, fileSize: number, position: number, length: number): Buffer {
  if (position < 0 || length < 0 || position + length > fileSize) throw corrupted('lecture hors des bornes du fichier');
  const buf = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    let n: number;
    try {
      n = readSync(fd, buf, done, length - done, position + done);
    } catch (e) {
      throw corrupted(`lecture impossible : ${e instanceof Error ? e.message : String(e)}`);
    }
    if (n === 0) throw corrupted('fin de fichier inattendue');
    done += n;
  }
  return buf;
}

const num64 = (b: Buffer, at: number): number => {
  const v = b.readBigUInt64LE(at);
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw corrupted('valeur ZIP64 hors limites');
  return Number(v);
};

/** `read` : lecture positionnelle bornée de la source (fichier ou contenu déchiffré). */
function readDirectory(read: (position: number, length: number) => Buffer, fileSize: number): StreamZipEntry[] {
  const incomplete = () =>
    new PosError(
      'WORKSPACE_INVALID',
      'Ce fichier n’est pas une sauvegarde Project OS ou il est tronqué (fin d’archive introuvable) : copie ou téléchargement interrompu ?',
    );
  if (fileSize < 22) throw new PosError('WORKSPACE_INVALID', 'Ce fichier n’est pas une sauvegarde Project OS (archive vide ou tronquée).');
  const tailLen = Math.min(fileSize, 22 + 0xffff);
  const tailStart = fileSize - tailLen;
  const tail = read(tailStart, tailLen);
  let endPos = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail.readUInt32LE(i) === SIG_END && i + 22 + tail.readUInt16LE(i + 20) === tail.length) {
      endPos = i;
      break;
    }
  }
  if (endPos < 0) throw incomplete();
  const endAbs = tailStart + endPos;
  let count = tail.readUInt16LE(endPos + 10);
  let cdSize = tail.readUInt32LE(endPos + 12);
  let cdOffset = tail.readUInt32LE(endPos + 16);
  if (tail.readUInt16LE(endPos + 4) !== 0 || tail.readUInt16LE(endPos + 6) !== 0 || tail.readUInt16LE(endPos + 8) !== count) {
    throw corrupted('archive multi-volumes non prise en charge');
  }
  let cdEnd = endAbs;
  if (count === U16 || cdSize === U32 || cdOffset === U32) {
    if (endAbs < 20) throw corrupted('localisateur ZIP64 absent');
    const loc = read(endAbs - 20, 20);
    if (loc.readUInt32LE(0) !== SIG_Z64_LOCATOR) throw corrupted('localisateur ZIP64 absent');
    const z64Offset = num64(loc, 8);
    const z = read(z64Offset, 56);
    if (z.readUInt32LE(0) !== SIG_Z64_END) throw corrupted('fin d’archive ZIP64 invalide');
    count = num64(z, 32);
    cdSize = num64(z, 40);
    cdOffset = num64(z, 48);
    cdEnd = z64Offset;
    if (z64Offset + 56 + 20 !== endAbs) throw corrupted('fin d’archive ZIP64 incohérente');
  }
  if (cdOffset + cdSize !== cdEnd) throw corrupted('répertoire central incohérent');
  if (cdSize > 512 * 1024 * 1024) throw corrupted('répertoire central trop volumineux');
  const cd = read(cdOffset, cdSize);
  const entries: StreamZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || cd.readUInt32LE(p) !== SIG_CENTRAL) throw corrupted('entrée du répertoire central invalide');
    const flags = cd.readUInt16LE(p + 8);
    const method = cd.readUInt16LE(p + 10);
    const crc = cd.readUInt32LE(p + 16);
    let compressedSize = cd.readUInt32LE(p + 20);
    let size = cd.readUInt32LE(p + 24);
    const nameLen = cd.readUInt16LE(p + 28);
    const extraLen = cd.readUInt16LE(p + 30);
    const commentLen = cd.readUInt16LE(p + 32);
    let offset = cd.readUInt32LE(p + 42);
    if (p + 46 + nameLen + extraLen + commentLen > cd.length) throw corrupted('nom d’entrée tronqué');
    const name = cd.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const extra = cd.subarray(p + 46 + nameLen, p + 46 + nameLen + extraLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (flags & 0x0001) throw new PosError('VALIDATION', 'Les archives chiffrées ne sont pas prises en charge.');
    if (method !== METHOD_STORE && method !== METHOD_DEFLATE) throw corrupted(`méthode de compression ${method} non prise en charge`);
    if (size === U32 || compressedSize === U32 || offset === U32) {
      // Champ étendu ZIP64 : valeurs dans l'ordre taille, taille compressée, position, pour les champs saturés.
      let q = 0;
      let found = false;
      while (q + 4 <= extra.length) {
        const id = extra.readUInt16LE(q);
        const len = extra.readUInt16LE(q + 2);
        if (q + 4 + len > extra.length) throw corrupted(`champ étendu tronqué (${name})`);
        if (id === 0x0001) {
          let r = q + 4;
          const take = () => {
            if (r + 8 > q + 4 + len) throw corrupted(`champ ZIP64 incomplet (${name})`);
            const v = num64(extra, r);
            r += 8;
            return v;
          };
          if (size === U32) size = take();
          if (compressedSize === U32) compressedSize = take();
          if (offset === U32) offset = take();
          found = true;
          break;
        }
        q += 4 + len;
      }
      if (!found) throw corrupted(`champ ZIP64 absent (${name})`);
    }
    // En-tête local lu en une seule lecture positionnelle (en-tête + nom) : une ouverture de moins
    // par entrée — déterminant sur les archives de plusieurs dizaines de milliers d'entrées.
    const local = read(offset, 30 + nameLen);
    if (local.length < 30 || local.readUInt32LE(0) !== SIG_LOCAL) throw corrupted(`en-tête local invalide (${name})`);
    const localNameLen = local.readUInt16LE(26);
    const localExtraLen = local.readUInt16LE(28);
    if (localNameLen !== nameLen || local.subarray(30, 30 + localNameLen).toString('utf8') !== name) throw corrupted(`nom incohérent (${name})`);
    const dataOffset = offset + 30 + localNameLen + localExtraLen;
    if (dataOffset + compressedSize > cdOffset) throw corrupted(`données hors des bornes (${name})`);
    entries.push({ name, size, compressedSize, crc, method, dataOffset });
  }
  if (p !== cd.length) throw corrupted('répertoire central incohérent');
  return entries;
}

/** Lit `length` octets à `position` par blocs (générateur synchrone : relecture de contrôle). */
export function* readRangeChunks(path: string, position: number, length: number): Generator<Buffer> {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.allocUnsafe(CHUNK);
    let done = 0;
    while (done < length) {
      let n: number;
      try {
        n = readSync(fd, buf, 0, Math.min(CHUNK, length - done), position + done);
      } catch (e) {
        throw corrupted(`lecture impossible : ${e instanceof Error ? e.message : String(e)}`);
      }
      if (n === 0) throw corrupted('fin de fichier inattendue à la relecture');
      done += n;
      yield buf.subarray(0, n);
    }
  } finally {
    closeSync(fd);
  }
}

/**
 * Lecture et écriture ZIP minimales, sans dépendance externe (node:zlib) — utilitaire partagé pour les PETITS
 * fichiers traités en mémoire : documents Office (DOCX, DOTX) et classeurs importés (XLSX). Écrit par le chantier A ;
 * responsable : coordination. Les sauvegardes utilisent le moteur en flux `modules/backup/stream-zip.ts` (mémoire
 * bornée, ZIP64) : deux moteurs aux rôles distincts, aucun troisième (réponse A-7, contrôle des chevauchements
 * CH-07) ; un besoin de gros fichiers hors sauvegarde fera promouvoir le moteur en flux ici. Écriture : méthode
 * « deflate », noms UTF-8, sans ZIP64 (limites : 4 Gio par fichier et pour l'archive, 65 535 entrées — refus
 * explicite au-delà). Lecture défensive : chaque entrée est contrôlée (CRC-32, tailles, bornes). Les tests du module
 * de sauvegarde s'en servent encore pour fabriquer des archives de l'ancien format (compatibilité ascendante).
 * Messages neutres (« archive », « fichier ») : chaque module les reformule pour son usage (écart EC-20).
 * En mémoire (revue NOUVEAU-D-10) : `ZipReader.fromBytes` et `ZipWriter.inMemory` évitent toute copie temporaire d'un
 * fichier de l'utilisateur (classeur d'un connecteur). Une entrée de dossier (nom terminé par `/`) garde sa nature.
 */
import { closeSync, fstatSync, gestureTime, openSync, readSync, writeSync } from './fs';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { PosError } from '../../core/contracts/errors';
import { READ_NONBLOCK } from './bounded-file';
import { rethrowSilence } from './temp-files';

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;
const FLAG_UTF8 = 0x0800;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;
const MAX_U32 = 0xffffffff;
const MAX_ENTRIES = 0xffff;

function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

const tooLarge = () =>
  new PosError('VALIDATION', 'L’archive dépasse les limites du format ZIP pris en charge ici (4 Go par fichier ou pour l’archive, 65 535 fichiers).');

interface CentralRecord {
  name: Buffer;
  crc: number;
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
  time: number;
  date: number;
  directory: boolean;
}

export class ZipWriter {
  /** Fichier de destination, ou `null` : archive composée en mémoire (`bytes()` après `finish()`). */
  private readonly fd: number | null;
  private readonly chunks: Buffer[] = [];
  private offset = 0;
  private readonly records: CentralRecord[] = [];
  private closed = false;

  constructor(path: string | null) {
    this.fd = path === null ? null : openSync(path, 'wx');
  }

  /** Archive composée en mémoire, sans fichier. */
  static inMemory(): ZipWriter {
    return new ZipWriter(null);
  }

  /** Octets de l'archive composée en mémoire (après `finish()`). */
  bytes(): Buffer {
    if (this.fd !== null) throw new Error('archive écrite dans un fichier');
    return Buffer.concat(this.chunks);
  }

  private write(buf: Buffer): void {
    if (this.fd === null) {
      this.chunks.push(Buffer.from(buf));
      this.offset += buf.length;
      return;
    }
    let done = 0;
    while (done < buf.length) done += writeSync(this.fd, buf, done, buf.length - done);
    this.offset += buf.length;
  }

  /**
   * Ajoute une entrée. `store: true` impose le stockage sans compression (entrée `mimetype` d'un paquet ODF, qui doit
   * être la première et non compressée ; demande L-2) ; sinon la méthode la plus courte est choisie.
   */
  add(name: string, data: Buffer, mtime: Date = gestureTime(), opts: { store?: boolean } = {}): void {
    if (this.records.length >= MAX_ENTRIES) throw tooLarge();
    const nameBuf = Buffer.from(name, 'utf8');
    const deflated = opts.store ? null : deflateRawSync(data, { level: 6 });
    // Données déjà compressées (images, documents Office…) : stockées telles quelles.
    const method = deflated && deflated.length < data.length ? METHOD_DEFLATE : METHOD_STORE;
    const payload = method === METHOD_DEFLATE ? deflated! : data;
    if (data.length > MAX_U32 || payload.length > MAX_U32 || this.offset > MAX_U32) throw tooLarge();
    const { time, date } = dosDateTime(mtime);
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(SIG_LOCAL, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(FLAG_UTF8, 6);
    header.writeUInt16LE(method, 8);
    header.writeUInt16LE(time, 10);
    header.writeUInt16LE(date, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(payload.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    const offset = this.offset;
    this.write(header);
    this.write(nameBuf);
    this.write(payload);
    this.records.push({ name: nameBuf, crc, method, compressedSize: payload.length, size: data.length, offset, time, date, directory: name.endsWith('/') && data.length === 0 });
  }

  /** Écrit le répertoire central et ferme le fichier. */
  finish(): void {
    const cdStart = this.offset;
    for (const r of this.records) {
      const h = Buffer.alloc(46);
      h.writeUInt32LE(SIG_CENTRAL, 0);
      h.writeUInt16LE((3 << 8) | 20, 4); // créé sous Unix, version 2.0
      h.writeUInt16LE(20, 6);
      h.writeUInt16LE(FLAG_UTF8, 8);
      h.writeUInt16LE(r.method, 10);
      h.writeUInt16LE(r.time, 12);
      h.writeUInt16LE(r.date, 14);
      h.writeUInt32LE(r.crc, 16);
      h.writeUInt32LE(r.compressedSize, 20);
      h.writeUInt32LE(r.size, 24);
      h.writeUInt16LE(r.name.length, 28);
      // Fichier ordinaire rw-r--r--, ou dossier rwxr-xr-x (attribut MS-DOS « répertoire » compris).
      h.writeUInt32LE(r.directory ? ((0o40755 << 16) | 0x10) >>> 0 : (0o100644 << 16) >>> 0, 38);
      h.writeUInt32LE(r.offset, 42);
      this.write(h);
      this.write(r.name);
    }
    const cdSize = this.offset - cdStart;
    if (this.offset > MAX_U32) throw tooLarge();
    const end = Buffer.alloc(22);
    end.writeUInt32LE(SIG_END, 0);
    end.writeUInt16LE(this.records.length, 8);
    end.writeUInt16LE(this.records.length, 10);
    end.writeUInt32LE(cdSize, 12);
    end.writeUInt32LE(cdStart, 16);
    this.write(end);
    this.close();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.fd !== null) closeSync(this.fd);
  }
}

export interface ZipEntry {
  name: string;
  /** Version/système créateur et attributs bruts du répertoire central, sans extraction. */
  madeBy: number;
  externalAttributes: number;
  size: number;
  compressedSize: number;
  crc: number;
  method: number;
  dataOffset: number;
}

const corrupted = (detail: string) =>
  new PosError('WORKSPACE_INVALID', 'L’archive est endommagée ou tronquée : elle ne peut pas être utilisée.', { detail });

/** Archive ZIP ouverte en lecture ; `read` contrôle le CRC-32 et la taille de chaque entrée. */
export class ZipReader {
  readonly entries: ZipEntry[];
  /** Fichier ouvert, ou octets de l'archive lue en mémoire (`fromBytes`). */
  private readonly fd: number | null;
  private readonly data: Buffer | null;
  private readonly fileSize: number;

  private constructor(fd: number | null, fileSize: number, data: Buffer | null = null) {
    this.fd = fd;
    this.data = data;
    this.fileSize = fileSize;
    try {
      this.entries = this.readDirectory();
    } catch (e) {
      if (fd !== null) closeSync(fd);
      throw e;
    }
  }

  /** Archive lue en mémoire, sans fichier. */
  static fromBytes(bytes: Uint8Array): ZipReader {
    const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return new ZipReader(null, data.length, data);
  }

  static open(path: string): ZipReader {
    let fd: number;
    try {
      fd = openSync(path, READ_NONBLOCK);
    } catch (e) {
      rethrowSilence(e, path);
      throw new PosError('NOT_FOUND', 'Le fichier est introuvable ou illisible.', { path, message: e instanceof Error ? e.message : String(e) });
    }
    const st = fstatSync(fd);
    if (!st.isFile()) {
      closeSync(fd);
      throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.', { path });
    }
    return new ZipReader(fd, st.size);
  }

  private readAt(position: number, length: number): Buffer {
    if (position < 0 || length < 0 || position + length > this.fileSize) throw corrupted('lecture hors des bornes du fichier');
    if (this.data) return Buffer.from(this.data.subarray(position, position + length));
    const buf = Buffer.alloc(length);
    let done = 0;
    while (done < length) {
      const n = readSync(this.fd!, buf, done, length - done, position + done);
      if (n === 0) throw corrupted('fin de fichier inattendue');
      done += n;
    }
    return buf;
  }

  private readDirectory(): ZipEntry[] {
    if (this.fileSize < 22) throw new PosError('WORKSPACE_INVALID', 'Ce fichier n’est pas une archive ZIP lisible (vide ou tronquée).');
    const tailLen = Math.min(this.fileSize, 22 + 0xffff);
    const tail = this.readAt(this.fileSize - tailLen, tailLen);
    let endPos = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === SIG_END && i + 22 + tail.readUInt16LE(i + 20) === tail.length) {
        endPos = i;
        break;
      }
    }
    if (endPos < 0) throw new PosError('WORKSPACE_INVALID', 'Ce fichier n’est pas une archive ZIP lisible ou il est tronqué (fin d’archive introuvable).');
    const count = tail.readUInt16LE(endPos + 10);
    if (tail.readUInt16LE(endPos + 4) !== 0 || tail.readUInt16LE(endPos + 6) !== 0 || tail.readUInt16LE(endPos + 8) !== count) {
      throw corrupted('archive multi-volumes non prise en charge');
    }
    const cdSize = tail.readUInt32LE(endPos + 12);
    const cdOffset = tail.readUInt32LE(endPos + 16);
    const endAbs = this.fileSize - tailLen + endPos;
    if (cdOffset + cdSize !== endAbs) throw corrupted('répertoire central incohérent');
    const cd = this.readAt(cdOffset, cdSize);
    const entries: ZipEntry[] = [];
    let p = 0;
    for (let i = 0; i < count; i++) {
      if (p + 46 > cd.length || cd.readUInt32LE(p) !== SIG_CENTRAL) throw corrupted('entrée du répertoire central invalide');
      const madeBy = cd.readUInt16LE(p + 4);
      const externalAttributes = cd.readUInt32LE(p + 38);
      const flags = cd.readUInt16LE(p + 8);
      const method = cd.readUInt16LE(p + 10);
      const crc = cd.readUInt32LE(p + 16);
      const compressedSize = cd.readUInt32LE(p + 20);
      const size = cd.readUInt32LE(p + 24);
      const nameLen = cd.readUInt16LE(p + 28);
      const extraLen = cd.readUInt16LE(p + 30);
      const commentLen = cd.readUInt16LE(p + 32);
      const offset = cd.readUInt32LE(p + 42);
      if (p + 46 + nameLen + extraLen + commentLen > cd.length) throw corrupted('nom d’entrée tronqué');
      const name = cd.subarray(p + 46, p + 46 + nameLen).toString('utf8');
      p += 46 + nameLen + extraLen + commentLen;
      if (flags & 0x0001) throw new PosError('VALIDATION', 'Les archives chiffrées ne sont pas prises en charge.');
      if (method !== METHOD_STORE && method !== METHOD_DEFLATE) throw corrupted(`méthode de compression ${method} non prise en charge`);
      if (compressedSize === MAX_U32 || size === MAX_U32 || offset === MAX_U32) throw corrupted('format ZIP64 non pris en charge');
      const local = this.readAt(offset, 30);
      if (local.readUInt32LE(0) !== SIG_LOCAL) throw corrupted(`en-tête local invalide (${name})`);
      const localNameLen = local.readUInt16LE(26);
      const localExtraLen = local.readUInt16LE(28);
      if (this.readAt(offset + 30, localNameLen).toString('utf8') !== name) throw corrupted(`nom incohérent (${name})`);
      const dataOffset = offset + 30 + localNameLen + localExtraLen;
      if (dataOffset + compressedSize > cdOffset) throw corrupted(`données hors des bornes (${name})`);
      entries.push({ name, madeBy, externalAttributes, size, compressedSize, crc, method, dataOffset });
    }
    if (p !== cd.length) throw corrupted('répertoire central incohérent');
    return entries;
  }

  find(name: string): ZipEntry | undefined {
    return this.entries.find((e) => e.name === name);
  }

  /**
   * Contenu décompressé d'une entrée, contrôlé (taille déclarée et CRC-32). `maxBytes` (ATQ-01, audit du 21/12/2026) : plafond
   * de la taille **déclarée**, vérifié avant toute lecture ou décompression ; au-delà, refus `VALIDATION` (`details.reason` :
   * `entry_too_large`). Sans plafond, la décompression reste bornée par la taille déclarée seule : l'appelant borne alors lui-même
   * la taille de chaque entrée ou leur somme avant de lire (une archive de quelques Mo peut déclarer plusieurs Gio).
   */
  read(entry: ZipEntry, opts: { maxBytes?: number } = {}): Buffer {
    if (opts.maxBytes !== undefined && entry.size > opts.maxBytes) {
      throw new PosError('VALIDATION', 'Un fichier de l’archive est trop volumineux une fois décompressé : il n’est pas lu.', {
        reason: 'entry_too_large',
        name: entry.name,
        size: entry.size,
        maxBytes: opts.maxBytes,
      });
    }
    const raw = this.readAt(entry.dataOffset, entry.compressedSize);
    let data: Buffer;
    if (entry.method === METHOD_STORE) {
      data = raw;
    } else {
      try {
        // Borne la décompression à la taille déclarée (protection contre les archives piégées).
        data = inflateRawSync(raw, { maxOutputLength: Math.max(1, entry.size) });
      } catch (e) {
        throw corrupted(`décompression impossible (${entry.name}) : ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (data.length !== entry.size) throw corrupted(`taille incorrecte (${entry.name})`);
    if (crc32(data) !== entry.crc) throw corrupted(`somme de contrôle incorrecte (${entry.name})`);
    return data;
  }

  close(): void {
    if (this.fd === null) return;
    try {
      closeSync(this.fd);
    } catch {
      /* déjà fermé */
    }
  }
}

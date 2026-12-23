/**
 * Contenus gardés par l'application, lus comme des fichiers (D-500). Ils sont chiffrés sur le disque ; un lecteur de document, lui, veut un
 * chemin et un descripteur. `keptPath` donne ce chemin : `…/files/.contents/<empreinte>/<nom>`. Aucun fichier n'y existe. `util/fs.ts`
 * reconnaît ces chemins et rend les octets déchiffrés, depuis la mémoire, sans copie sur le disque.
 *
 * Lecture seule : écrire, renommer ou effacer à travers un tel chemin est refusé. Un autre programme, ou `node:fs`, n'y trouve rien : il lui
 * faut une copie prêtée (`KeptContents.lend`).
 */
import * as fs from 'node:fs';
import { dirname, join, sep } from 'node:path';

/** Contenu ouvert : une partie se lit sans le reste. */
export interface KeptReader {
  readonly size: number;
  /** Remplit `into` depuis `position`. */
  readInto(into: Buffer, position: number): void;
  close(): void;
}

/** Ce que le magasin d'un Espace de travail ouvert rend pour un contenu. */
export interface KeptSource {
  /** Attributs du fichier qui porte le contenu, avec la taille du contenu ; `null` : absent. */
  attributes(sha256: string, bigint: boolean): fs.Stats | fs.BigIntStats | null;
  /** `null` : absent. Un contenu abîmé est refusé, ici ou à la lecture. */
  open(sha256: string): KeptReader | null;
}

const PLACE = /^[0-9a-f]{64}$/;
/** Magasins ouverts, par dossier. */
const sources = new Map<string, KeptSource>();

/** `contentsDir` : le dossier des contenus d'un Espace de travail. Rend de quoi le détacher. */
export function attachKeptSource(contentsDir: string, source: KeptSource): () => void {
  sources.set(contentsDir, source);
  return () => {
    if (sources.get(contentsDir) === source) sources.delete(contentsDir);
  };
}

/** Chemin par lequel lire un contenu gardé ; `fileName` : son nom d'usage, dont l'extension dit le format aux lecteurs. */
export const keptPath = (contentsDir: string, sha256: string, fileName: string): string => join(contentsDir, sha256, fileName);

export interface KeptPlace {
  source: KeptSource;
  sha256: string;
}
/** Contenu que désigne ce chemin, ou `null` : un chemin ordinaire. Le disque n'est pas touché. */
export function keptAt(path: unknown): KeptPlace | null {
  if (typeof path !== 'string' || sources.size === 0) return null;
  const holder = dirname(path);
  const cut = holder.lastIndexOf(sep);
  const sha256 = holder.slice(cut + 1);
  if (cut < 0 || !PLACE.test(sha256)) return null;
  const source = sources.get(holder.slice(0, cut));
  return source === undefined ? null : { source, sha256 };
}

const systemError = (code: string, what: string, syscall: string, path: string): Error => Object.assign(new Error(`${code}: ${what}, ${syscall} '${path}'`), { code, syscall, path });
const absent = (syscall: string, path: string): Error => systemError('ENOENT', 'no such file or directory', syscall, path);
export const readOnlyPlace = (syscall: string, path: string): Error => systemError('EROFS', 'read-only file system', syscall, path);

export function keptStat(place: KeptPlace, path: string, options: fs.StatSyncOptions | undefined): fs.Stats | fs.BigIntStats | undefined {
  const found = place.source.attributes(place.sha256, options?.bigint === true);
  if (found !== null) return found;
  if (options?.throwIfNoEntry === false) return undefined;
  throw absent('stat', path);
}

/** Descripteurs de contenus gardés : au-delà de ce que le système donne, pour qu'aucun ne soit pris pour l'autre. */
const FIRST = 0x4000_0000;
interface Opened {
  place: KeptPlace;
  path: string;
  reader: KeptReader;
  /** Position de la prochaine lecture sans position explicite. */
  at: number;
}
const opened = new Map<number, Opened>();
let last = FIRST;

const WRITING = fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_TRUNC | fs.constants.O_APPEND;

export function openKept(place: KeptPlace, path: string, flags: fs.OpenMode): number {
  if (typeof flags === 'number' ? (flags & WRITING) !== 0 : flags !== 'r') throw readOnlyPlace('open', path);
  const reader = place.source.open(place.sha256);
  if (reader === null) throw absent('open', path);
  opened.set(++last, { place, path, reader, at: 0 });
  return last;
}

export const keptFd = (fd: unknown): Opened | null => (typeof fd === 'number' && fd > FIRST ? (opened.get(fd) ?? null) : null);

/** Vrai si le descripteur était celui d'un contenu gardé (il est alors fermé). */
export function closeKept(fd: number): boolean {
  const o = keptFd(fd);
  if (o === null) return false;
  opened.delete(fd);
  o.reader.close();
  return true;
}

/** Remplit `into` comme `fs.readSync` ; rend le nombre d'octets lus, 0 à la fin. */
export function readKept(o: Opened, into: NodeJS.ArrayBufferView, offset: number, length: number, position: number | bigint | null | undefined): number {
  const explicit = position !== null && position !== undefined && Number(position) >= 0;
  const from = explicit ? Number(position) : o.at;
  const count = Math.max(0, Math.min(length, into.byteLength - offset, o.reader.size - from));
  if (count > 0) o.reader.readInto(Buffer.from(into.buffer, into.byteOffset + offset, count), from);
  if (!explicit) o.at += count;
  return count;
}

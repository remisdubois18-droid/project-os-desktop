/**
 * Fichiers de projet du dossier réservé, lus par le programme à part : noms, dates et **en-têtes seulement**, jamais un corps. Les règles et
 * leurs raisons sont écrites dans `modules/projectfile/list.ts`, qui juge ensuite chaque en-tête avec la base.
 */
import { lstat, opendir } from 'node:fs/promises';
import { join } from 'node:path';
import { PROJECT_FILE_EXTENSION, PROJECT_FILE_LIMITS, type ProjectFileHeader, type ProjectFileReason } from '../../core/contracts/project-file';
import { isListableName, parseProjectFileHeader } from '../../core/domain/project-file';
import { isProgramFile } from '../../core/documents/program-files';
import { openRegularFile, type OpenInternals, type OpenRefusal } from '../modules/projectfile/read';
import { reservedChanged, RESERVED_IO, type ReservedIdentity, type ReservedIo } from './reserved';
import type { Tick } from './tick';

export interface HeaderRead {
  /** Taille du fichier relevée sur le descripteur ouvert. */
  size: number;
  /** Au plus `headerBytes + 1` premiers octets. */
  bytes: Uint8Array;
}

/** Entrée qui n'est pas (ou plus) un fichier ordinaire au moment de l'ouverture : ignorée et comptée. */
export class NotRegularFile extends Error {}

/** Essais seulement : une fonction ne traverse pas un message, le produit n'en passe donc jamais. */
export interface ListSeams {
  /** Lecteur d'en-tête (ouverture sûre, contrôle du type sur le descripteur, lecture bornée) ; remplace `readHeaderOf`. */
  readHeader?: ((path: string) => Promise<HeaderRead>) | undefined;
  /** Lecteur par défaut : drapeau d'ouverture « ne pas suivre de lien » ; 0 joue sous Linux le cas de Windows, où `O_NOFOLLOW` n'existe pas. */
  noFollow?: number | undefined;
  /** Lecteur par défaut : appelé entre le relevé (`lstat`) et l'ouverture de `path` (essai d'un échange dans l'intervalle). */
  beforeOpen?: ((path: string) => void) | undefined;
  /** Relevés du dossier réservé : jouent un volume sans numéro de fichier, sans date de création, ou dont le chemin réel ne se relève pas. */
  reservedIo?: ReservedIo | undefined;
}

/** Un fichier de la liste : son en-tête, ou pourquoi il n'a pas été lu. */
export type ListedFile = { name: string; mtimeMs: number; size: number } & (
  | { unreadable: true }
  | { tooBig: true }
  | { refused: ProjectFileReason }
  | { header: ProjectFileHeader; headerBytes: number }
);

/** `changed` : le dossier réservé n'est plus celui du contrôle, rien de ce qui a été lu n'est rendu. */
export type Listing = { changed: string } | { files: ListedFile[]; ignored: number; truncated: number; tooMany: boolean };

const asListRefusal = (refusal: OpenRefusal): unknown => (refusal.kind === 'failed' ? refusal.cause : new NotRegularFile());

/**
 * En-tête d'une entrée, lu par la **même ouverture sûre que l'aperçu** (`read.ts` `openRegularFile`, D-227 point 2) : relevé
 * sans suivre de lien, ouverture non bloquante (un tube nommé sans écrivain ne gèle rien), type sur le descripteur ; sous
 * Windows (`O_NOFOLLOW` absent), recoupement du descripteur avec le relevé — un fichier remplacé par un lien entre le
 * parcours et l'ouverture ne fait pas lister l'en-tête de la cible, **sauf** le risque résiduel ratifié (D-227 point 1) : un
 * échange vers une cible de même taille et de même date passe. Seul le dernier élément de `path` est gardé (un dossier du
 * chemin remplacé par un lien est traversé ici ; la liste le voit ensuite par le recoupement du dossier réservé, voir l'en-tête
 * du module). Taille relevée sur le descripteur, 64 Kio + 1 lus au plus.
 * @param internals essais seulement : `noFollow` (0 joue Windows sous Linux) et `beforeOpen` (échange dans l'intervalle)
 */
export async function readHeaderOf(path: string, internals: OpenInternals = {}): Promise<HeaderRead> {
  const { handle, st } = await openRegularFile(path, internals, asListRefusal);
  try {
    const buffer = Buffer.alloc(Math.min(st.size, PROJECT_FILE_LIMITS.headerBytes + 1));
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return { size: st.size, bytes: buffer.subarray(0, bytesRead) };
  } finally {
    await handle.close();
  }
}

const mapLimited = async <T, R>(items: readonly T[], width: number, work: (item: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = new Array(items.length);
  let next = 0;
  const lane = async (): Promise<void> => {
    for (let i = next++; i < items.length; i = next++) out[i] = await work(items[i]!);
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, lane));
  return out;
};

export async function listReserved(a: { path: string; identity: ReservedIdentity; maxEntries: number; maxFiles: number; seams?: ListSeams | undefined }, tick: Tick): Promise<Listing> {
  const { path, seams = {} } = a;
  const { noFollow, beforeOpen } = seams;
  const readHeader = seams.readHeader ?? ((p: string) => readHeaderOf(p, { noFollow, beforeOpen: beforeOpen && (() => beforeOpen(p)) }));
  let ignored = 0;
  let examined = 0;
  let tooMany = false;
  const candidates: string[] = [];
  const dir = await opendir(path);
  try {
    for await (const d of dir) {
      if (++examined % 100 === 0) tick.alive();
      if (examined > a.maxEntries) {
        tooMany = true;
        break;
      }
      const { name } = d;
      if (!isListableName(name) || isProgramFile(name.slice(0, -PROJECT_FILE_EXTENSION.length))) {
        ignored++;
        continue;
      }
      if (d.isFile()) candidates.push(name);
      else if (d.isDirectory() || d.isSymbolicLink() || d.isFIFO() || d.isSocket() || d.isCharacterDevice() || d.isBlockDevice()) ignored++;
      else candidates.push(name); // type que le système de fichiers ne donne pas : relevé ci-dessous
    }
  } finally {
    await dir.close().catch(() => undefined);
  }

  // Date de modification et type de chaque candidat (sans suivre de lien), puis les plus récents d'abord.
  const stats = await mapLimited(candidates, 32, async (name) => {
    const st = await lstat(join(path, name)).catch(() => null);
    tick.alive();
    return st?.isFile() ? { name, mtimeMs: st.mtimeMs } : null;
  });
  const found = stats.filter((s) => s !== null);
  ignored += stats.length - found.length;
  found.sort((x, y) => y.mtimeMs - x.mtimeMs || x.name.localeCompare(y.name));
  const chosen = found.slice(0, a.maxFiles);

  const read = await mapLimited(chosen, 8, async (f): Promise<ListedFile | null> => {
    let head: HeaderRead;
    try {
      head = await readHeader(join(path, f.name));
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      // Sinon : disparu, devenu un lien ou un tube entre-temps.
      return code === 'EACCES' || code === 'EPERM' ? { ...f, size: 0, unreadable: true } : null;
    }
    tick.alive();
    if (head.size > PROJECT_FILE_LIMITS.fileBytes) return { ...f, size: head.size, tooBig: true };
    const parsed = parseProjectFileHeader(head.bytes);
    return { ...f, size: head.size, ...(parsed.ok ? { header: parsed.header, headerBytes: parsed.headerBytes } : { refused: parsed.reason }) };
  });
  // Tout ce qui précède a lu par des chemins recomposés sous `path` : si le dossier réservé n'est plus celui du contrôle, ces noms et ces
  // en-têtes peuvent venir d'un autre dossier. Aucun n'est rendu.
  const changed = await reservedChanged(path, a.identity, seams.reservedIo ?? RESERVED_IO);
  if (changed !== null) return { changed };
  const files = read.filter((f) => f !== null);
  return { files, ignored: ignored + read.length - files.length, truncated: found.length - chosen.length, tooMany };
}

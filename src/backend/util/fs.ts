/**
 * Accès synchrones au disque des services de l'application. Hors d'une vue, ce sont ceux de Node, sans rien changer. Pendant un geste mené
 * sur une vue (`shared/view.ts`), un chemin que la vue tient est lu et écrit dans la vue : le partage lui-même n'est jamais touché d'ici.
 * Un module qui lit ou écrit un fichier des documents importe ce fichier, jamais `node:fs`.
 *
 * Le chemin d'un contenu gardé par l'application (`util/kept-files.ts`, D-500) se lit aussi d'ici, déchiffré depuis la mémoire.
 */
import * as fs from 'node:fs';
import { closeKept, keptAt, keptFd, keptStat, openKept, readKept, readOnlyPlace } from './kept-files';

export { constants, mkdtempSync, opendirSync, writeSync, fsyncSync } from 'node:fs';
export type { BigIntStats, Stats } from 'node:fs';

/** Une vue répond pour les chemins qu'elle tient, avec les mêmes résultats et les mêmes erreurs que Node. */
export interface FsView {
  /** Heure du geste : la même à chaque fois qu'il est mené. */
  readonly time: Date;
  holds(path: string): boolean;
  lstat(path: string, options?: fs.StatSyncOptions): fs.Stats | fs.BigIntStats | undefined;
  stat(path: string, options?: fs.StatSyncOptions): fs.Stats | fs.BigIntStats | undefined;
  realpath(path: string): string;
  open(path: string, flags: string | number, mode?: fs.Mode): number;
  /** Descripteur rendu par `open` ; `undefined` : il n'est pas de cette vue. */
  fstat(fd: number, options?: fs.StatSyncOptions): fs.Stats | fs.BigIntStats | undefined;
  /** Vrai si le descripteur était de cette vue (il est alors fermé). */
  close(fd: number): boolean;
  fchmod(fd: number, mode: number): boolean;
  chmod(path: string, mode: number): void;
  readdir(path: string): string[];
  mkdir(path: string, recursive: boolean): string | undefined;
  rename(from: string, to: string): void;
  link(from: string, to: string): void;
  unlink(path: string): void;
  rmdir(path: string): void;
  rm(path: string, options: fs.RmOptions): void;
}

let current: FsView | null = null;
/** Refus d'un accès direct à un dossier que seul le programme à part peut toucher ; posé par `shared/`. */
let guard: ((path: string) => void) | null = null;

/** Mène `work`, synchrone, sur la vue. */
export function underView<T>(view: FsView, work: () => T): T {
  const before = current;
  current = view;
  try {
    return work();
  } finally {
    current = before;
  }
}
export const activeView = (): FsView | null => current;
export const inView = (): boolean => current !== null;
/** Fait que la vue ne connaît pas encore : le geste va recommencer, rien n'est à en retenir. */
export class MissingFact extends Error {
  readonly code = 'EAGAIN';
}
export const isMissingFact = (e: unknown): boolean => e instanceof MissingFact;
/** Heure à inscrire dans un fichier fabriqué. */
export const gestureTime = (): Date => current?.time ?? new Date();
export const setGuard = (g: typeof guard): void => void (guard = g);

/** Avant une écriture ou un retrait. La vue qui tient l'un de ces chemins, sinon `null` : l'accès est direct. */
function viewOf(...paths: unknown[]): FsView | null {
  for (const p of paths) {
    if (typeof p !== 'string') continue;
    if (keptAt(p) !== null) throw readOnlyPlace('write', p);
    if (current?.holds(p)) return current;
    guard?.(p);
  }
  return null;
}
const text = (p: fs.PathLike): string => p as string;
/** Attributs d'un contenu gardé ; `null` : ce chemin est ordinaire. Son nom n'existe pas sur le disque : ni lien, ni autre nom. */
const keptStats = (p: fs.PathLike, o?: fs.StatSyncOptions): { st: fs.Stats | fs.BigIntStats | undefined } | null => {
  const kept = keptAt(p);
  return kept && { st: keptStat(kept, text(p), o) };
};

export const lstatSync = ((p: fs.PathLike, o?: fs.StatSyncOptions) => {
  const kept = keptStats(p, o);
  if (kept) return kept.st;
  const v = viewOf(p);
  return v ? v.lstat(text(p), o) : fs.lstatSync(p, o);
}) as typeof fs.lstatSync;

export const statSync = ((p: fs.PathLike, o?: fs.StatSyncOptions) => {
  const kept = keptStats(p, o);
  if (kept) return kept.st;
  const v = viewOf(p);
  return v ? v.stat(text(p), o) : fs.statSync(p, o);
}) as typeof fs.statSync;

export const fstatSync = ((fd: number, o?: fs.StatOptions) => {
  const kept = keptFd(fd);
  return kept ? keptStat(kept.place, kept.path, o) : (current?.fstat(fd, o) ?? fs.fstatSync(fd, o));
}) as typeof fs.fstatSync;

export const realpathSync = Object.assign(
  ((p: fs.PathLike, o?: fs.EncodingOption) => {
    if (keptStats(p)) return p;
    const v = viewOf(p);
    return v ? v.realpath(text(p)) : fs.realpathSync(p, o);
  }) as typeof fs.realpathSync,
  {
    native: ((p: fs.PathLike, o?: fs.EncodingOption) => {
      if (keptStats(p)) return p;
      const v = viewOf(p);
      return v ? v.realpath(text(p)) : fs.realpathSync.native(p, o);
    }) as typeof fs.realpathSync.native,
  },
);

export const existsSync = (p: fs.PathLike): boolean => {
  const kept = keptStats(p, { throwIfNoEntry: false });
  if (kept) return kept.st !== undefined;
  const v = viewOf(p);
  if (v === null) return fs.existsSync(p);
  try {
    return v.stat(text(p)) !== undefined;
  } catch {
    return false;
  }
};

export const accessSync = (p: fs.PathLike, mode = fs.constants.F_OK): void => {
  if (keptStats(p)) {
    if ((mode & fs.constants.W_OK) !== 0) throw readOnlyPlace('access', text(p));
    return;
  }
  const v = viewOf(p);
  if (v) v.stat(text(p));
  else fs.accessSync(p, mode);
};

export const openSync = (p: fs.PathLike, flags: fs.OpenMode, mode?: fs.Mode | null): number => {
  const kept = keptAt(p);
  if (kept) return openKept(kept, text(p), flags);
  const v = viewOf(p);
  return v ? v.open(text(p), flags, mode ?? undefined) : fs.openSync(p, flags, mode);
};

export const closeSync = (fd: number): void => {
  if (!closeKept(fd) && !current?.close(fd)) fs.closeSync(fd);
};

type Position = number | bigint | null;
export const readSync = (fd: number, into: NodeJS.ArrayBufferView, offset = 0, length = into.byteLength - offset, position: Position = null): number => {
  const kept = keptFd(fd);
  return kept ? readKept(kept, into, offset, length, position) : fs.readSync(fd, into, offset, length, position);
};

/** Lecture asynchrone d'un descripteur ouvert ici. */
export const readAsync = async (fd: number, into: Buffer, position: Position = null): Promise<number> => {
  const kept = keptFd(fd);
  if (kept) {
    // Le déchiffrement est synchrone : la main est rendue entre deux lectures.
    await new Promise<void>((resolve) => setImmediate(resolve));
    return readKept(kept, into, 0, into.length, position);
  }
  return new Promise((resolve, reject) => fs.read(fd, into, 0, into.length, position, (e, n) => (e ? reject(e) : resolve(n))));
};

/** Ouvre `path` en lecture le temps de `use`, sans bloquer la partie locale. */
export async function withReadFd<T>(path: string, use: (fd: number) => Promise<T>): Promise<T> {
  const kept = keptAt(path);
  const fd = kept ? openKept(kept, path, 'r') : await new Promise<number>((resolve, reject) => fs.open(path, 'r', (e, opened) => (e ? reject(e) : resolve(opened))));
  try {
    return await use(fd);
  } finally {
    if (!closeKept(fd)) await new Promise<void>((resolve, reject) => fs.close(fd, (e) => (e ? reject(e) : resolve())));
  }
}

export const fchmodSync = (fd: number, mode: number): void => {
  if (!current?.fchmod(fd, mode)) fs.fchmodSync(fd, mode);
};

export const chmodSync = (p: fs.PathLike, mode: number): void => {
  const v = viewOf(p);
  if (v) v.chmod(text(p), mode);
  else fs.chmodSync(p, mode);
};

/** Ouvre dans la vue, fait le travail sur le descripteur, ferme. */
function throughFd<T>(v: FsView, p: string, flags: string | number, mode: fs.Mode | undefined, use: (fd: number) => T): T {
  const fd = v.open(p, flags, mode);
  try {
    return use(fd);
  } finally {
    v.close(fd);
  }
}

export const readFileSync = ((p: fs.PathOrFileDescriptor, o?: BufferEncoding) => {
  if (keptFd(p) !== null || keptAt(p) !== null) {
    const fd = typeof p === 'number' ? p : openSync(p, 'r');
    try {
      const bytes = Buffer.allocUnsafe(fstatSync(fd).size);
      const read = bytes.subarray(0, readSync(fd, bytes));
      return o === undefined ? read : read.toString(o);
    } finally {
      if (fd !== p) closeSync(fd);
    }
  }
  const read = (from: fs.PathOrFileDescriptor) => (o === undefined ? fs.readFileSync(from) : fs.readFileSync(from, o));
  const v = viewOf(p);
  return v ? throughFd(v, p as string, 'r', undefined, read) : read(p);
}) as typeof fs.readFileSync;

export const writeFileSync = (p: fs.PathOrFileDescriptor, data: string | NodeJS.ArrayBufferView, o?: fs.WriteFileOptions): void => {
  const v = viewOf(p);
  if (v === null) return fs.writeFileSync(p, data, o);
  const { flag = 'w', mode, encoding } = typeof o === 'object' && o !== null ? o : { encoding: o };
  throughFd(v, p as string, flag, mode, (fd) => fs.writeFileSync(fd, data, encoding ?? null));
};

export const copyFileSync = (from: fs.PathLike, to: fs.PathLike, mode = 0): void => {
  const v = viewOf(to);
  if (keptAt(from) === null && v === null && viewOf(from) === null) return fs.copyFileSync(from, to, mode);
  const input = openSync(from, 'r');
  try {
    const output = openSync(to, mode & fs.constants.COPYFILE_EXCL ? 'wx' : 'w');
    try {
      const buffer = Buffer.allocUnsafe(1024 * 1024);
      for (let n; (n = readSync(input, buffer)) > 0; ) fs.writeSync(output, buffer, 0, n);
    } finally {
      closeSync(output);
    }
  } finally {
    closeSync(input);
  }
};

export const readdirSync = ((p: fs.PathLike, o?: fs.ObjectEncodingOptions) => {
  const v = viewOf(p);
  if (v === null) return fs.readdirSync(p, o);
  if (o !== undefined) throw new Error('Une vue ne rend que les noms d’un dossier.');
  return v.readdir(text(p));
}) as typeof fs.readdirSync;

export const mkdirSync = ((p: fs.PathLike, o?: fs.MakeDirectoryOptions | fs.Mode | null) => {
  const v = viewOf(p);
  return v ? v.mkdir(text(p), typeof o === 'object' && o?.recursive === true) : fs.mkdirSync(p, o);
}) as typeof fs.mkdirSync;

export const renameSync = (from: fs.PathLike, to: fs.PathLike): void => {
  const v = viewOf(from, to);
  if (v) v.rename(text(from), text(to));
  else fs.renameSync(from, to);
};

export const linkSync = (from: fs.PathLike, to: fs.PathLike): void => {
  const v = viewOf(from, to);
  if (v) v.link(text(from), text(to));
  else fs.linkSync(from, to);
};

export const unlinkSync = (p: fs.PathLike): void => {
  const v = viewOf(p);
  if (v) v.unlink(text(p));
  else fs.unlinkSync(p);
};

export const rmdirSync = (p: fs.PathLike): void => {
  const v = viewOf(p);
  if (v) v.rmdir(text(p));
  else fs.rmdirSync(p);
};

export const rmSync = (p: fs.PathLike, o: fs.RmOptions = {}): void => {
  const v = viewOf(p);
  if (v) v.rm(text(p), o);
  else fs.rmSync(p, o);
};

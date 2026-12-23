/**
 * Accès synchrones au disque des services de l'application. Hors d'une vue, ce sont ceux de Node, sans rien changer. Pendant un geste mené
 * sur une vue (`shared/view.ts`), un chemin que la vue tient est lu et écrit dans la vue : le partage lui-même n'est jamais touché d'ici.
 * Un module qui lit ou écrit un fichier des documents importe ce fichier, jamais `node:fs`.
 */
import * as fs from 'node:fs';

export { constants, mkdtempSync, opendirSync, read, readSync, writeSync, fsyncSync } from 'node:fs';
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

/** La vue qui tient l'un de ces chemins, sinon `null` : l'accès est direct. */
function viewOf(...paths: unknown[]): FsView | null {
  for (const p of paths) {
    if (typeof p !== 'string') continue;
    if (current?.holds(p)) return current;
    guard?.(p);
  }
  return null;
}
const text = (p: fs.PathLike): string => p as string;

export const lstatSync = ((p: fs.PathLike, o?: fs.StatSyncOptions) => {
  const v = viewOf(p);
  return v ? v.lstat(text(p), o) : fs.lstatSync(p, o);
}) as typeof fs.lstatSync;

export const statSync = ((p: fs.PathLike, o?: fs.StatSyncOptions) => {
  const v = viewOf(p);
  return v ? v.stat(text(p), o) : fs.statSync(p, o);
}) as typeof fs.statSync;

export const fstatSync = ((fd: number, o?: fs.StatOptions) => current?.fstat(fd, o) ?? fs.fstatSync(fd, o)) as typeof fs.fstatSync;

export const realpathSync = Object.assign(
  ((p: fs.PathLike, o?: fs.EncodingOption) => {
    const v = viewOf(p);
    return v ? v.realpath(text(p)) : fs.realpathSync(p, o);
  }) as typeof fs.realpathSync,
  {
    native: ((p: fs.PathLike, o?: fs.EncodingOption) => {
      const v = viewOf(p);
      return v ? v.realpath(text(p)) : fs.realpathSync.native(p, o);
    }) as typeof fs.realpathSync.native,
  },
);

export const existsSync = (p: fs.PathLike): boolean => {
  const v = viewOf(p);
  if (v === null) return fs.existsSync(p);
  try {
    return v.stat(text(p)) !== undefined;
  } catch {
    return false;
  }
};

export const accessSync = (p: fs.PathLike, mode?: number): void => {
  const v = viewOf(p);
  if (v) v.stat(text(p));
  else fs.accessSync(p, mode);
};

export const openSync = (p: fs.PathLike, flags: fs.OpenMode, mode?: fs.Mode | null): number => {
  const v = viewOf(p);
  if (v) return v.open(text(p), flags, mode ?? undefined);
  return mode === undefined ? fs.openSync(p, flags) : fs.openSync(p, flags, mode);
};

export const closeSync = (fd: number): void => {
  if (!current?.close(fd)) fs.closeSync(fd);
};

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
  const v = viewOf(from, to);
  if (v === null) return fs.copyFileSync(from, to, mode);
  const input = openSync(from, 'r');
  try {
    const output = openSync(to, mode & fs.constants.COPYFILE_EXCL ? 'wx' : 'w');
    try {
      const buffer = Buffer.allocUnsafe(1024 * 1024);
      for (let n; (n = fs.readSync(input, buffer, 0, buffer.length, null)) > 0; ) fs.writeSync(output, buffer, 0, n);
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

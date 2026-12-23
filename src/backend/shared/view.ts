/**
 * Vue d'un geste sur les dossiers partagés (D-490). Les services des documents lisent, contrôlent et écrivent en une seule fois, sans rendre
 * la main. Ils travaillent donc sur une vue tenue sur le disque du poste, et non sur le partage :
 * - un fait qui manque (un fichier est-il là, que contient-il ?) arrête le geste ; le programme à part l'apporte, et le geste recommence
 *   du début (`share-run.ts`). Rien n'est supposé, et rien n'est lu directement ;
 * - une écriture reste dans la vue. À la fin, `effects` dit ce qu'il faut publier, sur le partage et dans l'Espace de travail.
 * Un fait vaut pour tout le geste : deux lectures du même fichier ne peuvent pas se contredire. La publication vérifie que le partage est
 * resté tel qu'il a été vu.
 */
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import type { ProjectFolderCause } from '../../core/contracts/project-folder';
import { activeView, MissingFact, type FsView } from '../util/fs';
import { isViewTemporary } from '../util/temp-files';
import type { FolderRefusal } from './deposit';
import type { StatFields, Level } from './inspect';
import { fieldsOf, folderIdOf, stampOfFields, type FolderId } from './inspect';

/** Dossier partagé visible d'un geste. `dead` : code du système rendu pour tout ce qu'il contient (muet, ou jamais accepté sur ce poste). */
export interface ShareRoot {
  root: string;
  location: string;
  dead: string | null;
  /** Dossier d'un projet : son numéro. */
  projectFolder?: string;
  /** Il vient de se taire. */
  silent?: (cause: ProjectFolderCause) => void;
}

/** Ce qui manque à un geste, par genre. */
export interface Needs {
  look: Set<string>;
  digest: Set<string>;
  content: Set<string>;
  names: Set<string>;
  writable: Set<string>;
}
const noNeeds = (): Needs => ({ look: new Set(), digest: new Set(), content: new Set(), names: new Set(), writable: new Set() });
const sizeOf = (n: Needs): number => n.look.size + n.digest.size + n.content.size + n.names.size + n.writable.size;

/** Fichier de la vue : ses octets sont dans `backing`, sur le poste. `links` : nombre de noms qu'il porte. */
interface Held {
  backing: string;
  links: number;
  sha?: string;
}
type Node =
  | { kind: 'absent' }
  | { kind: 'dir' }
  | { kind: 'file'; held: Held }
  /** Fichier resté tel qu'il est sur le disque, au nom `from`. */
  | { kind: 'same'; from: string; mode?: number };

export interface Put {
  op: 'put';
  path: string;
  /** Fichier du poste qui en porte les octets. */
  source: string;
  size: number;
  sha256: string;
  mode: number;
  /** Repère du fichier remplacé, tel qu'il a été vu ; `null` : la place était libre. */
  old: string | null;
}
export interface Remove {
  op: 'remove';
  path: string;
  old: string;
}
export type Effect = Put | Remove;

const S_IFMT = 0o170000;
const kindOf = (s: StatFields): 'file' | 'dir' | 'link' | 'other' => ({ [0o100000]: 'file', [0o040000]: 'dir', [0o120000]: 'link' } as const)[Number(s.mode) & S_IFMT] ?? 'other';

function failure(code: string, syscall: string, path: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`${code}: ${syscall} '${path}'`), { code, syscall, path });
}

/** Relevé rendu à un service, sous la forme demandée. */
function statsFrom(s: StatFields, bigint: boolean): fs.Stats | fs.BigIntStats {
  const kind = kindOf(s);
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(s)) {
    if (!name.endsWith('Ns')) out[name] = bigint ? BigInt(value) : Number(value);
    else {
      const ns = BigInt(value);
      const base = name.slice(0, -2);
      if (bigint) out[name] = ns;
      // Même calcul que Node, secondes puis reste : une date de la vue est comparée à celle d'un fichier ouvert (`openNoFollowSync`, sous Windows).
      out[`${base}Ms`] = bigint ? ns / 1_000_000n : Number(ns / 1_000_000_000n) * 1000 + Number(ns % 1_000_000_000n) / 1e6;
      out[base] = new Date(Number(ns / 1_000_000n));
    }
  }
  const is = (k: string) => () => kind === k;
  const never = () => false;
  return Object.assign(out, { isFile: is('file'), isDirectory: is('dir'), isSymbolicLink: is('link'), isFIFO: never, isSocket: never, isBlockDevice: never, isCharacterDevice: never }) as unknown as fs.Stats | fs.BigIntStats;
}

/** Sans effet sur une lecture ; dit au contrôle de sécurité que rien n'est créé pour d'autres comptes. */
const PRIVATE = 0o600;

const hashFile = (path: string): string => {
  const hash = createHash('sha256');
  const fd = fs.openSync(path, 'r', PRIVATE);
  try {
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    for (let n; (n = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0; ) hash.update(buffer.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
};

/** Contenu connu d'un fichier du partage. `backing` : il a aussi été apporté sur le poste. */
type Known = { code: string } | { size: number; sha256: string; backing: string | null };

export class ShareView implements FsView {
  private readonly levels = new Map<string, Level>();
  private readonly contents = new Map<string, Known>();
  private readonly lists = new Map<string, string[] | null>();
  private readonly writables = new Map<string, unknown>();
  private readonly nodes = new Map<string, Node>();
  private readonly fds = new Map<number, { path: string; held: Held | null }>();
  private count = 0;
  needs: Needs = noNeeds();

  /** `scratch` : dossier de passage de ce geste. `kept` : dossiers de l'Espace de travail qui restent hors de la vue. */
  constructor(
    readonly roots: readonly ShareRoot[],
    private readonly workspace: string,
    private readonly kept: readonly string[],
    private readonly scratch: string,
    readonly time: Date,
    /** Le contenu des fichiers lus servira : une empreinte demandée l'apporte aussi. */
    private readonly bringing = false,
  ) {}

  /** Avant de mener le geste, une première fois ou de nouveau : les faits restent, les écritures sont oubliées. */
  restart(): void {
    this.nodes.clear();
    this.fds.clear();
    this.needs = noNeeds();
  }
  get incomplete(): boolean {
    return sizeOf(this.needs) > 0;
  }

  /* ------------------------------------------------------------------ Faits */

  shareOf(path: string): ShareRoot | null {
    return innermost(this.roots, path);
  }
  learnLevels(root: string, levels: Record<string, Level>): void {
    for (const [rel, level] of Object.entries(levels)) this.levels.set(rel === '' ? root : join(root, ...rel.split('/')), level);
  }
  learnContent(path: string, known: Known, level?: Level): void {
    const before = this.contents.get(path);
    // Apporté une fois, il reste sur le poste, même si seule son empreinte est redemandée.
    if (before !== undefined && 'sha256' in before && 'sha256' in known && known.backing === null && before.sha256 === known.sha256) known.backing = before.backing;
    this.contents.set(path, known);
    if (level !== undefined) this.levels.set(path, level);
  }
  learnNames(path: string, names: string[] | null): void {
    this.lists.set(path, names);
  }
  learnWritable(folder: string, answer: unknown): void {
    this.writables.set(folder, answer);
  }
  /** Ce qui vient d'être publié, ou a changé sur le partage, est à relire. */
  forget(paths: Iterable<string>): void {
    for (const path of paths) {
      this.contents.delete(path);
      for (let at = path; ; at = dirname(at)) {
        this.levels.delete(at);
        this.lists.delete(at);
        if (this.shareOf(at) === null || dirname(at) === at) break;
      }
    }
  }
  /** Réponse au contrôle d'écriture d'un dossier (`folderWritable`). */
  writable(folder: string): unknown {
    this.alive(folder);
    if (!this.writables.has(folder)) this.want('writable', folder);
    return this.writables.get(folder);
  }
  scratchFile(): string {
    return join(this.scratch, `f${(this.count++).toString(36)}`);
  }

  /** Copie d'un fichier de la vue sur le poste, sous son nom ; hors d'un partage, il y est déjà. */
  localCopy(path: string): string {
    const node = this.nodes.get(path);
    if (node === undefined && this.shareOf(path) === null) return path;
    const from = node?.kind === 'file' ? node.held.backing : this.backingOf(node?.kind === 'same' ? node.from : path);
    const dir = this.scratchFile();
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.copyFileSync(from, join(dir, basename(path)));
    return join(dir, basename(path));
  }
  stampAt(stat: StatFields): string {
    return stampOfFields(stat);
  }
  /** Dossiers du chemin déjà là, tels qu'ils ont été vus, de la racine au plus profond. */
  seenDirs(root: string, dir: string): { path: string; ino: string }[] {
    const seen: { path: string; ino: string }[] = [];
    for (let at = dir; ; at = dirname(at)) {
      const level = this.levels.get(at);
      if (level !== undefined && 'stat' in level) seen.unshift({ path: at, ino: at === root ? '0' : level.stat.ino });
      if (at === root || dirname(at) === at) return seen;
    }
  }

  /** Ce qui fait reconnaître ce dossier, tel qu'il a été vu. */
  folderId(root: string): FolderId {
    const level = this.levels.get(root);
    if (level === undefined || 'code' in level) throw new Error(`Dossier jamais relevé : ${root}`);
    return folderIdOf(level.stat);
  }
  /** Ce chemin du partage a été relevé pour ce geste. */
  saw(path: string): boolean {
    return this.levels.has(path);
  }
  /** Le partage a pu changer : rien de ce qui y a été vu ne vaut encore. */
  forgetShares(): void {
    for (const facts of [this.levels, this.contents, this.lists, this.writables]) facts.clear();
  }

  /** Premier dossier du chemin qu'il faudra créer sur le partage ; `null` : tous y sont. */
  firstMissing(root: string, dir: string): string | null {
    let missing: string | null = null;
    for (let at = dir; at !== root && dirname(at) !== at; at = dirname(at)) if ('code' in (this.levels.get(at) ?? { code: '' })) missing = at;
    return missing;
  }

  private want(kind: keyof Needs, path: string): never {
    this.needs[kind === 'digest' && this.bringing ? 'content' : kind].add(path);
    throw new MissingFact(`Fait manquant : ${kind} ${path}`);
  }
  private alive(path: string): void {
    const dead = this.shareOf(path)?.dead;
    if (dead) throw failure(dead, 'access', path);
  }

  /** Relevé d'un chemin tel qu'il est sur le disque, hors de toute écriture de ce geste ; lève l'erreur du système. */
  private onDisk(path: string, syscall: string): StatFields {
    if (this.shareOf(path) === null) return fieldsOf(fs.lstatSync(path, { bigint: true }));
    this.alive(path);
    // Nom provisoire de ce geste : il n'existe que dans la vue.
    if (isViewTemporary(path)) throw failure('ENOENT', syscall, path);
    const level = this.levels.get(path);
    if (level === undefined) return this.want('look', path);
    if ('code' in level) throw failure(level.code, syscall, path);
    return level.stat;
  }
  private diskOrNull(path: string): StatFields | null {
    try {
      return this.onDisk(path, 'lstat');
    } catch (e) {
      if (['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')) return null;
      throw e;
    }
  }

  /** Relevé d'un chemin dans la vue. */
  private at(path: string, syscall: string): StatFields {
    const node = this.nodes.get(path);
    if (node === undefined) return this.onDisk(path, syscall);
    if (node.kind === 'absent') throw failure('ENOENT', syscall, path);
    if (node.kind === 'dir') return { ...fieldsOf(fs.lstatSync(this.scratch, { bigint: true })), dev: this.deviceNear(path) };
    if (node.kind === 'same') {
      const st = this.onDisk(node.from, syscall);
      return node.mode === undefined ? st : { ...st, mode: String((Number(st.mode) & S_IFMT) | node.mode) };
    }
    return { ...fieldsOf(fs.lstatSync(node.held.backing, { bigint: true })), nlink: String(node.held.links) };
  }
  /** Volume d'un dossier créé dans la vue : celui du premier dossier présent au-dessus. */
  private deviceNear(path: string): string {
    for (let at = dirname(path); ; at = dirname(at)) if (this.nodes.get(at)?.kind !== 'dir') return this.onDisk(at, 'lstat').dev;
  }
  private there(path: string): StatFields | null {
    try {
      return this.at(path, 'lstat');
    } catch (e) {
      if (['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')) return null;
      throw e;
    }
  }
  private requireParent(path: string, syscall: string): void {
    const st = this.there(dirname(path));
    if (st === null) throw failure('ENOENT', syscall, path);
    if (kindOf(st) === 'file') throw failure('ENOTDIR', syscall, path);
  }

  /* ------------------------------------------------------------------ Lectures */

  holds(path: string): boolean {
    if (this.shareOf(path) !== null) return true;
    return under(this.workspace, path) && !this.kept.some((k) => under(k, path));
  }
  lstat(path: string, options?: fs.StatSyncOptions): fs.Stats | fs.BigIntStats | undefined {
    try {
      return statsFrom(this.at(path, 'lstat'), options?.bigint === true);
    } catch (e) {
      if (options?.throwIfNoEntry === false && ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')) return undefined;
      throw e;
    }
  }
  stat(path: string, options?: fs.StatSyncOptions): fs.Stats | fs.BigIntStats | undefined {
    const st = this.lstat(path, options);
    // Un lien n'est jamais suivi dans la vue ; dans l'Espace de travail, le système le suit.
    if (!st?.isSymbolicLink()) return st;
    if (this.shareOf(path) === null) return fs.statSync(path, options);
    throw failure('ELOOP', 'stat', path);
  }
  realpath(path: string): string {
    const node = this.nodes.get(path);
    if (node !== undefined && node.kind !== 'same') {
      this.at(path, 'realpath');
      return join(this.realpath(dirname(path)), basename(path));
    }
    if (this.shareOf(path) === null) return fs.realpathSync.native(path);
    this.onDisk(path, 'realpath');
    const level = this.levels.get(path)!;
    if ('code' in level || level.real === null) throw failure('EINVAL', 'realpath', path);
    return level.real;
  }
  readdir(path: string): string[] {
    const own = this.nodes.get(path)?.kind === 'dir';
    const names = new Set<string>();
    if (!own && this.shareOf(path) === null) for (const n of fs.readdirSync(path)) names.add(n);
    else if (!own) {
      this.alive(path);
      if (!this.lists.has(path)) this.want('names', path);
      const list = this.lists.get(path);
      if (list === null || list === undefined) throw failure('ENOENT', 'scandir', path);
      for (const n of list) names.add(n);
    }
    for (const [at, node] of this.nodes) {
      if (dirname(at) !== path) continue;
      if (node.kind === 'absent') names.delete(basename(at));
      else names.add(basename(at));
    }
    return [...names];
  }

  /** Octets d'un fichier resté tel qu'il est sur le disque. */
  private backingOf(path: string): string {
    if (this.shareOf(path) === null) return path;
    this.alive(path);
    const known = this.contents.get(path);
    if (known === undefined || ('backing' in known && known.backing === null)) return this.want('content', path);
    if ('code' in known) throw failure(known.code, 'open', path);
    return known.backing!;
  }
  /** Taille et empreinte d'un fichier ; lève l'erreur du système. Sur un partage, il n'est lu que par le programme à part. */
  digest(path: string): { size: number; sha256: string } {
    const node = this.nodes.get(path);
    const at = node?.kind === 'same' ? node.from : path;
    if (node?.kind === 'file') return { size: Number(this.at(path, 'open').size), sha256: this.shaOf(node.held) };
    if (node !== undefined && node.kind !== 'same') throw failure(node.kind === 'dir' ? 'EISDIR' : 'ENOENT', 'open', path);
    if (this.shareOf(at) === null) return { size: Number(this.onDisk(at, 'open').size), sha256: hashFile(at) };
    this.alive(at);
    const known = this.contents.get(at);
    if (known === undefined) return this.want('digest', at);
    if ('code' in known) throw failure(known.code, 'open', at);
    return known;
  }
  private shaOf(held: Held): string {
    return (held.sha ??= hashFile(held.backing));
  }

  /* ------------------------------------------------------------------ Descripteurs */

  open(path: string, flags: string | number, mode?: fs.Mode): number {
    const { O_ACCMODE = 3, O_RDONLY, O_CREAT, O_EXCL, O_TRUNC } = fs.constants as typeof fs.constants & { O_ACCMODE?: number };
    const reading = typeof flags === 'number' ? (flags & O_ACCMODE) === O_RDONLY : flags === 'r';
    if (reading) return this.openRead(path);
    const [create, exclusive, truncate] = typeof flags === 'number' ? [flags & O_CREAT, flags & O_EXCL, flags & O_TRUNC] : [flags !== 'r+', flags.includes('x'), flags.startsWith('w')];
    const present = this.there(path);
    if (present !== null && exclusive) throw failure('EEXIST', 'open', path);
    if (present !== null && kindOf(present) !== 'file') throw failure(kindOf(present) === 'dir' ? 'EISDIR' : 'ELOOP', 'open', path);
    if (present === null && !create) throw failure('ENOENT', 'open', path);
    this.requireParent(path, 'open');
    const backing = this.scratchFile();
    if (present !== null && !truncate) {
      const node = this.nodes.get(path);
      fs.copyFileSync(node?.kind === 'file' ? node.held.backing : this.backingOf(node?.kind === 'same' ? node.from : path), backing);
    }
    const fd = fs.openSync(backing, present !== null && !truncate ? 'r+' : 'wx', mode ?? (present === null ? 0o666 : Number(present.mode) & 0o777));
    const held: Held = { backing, links: 1 };
    this.nodes.set(path, { kind: 'file', held });
    this.fds.set(fd, { path, held });
    return fd;
  }
  private openRead(path: string): number {
    const node = this.nodes.get(path);
    if (node?.kind === 'file') {
      const fd = fs.openSync(node.held.backing, 'r', PRIVATE);
      this.fds.set(fd, { path, held: node.held });
      return fd;
    }
    const at = node?.kind === 'same' ? node.from : path;
    if (node === undefined && this.shareOf(at) !== null && !this.levels.has(at) && this.contents.get(at) === undefined && !this.shareOf(at)!.dead) this.needs.content.add(at);
    const st = this.at(path, 'open');
    if (kindOf(st) === 'link') throw failure('ELOOP', 'open', path);
    if (kindOf(st) === 'dir') throw failure('EISDIR', 'open', path);
    const fd = fs.openSync(this.backingOf(at), 'r', PRIVATE);
    if (this.shareOf(at) !== null) this.fds.set(fd, { path: at, held: null });
    return fd;
  }
  fstat(fd: number, options?: fs.StatSyncOptions): fs.Stats | fs.BigIntStats | undefined {
    const open = this.fds.get(fd);
    if (open === undefined) return undefined;
    const fields = open.held === null ? this.onDisk(open.path, 'fstat') : { ...fieldsOf(fs.fstatSync(fd, { bigint: true })), nlink: String(open.held.links) };
    return statsFrom(fields, options?.bigint === true);
  }
  close(fd: number): boolean {
    const open = this.fds.get(fd);
    if (open === undefined) return false;
    this.fds.delete(fd);
    if (open.held !== null) delete open.held.sha;
    fs.closeSync(fd);
    return true;
  }
  fchmod(fd: number, mode: number): boolean {
    if (!this.fds.has(fd)) return false;
    fs.fchmodSync(fd, mode);
    return true;
  }

  /* ------------------------------------------------------------------ Écritures, dans la vue seulement */

  chmod(path: string, mode: number): void {
    this.at(path, 'chmod');
    const node = this.nodes.get(path);
    if (node?.kind === 'file') fs.chmodSync(node.held.backing, mode);
    else if (node?.kind !== 'dir') this.nodes.set(path, { kind: 'same', from: node?.kind === 'same' ? node.from : path, mode: mode & 0o7777 });
  }
  mkdir(path: string, recursive: boolean): string | undefined {
    const present = this.there(path);
    if (present !== null) {
      if (recursive && kindOf(present) === 'dir') return undefined;
      // Une racine choisie peut être un lien vers un dossier : elle est là.
      throw failure('EEXIST', 'mkdir', path);
    }
    // Racine absente : son serveur ne la montre pas. Elle n'est jamais créée, et rien n'est relevé au-dessus d'elle.
    if (this.roots.some((r) => r.root === path)) throw failure('ENOENT', 'mkdir', path);
    let first: string | undefined;
    if (recursive) first = this.mkdir(dirname(path), true);
    else this.requireParent(path, 'mkdir');
    this.nodes.set(path, { kind: 'dir' });
    return first ?? path;
  }
  private take(path: string, syscall: string): Node {
    const st = this.at(path, syscall);
    if (kindOf(st) === 'dir') throw new Error(`Une vue ne déplace pas un dossier (${path}).`);
    return this.nodes.get(path) ?? { kind: 'same', from: path };
  }
  rename(from: string, to: string): void {
    const node = this.take(from, 'rename');
    this.requireParent(to, 'rename');
    const present = this.there(to);
    if (present !== null && kindOf(present) === 'dir') throw failure('EISDIR', 'rename', to);
    this.nodes.set(to, node);
    this.nodes.set(from, { kind: 'absent' });
  }
  link(from: string, to: string): void {
    const node = this.take(from, 'link');
    this.requireParent(to, 'link');
    if (this.there(to) !== null) throw failure('EEXIST', 'link', to);
    if (node.kind === 'file') node.held.links += 1;
    this.nodes.set(to, node);
  }
  unlink(path: string): void {
    const node = this.take(path, 'unlink');
    if (node.kind === 'file') node.held.links -= 1;
    this.nodes.set(path, { kind: 'absent' });
  }
  rmdir(path: string): void {
    if (kindOf(this.at(path, 'rmdir')) !== 'dir') throw failure('ENOTDIR', 'rmdir', path);
    if (this.readdir(path).length > 0) throw failure('ENOTEMPTY', 'rmdir', path);
    if (this.nodes.get(path)?.kind !== 'dir') throw new Error(`Une vue ne retire pas un dossier du disque (${path}).`);
    this.nodes.set(path, { kind: 'absent' });
  }
  rm(path: string, options: fs.RmOptions): void {
    const present = this.there(path);
    if (present === null) {
      if (options.force) return;
      throw failure('ENOENT', 'rm', path);
    }
    if (kindOf(present) !== 'dir') return this.unlink(path);
    if (!options.recursive) throw failure('EISDIR', 'rm', path);
    for (const name of this.readdir(path)) this.rm(join(path, name), options);
    this.rmdir(path);
  }

  /* ------------------------------------------------------------------ Ce qu'il reste à écrire */

  /** Différence entre la vue et le disque. Un fait peut encore manquer (`incomplete`) : le résultat est alors sans valeur. */
  effects(): { shared: Effect[]; local: Effect[] } {
    const shared: Effect[] = [];
    const local: Effect[] = [];
    for (const [path, node] of this.nodes) {
      if (node.kind === 'dir' || (node.kind === 'same' && node.from === path)) continue;
      try {
        const disk = this.diskOrNull(path);
        const old = disk === null ? null : stampOfFields(disk);
        const list = this.shareOf(path) === null ? local : shared;
        if (node.kind === 'absent') {
          if (old !== null) list.push({ op: 'remove', path, old });
          continue;
        }
        const st = this.at(path, 'lstat');
        const { size, sha256 } = this.digest(path);
        list.push({ op: 'put', path, source: node.kind === 'file' ? node.held.backing : this.backingOf(node.from), size, sha256, mode: Number(st.mode) & 0o777, old });
      } catch (e) {
        if (!(e instanceof MissingFact)) throw e;
      }
    }
    return { shared, local };
  }
}

/** Pendant un geste mené sur une vue : ce dossier s'écrit-il ? (réponse de `folderWritable`) */
export const viewWritable = (folder: string): FolderRefusal | null => (activeView() as ShareView).writable(folder) as FolderRefusal | null;

/** `path` est `root`, ou dessous. Texte seul : les chemins d'une vue sont bâtis sur celui de sa racine. */
const under = (root: string, path: string): boolean => path === root || (path.startsWith(root) && (root.endsWith(sep) || path[root.length] === sep || path[root.length] === '/'));
/** Dossier partagé le plus proche qui contient ce chemin. */
export function innermost(roots: readonly ShareRoot[], path: string): ShareRoot | null {
  let found: ShareRoot | null = null;
  for (const r of roots) if (under(r.root, path) && (found === null || r.root.length > found.root.length)) found = r;
  return found;
}
/** Chemin sous une racine, avec des « / ». */
export const nameUnder = (root: string, path: string): string => relative(root, path).split(sep).join('/');

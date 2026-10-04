/**
 * Magasin des contenus de l'espace (C5, `docs/CONTRACTS.md` §9.1 points 3 et 9 ; implémentation de K de `FilesPort`,
 * `src/backend/modules/types.ts`) : contenus rangés à plat sous `CONTENTS_DIR` (`files/.contents/<sha256>`), adressés
 * par empreinte, en lecture seule.
 * - `stage` : copie d'un fichier du poste (chemin absolu), empreinte calculée pendant la copie, `fsync`, renommage
 *   atomique d'un temporaire du magasin (même volume) ; le contenu rangé est **toujours** remplacé par la copie vérifiée
 *   (un rangé altéré à taille égale est ainsi réparé, revue MC48-K-6) ; le dépôt n'est **pas** une opération.
 * - `materialize` : copie d'un contenu du magasin vers `files/…` (segments portables seulement, jamais sous
 *   `CONTENTS_DIR` ni ses alias reconnus, jamais dans un dossier propre au poste) ; dossiers parents contrôlés un à un
 *   (vrais dossiers, aucun lien) **avant** toute création ; temporaire ouvert dans le magasin (jamais dans `files/…`,
 *   donc jamais transmis par la sauvegarde ni l'état initial), empreinte et taille vérifiées, `fsync` ; chemin réel du
 *   parent contrôlé juste avant **et** après le renommage, fichier retiré s'il est sorti de `files/` ; jamais de `chmod`
 *   sur la cible (revue MC48-K-1 ; sous Windows seulement, cible ordinaire à lien unique rendue inscriptible avant le
 *   remplacement) ; le temporaire n'est touché que par le descripteur de son écriture (`fsync`, `fchmod`, `fstat`),
 *   puis relu par `lstat` juste avant le renommage (fichier ordinaire, même `dev`/`ino`, revue MC49-K-1).
 * - **Limite écrite, telle que constatée (revues MC48-K-3, MC49-K-2)** : Node n'offre ni `openat` ni `renameat`. Un acteur
 *   local qui peut écrire dans `files/` (ou dans un de ses parents) et remplace un dossier par un lien entre deux
 *   contrôles peut faire écrire hors de `files/`, y compris pour un appel finalement accepté (essais E7b-2, E16, E17 de
 *   la revue) ; le retrait d'après renommage se fait **par chemin** : un nouveau remplacement entre la relecture
 *   (`dev`/`ino`) et le retrait peut faire retirer un homonyme dehors (E7b-3). Parade retenue (choix R-42 de la coordination) : sous POSIX,
 *   `materialize` refuse si `files/` ou un de ses parents n'appartient pas à l'utilisateur (ni à l'administrateur) ou
 *   est inscriptible par d'autres comptes sans bit collant ; il ne reste que l'acteur qui agit déjà sous le même compte.
 *   Sous Windows : limite écrite seulement. Les sauvegardes et l'état initial refusent les liens : rien de tel n'arrive
 *   d'un autre poste.
 * - fichiers temporaires d'un arrêt brutal : retirés par `cleanTemporaries()`, appelée explicitement à l'ouverture
 *   (jamais par le constructeur, qui ne touche pas au disque : revue MC48-K-7) ; seuls les noms `.pos-tmp-…` du magasin
 *   sont visés, jamais un contenu.
 * - aucune dépendance au réseau : la présence au point et avant le rejeu relève de `sync` (§9.1 point 9).
 */
import { createHash, randomBytes } from 'node:crypto';
import fs, { chmodSync, closeSync, createReadStream, fchmodSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, realpathSync, rmSync, statSync, unlinkSync, writeSync, type Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { fileRefSchema, isSafeFileRefName, SHA256_HEX, type FileRef } from '../../core/contracts/capture';
import { portableFileName } from '../../core/domain/archive-paths';
import type { BackendModule, FilesPort } from '../modules/types';
import { CONTENTS_DIR_NAME, isReservedFilesEntry, isShortNameAlias, isUnderContentsDir, resolvedFilesSegment, workspacePaths } from '../workspace/layout';

const TMP_PREFIX = '.pos-tmp-';
/** Longueur bornée d'un chemin relatif donné à `materialize` (caractères). */
export const MATERIALIZE_PATH_MAX = 1024;
/** Caractères retirés d'un nom affiché avant `portableFileName` (même classe que le contrat `FileRef`, revue MC48-K-5). */
const INVISIBLE_OR_CONTROL = /[\u0000-\u001f\u007f\u200b-\u200f\u061c\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g;

function validRef(ref: FileRef): FileRef {
  const r = fileRefSchema.safeParse(ref);
  if (!r.success) throw new PosError('VALIDATION', 'Référence de fichier invalide (empreinte, taille ou nom).');
  return r.data;
}

/** Segment montré dans un message : tel que reçu, échappé et borné (revue MC48-K-12). */
function shown(segment: string): string {
  const s = JSON.stringify(segment).replace(INVISIBLE_OR_CONTROL, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return s.length > 80 ? `${s.slice(0, 77)}…"` : s;
}

/** Nom affiché conforme à `fileRefSchema`, quel que soit le nom du fichier du poste. */
export function displayName(name: string): string {
  if (name.length <= 255 && isSafeFileRefName(name)) return name;
  const cleaned = portableFileName(name.replace(INVISIBLE_OR_CONTROL, ''), 'fichier', 255);
  return cleaned.length <= 255 && isSafeFileRefName(cleaned) ? cleaned : 'fichier';
}

/** Erreur du système de fichiers rendue au contrat (revue MC48-K-8) : jamais une erreur Node brute. */
export function fsError(e: unknown, what: string): PosError {
  if (PosError.is(e)) return e;
  const code = (e as { code?: string } | null)?.code;
  if (code === 'EEXIST' || code === 'ENOTDIR' || code === 'EISDIR') return new PosError('VALIDATION', `${what} : un fichier ou un dossier occupe déjà ce chemin.`);
  if (code === 'ENOENT') return new PosError('NOT_FOUND', `${what} : élément disparu pendant l’opération.`);
  return new PosError('INTERNAL', `${what} : erreur du système de fichiers${code ? ` (${code})` : ''}.`);
}

/** Temporaire écrit : identité relevée **sur le descripteur** de l'écriture (revue MC49-K-1). */
interface WrittenTemp {
  sha256: string;
  size: number;
  dev: number;
  ino: number;
}

/**
 * Copie `from` vers `to` (création exclusive, jamais à travers un lien) en calculant empreinte et taille ; tout ce qui
 * suit l'écriture passe par le **descripteur** (revue MC49-K-1) : `fsync` (MC48-K-11), mode final (`fchmod`), identité
 * (`fstat`) ; jamais un `chmod`, `stat` ni une réouverture par chemin.
 */
async function copyHashing(from: string, to: string, limit: number | null, finalMode: number): Promise<WrittenTemp> {
  const hash = createHash('sha256');
  let size = 0;
  const fd = openSync(to, 'wx', 0o600);
  try {
    for await (const chunk of createReadStream(from) as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (limit !== null && size > limit) throw new PosError('VALIDATION', `Fichier trop volumineux (au-delà de ${limit} octets) : rien n’est copié.`);
      hash.update(chunk);
      let off = 0;
      while (off < chunk.length) off += writeSync(fd, chunk, off, chunk.length - off);
    }
    fsyncSync(fd);
    fchmodSync(fd, finalMode);
    const st = fstatSync(fd);
    return { sha256: hash.digest('hex'), size, dev: st.dev, ino: st.ino };
  } finally {
    closeSync(fd);
  }
}

/** Juste avant le renommage : le temporaire est toujours **notre** fichier ordinaire (même `dev`/`ino`), jamais un lien. */
function requireOurTemp(tmp: string, written: WrittenTemp): void {
  const st = lstatOrNull(tmp);
  if (!st || st.isSymbolicLink() || !st.isFile() || st.dev !== written.dev || st.ino !== written.ino) {
    throw new PosError('VALIDATION', 'Fichier temporaire du magasin remplacé pendant la copie : refusé.');
  }
}

/**
 * POSIX (revue MC49-K-2, choix R-42 de la coordination) : `files/` et chacun de ses parents appartiennent à
 * l'utilisateur (ou à l'administrateur, `uid` 0) et ne sont inscriptibles par d'autres (`mode & 0o022`) que s'ils
 * portent le bit collant (un autre compte n'y renomme ni ne retire nos entrées) ; sinon un autre compte pourrait
 * remplacer un dossier par un lien pendant l'écriture. Sous Windows : limite écrite seulement.
 */
function requireTrustedAncestry(start: string): void {
  if (process.platform === 'win32' || typeof process.getuid !== 'function') return;
  const uid = process.getuid();
  let cur = start;
  for (;;) {
    const st = lstatSync(cur);
    if (st.isSymbolicLink()) throw new PosError('VALIDATION', `Chemin de l’espace par un lien (${shown(cur)}) : écriture refusée.`);
    if (st.uid !== uid && st.uid !== 0) throw new PosError('VALIDATION', `Dossier ${shown(cur)} d’un autre compte : écriture refusée (un autre compte pourrait la détourner).`);
    if ((st.mode & 0o022) !== 0 && (st.mode & 0o1000) === 0) throw new PosError('VALIDATION', `Dossier ${shown(cur)} inscriptible par d’autres comptes : écriture refusée (un autre compte pourrait la détourner).`);
    const up = dirname(cur);
    if (up === cur) return;
    cur = up;
  }
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { force: true, recursive: true });
  } catch {
    /* temporaire : retiré au nettoyage suivant */
  }
}

function lstatOrNull(path: string): Stats | null {
  try {
    return lstatSync(path);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw e;
  }
}

/** Vrai dossier (jamais un lien) ; sinon `VALIDATION`. */
function requireRealDir(path: string, label: string): void {
  const st = lstatOrNull(path);
  if (!st) return;
  if (st.isSymbolicLink()) throw new PosError('VALIDATION', `${label} est un lien : refusé (jamais d’écriture hors de l’espace).`);
  if (!st.isDirectory()) throw new PosError('VALIDATION', `${label} : un fichier occupe ce chemin.`);
}

export class WorkspaceContentStore implements FilesPort {
  private readonly files: string;
  private readonly root: string;
  private readonly stationDirs: Set<string>;

  /** Ne touche pas au disque (revue MC48-K-7, MC48-K-8) : le nettoyage est `cleanTemporaries()`, appelée à l'ouverture. */
  constructor(directory: string, modules: readonly BackendModule[] = []) {
    const paths = workspacePaths(directory);
    this.files = paths.files;
    this.root = paths.contents;
    this.stationDirs = new Set(modules.flatMap((m) => m.replication?.stationFileDirs ?? []).map((d) => resolvedFilesSegment(d)));
  }

  /**
   * Retire les fichiers temporaires d'un arrêt brutal (`.pos-tmp-…` du magasin, fichiers ou dossiers) ; jamais un
   * contenu. À appeler à l'ouverture de l'espace, avant tout dépôt. Rend le nombre d'éléments retirés.
   */
  cleanTemporaries(): number {
    try {
      this.requireRoot(false);
      let n = 0;
      for (const name of lstatOrNull(this.root) ? readdirSync(this.root) : []) {
        if (!name.startsWith(TMP_PREFIX)) continue;
        removeQuietly(join(this.root, name));
        n += 1;
      }
      return n;
    } catch (e) {
      throw fsError(e, 'Nettoyage du magasin des contenus');
    }
  }

  /** `files/` et `files/.contents` : vrais dossiers (jamais des liens, revue MC48-K-14) ; créés au besoin. */
  private requireRoot(create: boolean): void {
    requireRealDir(this.files, '« files/ »');
    requireRealDir(this.root, `« files/${CONTENTS_DIR_NAME} »`);
    if (!create) return;
    if (!lstatOrNull(this.files)) mkdirSync(this.files);
    if (!lstatOrNull(this.root)) mkdirSync(this.root);
    requireRealDir(this.files, '« files/ »');
    requireRealDir(this.root, `« files/${CONTENTS_DIR_NAME} »`);
  }

  private contentPath(sha256: string): string {
    if (!SHA256_HEX.test(sha256)) throw new PosError('VALIDATION', 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).');
    return join(this.root, sha256);
  }

  private tempPath(): string {
    return join(this.root, `${TMP_PREFIX}${randomBytes(8).toString('hex')}`);
  }

  async stage(absolutePath: string, opts: { maxBytes?: number } = {}): Promise<FileRef> {
    if (typeof absolutePath !== 'string' || !isAbsolute(absolutePath)) throw new PosError('VALIDATION', 'Chemin absolu du fichier attendu.');
    const name = basename(absolutePath);
    let st;
    try {
      st = statSync(absolutePath);
    } catch {
      throw new PosError('NOT_FOUND', `Fichier introuvable : ${shown(name)}.`);
    }
    if (!st.isFile()) throw new PosError('VALIDATION', `${shown(name)} n’est pas un fichier.`);
    const limit = opts.maxBytes ?? null;
    if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0)) throw new PosError('VALIDATION', 'Taille maximale invalide.');
    if (limit !== null && st.size > limit) throw new PosError('VALIDATION', `Fichier trop volumineux (${st.size} octets, ${limit} au plus) : rien n’est copié.`);
    let tmp: string | null = null;
    try {
      this.requireRoot(true);
      tmp = this.tempPath();
      const got = await copyHashing(absolutePath, tmp, limit, 0o444);
      const target = this.contentPath(got.sha256);
      const existing = lstatOrNull(target);
      if (existing && (existing.isSymbolicLink() || !existing.isFile())) throw new PosError('VALIDATION', 'Le magasin des contenus contient autre chose qu’un fichier à cette empreinte : refusé.');
      requireOurTemp(tmp, got);
      // Toujours remplacé par la copie vérifiée (revue MC48-K-6) ; sous Windows, un rangé en lecture seule ordinaire et à
      // lien unique est rendu inscriptible avant (le renommage y refuse sinon).
      if (existing && process.platform === 'win32' && existing.nlink === 1) chmodSync(target, 0o644);
      fs.renameSync(tmp, target);
      tmp = null;
      return { sha256: got.sha256, size: got.size, fileName: displayName(name) };
    } catch (e) {
      if (tmp) removeQuietly(tmp);
      if (PosError.is(e)) throw e;
      throw fsError(e, `Dépôt de ${shown(name)}`);
    }
  }

  private present(path: string, size: number): boolean {
    const st = lstatOrNull(path);
    return !!st && st.isFile() && st.size === size;
  }

  has(ref: FileRef): boolean {
    const r = validRef(ref);
    return this.present(this.contentPath(r.sha256), r.size);
  }

  pathOf(ref: FileRef): string {
    const r = validRef(ref);
    const path = this.contentPath(r.sha256);
    if (!this.present(path, r.size)) throw new PosError('NOT_FOUND', `Contenu absent du magasin de l’espace (${shown(r.fileName)}).`);
    return path;
  }

  /** Segments de `relativePath` contrôlés : `files/…`, portables, ni `CONTENTS_DIR` ni dossier propre au poste. */
  private segmentsOf(relativePath: string): string[] {
    if (typeof relativePath !== 'string' || relativePath.length === 0 || relativePath.length > MATERIALIZE_PATH_MAX || relativePath.includes('\\')) {
      throw new PosError('VALIDATION', `Chemin relatif attendu (séparateurs « / », sous « files/ », ${MATERIALIZE_PATH_MAX} caractères au plus).`);
    }
    const parts = relativePath.split('/');
    if (parts.length < 2 || parts[0] !== 'files') throw new PosError('VALIDATION', 'Chemin attendu sous « files/ ».');
    for (const seg of parts.slice(1)) {
      if (seg.length > 255 || Buffer.byteLength(seg, 'utf8') > 255 || !isSafeFileRefName(seg)) throw new PosError('VALIDATION', `Segment de chemin non portable : ${shown(seg)}.`);
    }
    if (isShortNameAlias(parts[1]!)) throw new PosError('VALIDATION', 'Nom court de Windows (forme 8.3, `~N`) refusé au premier niveau de files/.');
    if (isUnderContentsDir(relativePath) || isReservedFilesEntry(parts[1]!)) throw new PosError('VALIDATION', 'Chemin réservé au magasin des contenus de l’espace.');
    if (this.stationDirs.has(resolvedFilesSegment(parts[1]!))) throw new PosError('VALIDATION', `Chemin dans un dossier propre au poste (${shown(parts[1]!)}) : refusé.`);
    return parts.slice(1);
  }

  /** Chemin réel attendu du dossier parent : celui de `files/`, puis les segments, sans lien (comparaison exacte). */
  private parentIsExpected(filesReal: string, dirs: readonly string[]): boolean {
    try {
      return realpathSync(join(this.files, ...dirs)) === join(filesReal, ...dirs);
    } catch {
      return false;
    }
  }

  async materialize(ref: FileRef, relativePath: string, opts: { readOnly?: boolean } = {}): Promise<void> {
    const r = validRef(ref);
    const segs = this.segmentsOf(relativePath);
    const source = this.pathOf(r);
    const dirs = segs.slice(0, -1);
    const target = join(this.files, ...segs);
    let tmp: string | null = null;
    try {
      this.requireRoot(true);
      requireTrustedAncestry(this.files);
      const filesReal = realpathSync(this.files);
      // Parents contrôlés un à un **avant** toute création (revue MC48-K-2) : vrai dossier existant, ou créé puis relu.
      let cur = this.files;
      for (const d of dirs) {
        cur = join(cur, d);
        const st = lstatOrNull(cur);
        if (!st) mkdirSync(cur);
        requireRealDir(cur, `Le dossier ${shown(d)}`);
      }
      // Temporaire dans le magasin (même volume, jamais transmis), empreinte et taille vérifiées.
      tmp = this.tempPath();
      const got = await copyHashing(source, tmp, r.size, opts.readOnly ? 0o444 : 0o644);
      if (got.sha256 !== r.sha256 || got.size !== r.size) throw new PosError('VALIDATION', `Contenu altéré dans le magasin de l’espace (${shown(r.fileName)}) : rien n’est écrit.`);
      // Juste avant le renommage : parent toujours sous `files/` sans lien, cible toujours ordinaire (revue MC48-K-3).
      if (!this.parentIsExpected(filesReal, dirs)) throw new PosError('VALIDATION', 'Dossier de destination remplacé par un lien : refusé.');
      const now = lstatOrNull(target);
      if (now && (now.isSymbolicLink() || !now.isFile())) throw new PosError('VALIDATION', 'Un lien ou un dossier occupe déjà ce chemin : refusé.');
      // Aucun `chmod` de la cible (revue MC48-K-1) ; sous Windows seulement, cible ordinaire à lien unique.
      if (now && process.platform === 'win32' && now.nlink === 1) chmodSync(target, 0o644);
      requireOurTemp(tmp, got);
      fs.renameSync(tmp, target);
      tmp = null;
      // Après le renommage : si le parent est sorti de `files/` entre-temps, le fichier écrit (le nôtre) est retiré.
      if (!this.parentIsExpected(filesReal, dirs)) {
        const placed = lstatOrNull(target);
        if (placed && placed.dev === got.dev && placed.ino === got.ino) unlinkSync(target);
        throw new PosError('VALIDATION', 'Dossier de destination remplacé par un lien pendant l’écriture : fichier retiré, refusé.');
      }
    } catch (e) {
      if (tmp) removeQuietly(tmp);
      throw fsError(e, 'Écriture du fichier');
    }
  }
}

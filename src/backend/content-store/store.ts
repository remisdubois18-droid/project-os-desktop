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
 *   remplacement).
 * - **Limite écrite (revue MC48-K-3)** : Node n'offre ni `openat` ni `renameat` ; un acteur local qui peut écrire dans
 *   `files/` et remplace un dossier parent par un lien **entre** deux contrôles peut encore faire écrire hors de
 *   `files/` pendant un instant ; le contrôle après le renommage retire alors le fichier écrit (même `dev`/`ino`) et
 *   refuse. Les sauvegardes et l'état initial refusent les liens : rien de tel n'arrive d'un autre poste.
 * - fichiers temporaires d'un arrêt brutal : retirés par `cleanTemporaries()`, appelée explicitement à l'ouverture
 *   (jamais par le constructeur, qui ne touche pas au disque : revue MC48-K-7) ; seuls les noms `.pos-tmp-…` du magasin
 *   sont visés, jamais un contenu.
 * - aucune dépendance au réseau : la présence au point et avant le rejeu relève de `sync` (§9.1 point 9).
 */
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, closeSync, createReadStream, createWriteStream, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, type Stats } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { PosError } from '../../core/contracts/errors';
import { fileRefSchema, isSafeFileRefName, SHA256_HEX, type FileRef } from '../../core/contracts/capture';
import { portableFileName } from '../../core/domain/archive-paths';
import type { BackendModule, FilesPort } from '../modules/types';
import { CONTENTS_DIR_NAME, isReservedFilesEntry, isUnderContentsDir, workspacePaths } from '../workspace/layout';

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
  const s = JSON.stringify(segment);
  return s.length > 80 ? `${s.slice(0, 77)}…"` : s;
}

/** Nom affiché conforme à `fileRefSchema`, quel que soit le nom du fichier du poste. */
export function displayName(name: string): string {
  if (name.length <= 255 && isSafeFileRefName(name)) return name;
  const cleaned = portableFileName(name.replace(INVISIBLE_OR_CONTROL, ''), 'fichier', 255);
  return cleaned.length <= 255 && isSafeFileRefName(cleaned) ? cleaned : 'fichier';
}

/** Erreur du système de fichiers rendue au contrat (revue MC48-K-8) : jamais une erreur Node brute. */
function fsError(e: unknown, what: string): PosError {
  if (PosError.is(e)) return e;
  const code = (e as { code?: string } | null)?.code;
  if (code === 'EEXIST' || code === 'ENOTDIR' || code === 'EISDIR') return new PosError('VALIDATION', `${what} : un fichier ou un dossier occupe déjà ce chemin.`);
  if (code === 'ENOENT') return new PosError('NOT_FOUND', `${what} : élément disparu pendant l’opération.`);
  return new PosError('INTERNAL', `${what} : erreur du système de fichiers${code ? ` (${code})` : ''}.`);
}

/** Copie `from` vers `to` (création exclusive) en calculant empreinte et taille ; `fsync` avant de rendre la main. */
async function copyHashing(from: string, to: string, limit: number | null): Promise<{ sha256: string; size: number }> {
  const hash = createHash('sha256');
  let size = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      if (limit !== null && size > limit) return done(new PosError('VALIDATION', `Fichier trop volumineux (au-delà de ${limit} octets) : rien n’est copié.`));
      hash.update(chunk);
      done(null, chunk);
    },
  });
  await pipeline(createReadStream(from), meter, createWriteStream(to, { flags: 'wx', mode: 0o600 }));
  // Écriture durable avant tout renommage (revue MC48-K-11).
  const fd = openSync(to, 'r+');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  return { sha256: hash.digest('hex'), size };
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
    if ((e as { code?: string }).code === 'ENOENT') return null;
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
    this.stationDirs = new Set(modules.flatMap((m) => m.replication?.stationFileDirs ?? []).map((d) => d.toLowerCase()));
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
      const got = await copyHashing(absolutePath, tmp, limit);
      const target = this.contentPath(got.sha256);
      const existing = lstatOrNull(target);
      if (existing && !existing.isFile()) throw new PosError('VALIDATION', 'Le magasin des contenus contient autre chose qu’un fichier à cette empreinte : refusé.');
      chmodSync(tmp, 0o444);
      // Toujours remplacé par la copie vérifiée (revue MC48-K-6) ; sous Windows, un rangé en lecture seule ordinaire et à
      // lien unique est rendu inscriptible avant (le renommage y refuse sinon).
      if (existing && process.platform === 'win32' && existing.nlink === 1) chmodSync(target, 0o644);
      renameSync(tmp, target);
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
      if (seg.length > 255 || !isSafeFileRefName(seg)) throw new PosError('VALIDATION', `Segment de chemin non portable : ${shown(seg)}.`);
    }
    if (isUnderContentsDir(relativePath) || isReservedFilesEntry(parts[1]!)) throw new PosError('VALIDATION', 'Chemin réservé au magasin des contenus de l’espace.');
    if (this.stationDirs.has(parts[1]!.toLowerCase())) throw new PosError('VALIDATION', `Chemin dans un dossier propre au poste (${shown(parts[1]!)}) : refusé.`);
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
      const filesReal = realpathSync(this.files);
      // Parents contrôlés un à un **avant** toute création (revue MC48-K-2) : vrai dossier existant, ou créé puis relu.
      let cur = this.files;
      for (const d of dirs) {
        cur = join(cur, d);
        const st = lstatOrNull(cur);
        if (!st) mkdirSync(cur);
        requireRealDir(cur, `Le dossier ${shown(d)}`);
      }
      const before = lstatOrNull(target);
      if (before && (before.isSymbolicLink() || !before.isFile())) throw new PosError('VALIDATION', 'Un lien ou un dossier occupe déjà ce chemin : refusé.');
      // Temporaire dans le magasin (même volume, jamais transmis), empreinte et taille vérifiées.
      tmp = this.tempPath();
      const got = await copyHashing(source, tmp, r.size);
      if (got.sha256 !== r.sha256 || got.size !== r.size) throw new PosError('VALIDATION', `Contenu altéré dans le magasin de l’espace (${shown(r.fileName)}) : rien n’est écrit.`);
      chmodSync(tmp, opts.readOnly ? 0o444 : 0o644);
      const ours = statSync(tmp);
      // Juste avant le renommage : parent toujours sous `files/` sans lien, cible toujours ordinaire (revue MC48-K-3).
      if (!this.parentIsExpected(filesReal, dirs)) throw new PosError('VALIDATION', 'Dossier de destination remplacé par un lien : refusé.');
      const now = lstatOrNull(target);
      if (now && (now.isSymbolicLink() || !now.isFile())) throw new PosError('VALIDATION', 'Un lien ou un dossier occupe déjà ce chemin : refusé.');
      // Aucun `chmod` de la cible (revue MC48-K-1) ; sous Windows seulement, cible ordinaire à lien unique.
      if (now && process.platform === 'win32' && now.nlink === 1) chmodSync(target, 0o644);
      renameSync(tmp, target);
      tmp = null;
      // Après le renommage : si le parent est sorti de `files/` entre-temps, le fichier écrit (le nôtre) est retiré.
      if (!this.parentIsExpected(filesReal, dirs)) {
        const placed = lstatOrNull(target);
        if (placed && placed.dev === ours.dev && placed.ino === ours.ino) unlinkSync(target);
        throw new PosError('VALIDATION', 'Dossier de destination remplacé par un lien pendant l’écriture : fichier retiré, refusé.');
      }
    } catch (e) {
      if (tmp) removeQuietly(tmp);
      throw fsError(e, 'Écriture du fichier');
    }
  }
}

/**
 * Magasin des contenus de l'espace (C5, `docs/CONTRACTS.md` §9.1 points 3 et 9 ; implémentation de K de `FilesPort`,
 * `src/backend/modules/types.ts`) : contenus rangés à plat sous `CONTENTS_DIR` (`files/.contents/<sha256>`), adressés
 * par empreinte, en lecture seule, jamais modifiés ni déplacés une fois rangés.
 * - `stage` : copie d'un fichier du poste, empreinte calculée pendant la copie, renommage atomique (fichier temporaire
 *   dans le magasin, même volume) ; sans effet si le contenu y est déjà ; le dépôt n'est **pas** une opération.
 * - `materialize` : copie atomique d'un contenu du magasin vers `files/…` (segments portables seulement, chemin
 *   normalisé, jamais sous `CONTENTS_DIR` ni sous un dossier propre au poste, jamais hors de `files/` par un lien),
 *   empreinte vérifiée pendant la copie ; `fileName` n'est jamais un segment de chemin (K14L-6).
 * - aucune dépendance au réseau : la présence au point et avant le rejeu relève de `sync` (§9.1 point 9).
 * La préparation de l'état initial retire de la copie tout contenu non désigné par `managedFiles` (`sync/station.ts`,
 * K14L-13) ; un fichier temporaire laissé par un arrêt brutal (`.pos-tmp-…`) n'est donc jamais transmis, et il est
 * retiré à l'ouverture du magasin.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync, statSync, chmodSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { PosError } from '../../core/contracts/errors';
import { fileRefSchema, isSafeFileRefName, SHA256_HEX, type FileRef } from '../../core/contracts/capture';
import { portableFileName } from '../../core/domain/archive-paths';
import type { BackendModule, FilesPort } from '../modules/types';
import { isReservedFilesEntry, isUnderContentsDir, workspacePaths } from '../workspace/layout';

const TMP_PREFIX = '.pos-tmp-';
/** Longueur bornée d'un chemin relatif donné à `materialize` (caractères). */
export const MATERIALIZE_PATH_MAX = 1024;

function validRef(ref: FileRef): FileRef {
  const r = fileRefSchema.safeParse(ref);
  if (!r.success) throw new PosError('VALIDATION', 'Référence de fichier invalide (empreinte, taille ou nom).');
  return r.data;
}

/** Copie `from` vers `to` en calculant l'empreinte et la taille ; `limit` : au-delà, copie interrompue (`VALIDATION`). */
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
  return { sha256: hash.digest('hex'), size };
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch {
    /* fichier temporaire : retiré à l'ouverture suivante du magasin */
  }
}

export class WorkspaceContentStore implements FilesPort {
  private readonly directory: string;
  private readonly root: string;
  private readonly stationDirs: Set<string>;

  constructor(directory: string, modules: readonly BackendModule[] = []) {
    const paths = workspacePaths(directory);
    this.directory = paths.directory;
    this.root = paths.contents;
    this.stationDirs = new Set(modules.flatMap((m) => m.replication?.stationFileDirs ?? []).map((d) => d.toLowerCase()));
    // Fichiers temporaires d'un arrêt brutal : retirés (jamais un contenu, jamais transmis).
    if (existsSync(this.root)) {
      for (const name of readdirSync(this.root)) if (name.startsWith(TMP_PREFIX)) removeQuietly(join(this.root, name));
    }
  }

  private contentPath(sha256: string): string {
    if (!SHA256_HEX.test(sha256)) throw new PosError('VALIDATION', 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).');
    return join(this.root, sha256);
  }

  async stage(absolutePath: string, opts: { maxBytes?: number } = {}): Promise<FileRef> {
    const name = basename(absolutePath);
    let st;
    try {
      st = statSync(absolutePath);
    } catch {
      throw new PosError('NOT_FOUND', `Fichier introuvable : « ${portableFileName(name, 'fichier', 255)} ».`);
    }
    if (!st.isFile()) throw new PosError('VALIDATION', `« ${portableFileName(name, 'fichier', 255)} » n’est pas un fichier.`);
    const limit = opts.maxBytes ?? null;
    if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0)) throw new PosError('VALIDATION', 'Taille maximale invalide.');
    if (limit !== null && st.size > limit) throw new PosError('VALIDATION', `Fichier trop volumineux (${st.size} octets, ${limit} au plus) : rien n’est copié.`);
    mkdirSync(this.root, { recursive: true });
    const tmp = join(this.root, `${TMP_PREFIX}${randomBytes(8).toString('hex')}`);
    let got: { sha256: string; size: number };
    try {
      got = await copyHashing(absolutePath, tmp, limit);
    } catch (e) {
      removeQuietly(tmp);
      if (PosError.is(e)) throw e;
      throw new PosError('VALIDATION', `Fichier illisible : « ${portableFileName(name, 'fichier', 255)} » (${e instanceof Error ? e.message : String(e)}).`);
    }
    const target = this.contentPath(got.sha256);
    if (this.present(target, got.size)) removeQuietly(tmp);
    else {
      chmodSync(tmp, 0o444);
      try {
        renameSync(tmp, target);
      } catch (e) {
        removeQuietly(tmp);
        // Déposé entre-temps par un autre appel : même contenu (même empreinte), rien à faire.
        if (!this.present(target, got.size)) throw new PosError('INTERNAL', `Rangement du contenu impossible (${e instanceof Error ? e.message : String(e)}).`);
      }
    }
    const fileName = isSafeFileRefName(name) && name.length <= 255 ? name : portableFileName(name, 'fichier', 255);
    return { sha256: got.sha256, size: got.size, fileName };
  }

  private present(path: string, size: number): boolean {
    try {
      const st = lstatSync(path);
      return st.isFile() && st.size === size;
    } catch {
      return false;
    }
  }

  has(ref: FileRef): boolean {
    const r = validRef(ref);
    return this.present(this.contentPath(r.sha256), r.size);
  }

  pathOf(ref: FileRef): string {
    const r = validRef(ref);
    const path = this.contentPath(r.sha256);
    if (!this.present(path, r.size)) throw new PosError('NOT_FOUND', `Contenu absent du magasin de l’espace (« ${r.fileName} »).`);
    return path;
  }

  /** Segments de `relativePath` contrôlés : `files/…`, portables, ni `CONTENTS_DIR` ni dossier propre au poste. */
  private targetOf(relativePath: string): string[] {
    if (typeof relativePath !== 'string' || relativePath.length === 0 || relativePath.length > MATERIALIZE_PATH_MAX || relativePath.includes('\\')) {
      throw new PosError('VALIDATION', 'Chemin relatif attendu (séparateurs « / », sous « files/ »).');
    }
    const parts = relativePath.split('/');
    if (parts.length < 2 || parts[0] !== 'files') throw new PosError('VALIDATION', 'Chemin attendu sous « files/ ».');
    for (const seg of parts.slice(1)) {
      if (!isSafeFileRefName(seg) || seg.length > 255) throw new PosError('VALIDATION', `Segment de chemin non portable : « ${portableFileName(seg, '?', 64)} ».`);
    }
    if (isUnderContentsDir(relativePath) || isReservedFilesEntry(parts[1]!)) throw new PosError('VALIDATION', 'Chemin réservé au magasin des contenus de l’espace.');
    if (this.stationDirs.has(parts[1]!.toLowerCase())) throw new PosError('VALIDATION', `Chemin dans un dossier propre au poste (« ${parts[1]} ») : refusé.`);
    return parts;
  }

  async materialize(ref: FileRef, relativePath: string, opts: { readOnly?: boolean } = {}): Promise<void> {
    const r = validRef(ref);
    const parts = this.targetOf(relativePath);
    const source = this.pathOf(r);
    const target = join(this.directory, ...parts);
    const parent = dirname(target);
    mkdirSync(parent, { recursive: true });
    // Aucun lien qui ferait sortir de `files/` (dossier existant remplacé par un lien) : chemin réel contrôlé.
    const filesReal = realpathSync(join(this.directory, 'files'));
    const parentReal = realpathSync(parent);
    if (parentReal !== filesReal && !parentReal.startsWith(filesReal + sep)) throw new PosError('VALIDATION', 'Chemin hors du dossier « files/ » de l’espace (lien) : refusé.');
    if (existsSync(target) && !lstatSync(target).isFile()) throw new PosError('VALIDATION', 'Un dossier ou un lien occupe déjà ce chemin.');
    const tmp = join(parent, `${TMP_PREFIX}${randomBytes(8).toString('hex')}`);
    try {
      const got = await copyHashing(source, tmp, r.size);
      if (got.sha256 !== r.sha256 || got.size !== r.size) throw new PosError('VALIDATION', `Contenu altéré dans le magasin de l’espace (« ${r.fileName} ») : rien n’est écrit.`);
      if (opts.readOnly) chmodSync(tmp, 0o444);
      else chmodSync(tmp, 0o644);
      // Fichier en lecture seule déjà présent : rendu inscriptible avant le remplacement (Windows refuse sinon).
      if (existsSync(target)) chmodSync(target, 0o644);
      renameSync(tmp, target);
    } catch (e) {
      removeQuietly(tmp);
      if (PosError.is(e)) throw e;
      throw new PosError('INTERNAL', `Écriture du fichier impossible (${e instanceof Error ? e.message : String(e)}).`);
    }
  }
}

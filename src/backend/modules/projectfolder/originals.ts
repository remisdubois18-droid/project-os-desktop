/**
 * Fichiers d'un projet à leur place ordinaire : l'Espace de travail, ou le dossier des documents réglé sur ce poste. Ce dernier peut être un
 * partage, sur un autre serveur que le dossier du projet : il est atteint par son propre programme, et un fichier qui va de l'un à l'autre
 * passe par l'Espace de travail. Le silence de l'un n'est ainsi jamais mis au compte de l'autre.
 */
import { mkdir, readdir, unlink } from 'node:fs/promises';
import { basename, dirname, relative, sep } from 'node:path';
import { contentOf, moveAside, stampSync, type Content } from '../../shared/files-io';
import type { GestureArgs, GestureName, GestureResult, Under } from '../../shared/gestures';
import { locationOf } from '../../shared/location';
import { relationOf } from '../../util/folder-relation';
import { documentsFolderOf, sharedDocumentPath } from '../../workspace/integrity';
import { isWhole, keptContentsOf, keptSha } from '../../workspace/kept-contents';
import { withPassage } from '../../workspace/passage';
import type { FolderAccess } from './access';

/** Un geste du dossier du projet, sur son emplacement. */
type InFolder = <N extends GestureName>(name: N, args: GestureArgs<N>) => Promise<GestureResult<N>>;

export class Originals {
  constructor(private readonly access: FolderAccess) {}

  private get workspace(): string {
    return this.access.s.info.directory;
  }

  path(rel: string): string {
    return sharedDocumentPath(this.access.s.db, this.workspace, rel);
  }

  /** Dossier des documents, si `path` y est ; `null` : dans l'Espace de travail. */
  private commonFolder(path: string): string | null {
    const folder = documentsFolderOf(this.access.s.db);
    return folder !== null && ['inside', 'same'].includes(relationOf(path, folder)) && relationOf(path, this.workspace) === 'apart' ? folder : null;
  }

  private ask<N extends GestureName>(folder: string, name: N, args: GestureArgs<N>): Promise<GestureResult<N>> {
    return this.access.shared.ask(locationOf(folder), folder, name, args);
  }

  private under(folder: string, path: string): Under {
    return { root: folder, name: relative(folder, path).split(sep).join('/'), judged: true };
  }

  names(dir: string): Promise<string[] | null> {
    const folder = this.commonFolder(dir);
    return folder === null ? readdir(dir) : this.ask(folder, 'names', { dir });
  }

  /** `rel` : un fichier, ou un contenu gardé par l'application (`keptName`). */
  content(rel: string): Promise<Content | null> {
    const kept = keptSha(rel);
    if (kept !== null) return this.keptContent(kept);
    const path = this.path(rel);
    const folder = this.commonFolder(path);
    return folder === null ? contentOf(path) : this.ask(folder, 'content', this.under(folder, path));
  }

  /** Identité et dates, relevées ensemble ; `null` : absent. */
  async stamps(rels: readonly string[]): Promise<Map<string, string | null>> {
    const paths = rels.map((rel) => this.path(rel));
    const common = paths.filter((path) => this.commonFolder(path) !== null);
    const folder = documentsFolderOf(this.access.s.db);
    const asked = folder === null || common.length === 0 ? [] : await this.ask(folder, 'stamps', { paths: common });
    const known = new Map(common.map((path, i) => [path, asked[i]!]));
    return new Map(rels.map((rel, i) => [rel, known.has(paths[i]!) ? known.get(paths[i]!)! : stampSync(paths[i]!)]));
  }

  /** Relu en entier ; `null` : absent ou abîmé. */
  private async keptContent(sha256: string): Promise<Content | null> {
    const contents = keptContentsOf(this.access.s.db);
    const found = contents?.find(sha256) ?? null;
    return found !== null && (await isWhole(contents!, sha256)) ? { sha256, ...found, stamp: '' } : null;
  }

  /** Rend le fichier lisible sur le disque du poste le temps de `use`. L'identité rendue est toujours celle de l'original. */
  async lend(rel: string, use: (source: string) => Promise<Content | null>): Promise<Content | null> {
    const kept = keptSha(rel);
    if (kept !== null) return keptContentsOf(this.access.s.db)?.lend({ sha256: kept, fileName: 'original' }, use) ?? null;
    const path = this.path(rel);
    const folder = this.commonFolder(path);
    if (folder === null) return use(path);
    return withPassage(this.workspace, async (source) => {
      const brought = await this.ask(folder, 'bring', { from: this.under(folder, path), target: source, reread: false });
      if (brought === null) return null;
      const used = await use(source);
      return used === null ? null : { ...used, stamp: brought.stamp };
    });
  }

  /** Apporte `from`, du dossier du projet, à la place ordinaire de `rel`, qui doit être libre. */
  async receive(inFolder: InFolder, from: Under, rel: string): Promise<Content | null> {
    const target = this.path(rel);
    const folder = this.commonFolder(target);
    if (folder === null) {
      await mkdir(dirname(target), { recursive: true });
      return inFolder('bring', { from, target, reread: true });
    }
    return withPassage(this.workspace, async (source) => {
      const brought = await inFolder('bring', { from, target: source, reread: true });
      if (brought === null) return null;
      this.access.requireOwned();
      await this.ask(folder, 'makeDir', { dir: dirname(target) });
      const placed = await this.ask(folder, 'depositNew', { source, dir: dirname(target), name: basename(target), create: false });
      if (placed !== 'written') throw Object.assign(new Error('Ce nom est pris.'), { code: 'EEXIST', path: target });
      return brought;
    });
  }

  /** Retire le fichier s'il a encore ce contenu. */
  async remove(rel: string, sha256: string): Promise<void> {
    const now = await this.content(rel);
    if (now?.sha256 !== sha256) return;
    const path = this.path(rel);
    const folder = this.commonFolder(path);
    if (folder === null) await unlink(path);
    else await this.ask(folder, 'remove', { file: this.under(folder, path), stamp: now.stamp });
  }

  /** Met le fichier de côté dans l'Espace de travail. Il quitte sa place seulement une fois sa copie relue. */
  async setAside(rel: string, to: string): Promise<void> {
    const path = this.path(rel);
    const folder = this.commonFolder(path);
    if (folder === null) return moveAside(path, to);
    await mkdir(dirname(to), { recursive: true, mode: 0o700 });
    const file = this.under(folder, path);
    const kept = await this.ask(folder, 'bring', { from: file, target: to, reread: true });
    if (kept !== null) await this.ask(folder, 'remove', { file, stamp: kept.stamp });
  }
}

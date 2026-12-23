/**
 * Pièces du « Dossier des documents » quand il est sur un serveur : relevées et lues par le programme des dossiers partagés, jamais par la
 * partie locale, qu'un serveur muet figerait. Au premier silence, tout ce qui reste est « non vérifié » : rien n'est prouvé absent.
 */
import type { SharedDocumentState } from '../../core/contracts/api/backup';
import { PosError } from '../../core/contracts/errors';
import { sharedFolders, wentSilent, type GestureOptions } from '../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../shared/gestures';
import { kindOf } from '../shared/inspect';
import { locationOf } from '../shared/location';
import { SHARED_FOLDER_RULES } from '../shared/rules';
import { isAwayFrom } from '../shared/station';
import { DOCUMENTS_FILES_PREFIX } from './integrity';

/** Pièces relevées par demande : l'avancement et l'annulation restent servis. */
const LOOKED_AT_ONCE = 200;

export class SharedPieces {
  private silent = false;

  private constructor(
    private readonly folder: string,
    private readonly signal: AbortSignal | undefined,
  ) {}

  /** `null` : le dossier est sur les disques du poste, et se lit directement. */
  static of(folder: string | null, workspaceDir: string, signal?: AbortSignal): SharedPieces | null {
    return folder !== null && isAwayFrom(folder, [workspaceDir]) ? new SharedPieces(folder, signal) : null;
  }

  private async ask<N extends GestureName>(name: N, args: GestureArgs<N>, options: GestureOptions = {}): Promise<GestureResult<N> | null> {
    if (this.silent) return null;
    try {
      return await sharedFolders.ask(locationOf(this.folder), this.folder, name, args, { silenceMs: SHARED_FOLDER_RULES.gestureMs, signal: this.signal, ...options });
    } catch (e) {
      if (wentSilent(e)) this.silent = true;
      return null;
    }
  }

  /** Le dossier répond, et c'en est un. */
  async readable(): Promise<boolean> {
    const root = (await this.ask('lookAtLevels', { root: this.folder, names: [] }, { silenceMs: SHARED_FOLDER_RULES.probeMs }))?.[''];
    return root !== undefined && 'stat' in root && kindOf(root.stat) === 'dir';
  }

  /** État de chaque pièce sans la lire, comme `stateBeforeHash` ; `null` : présente et de la bonne taille. */
  async states(pieces: readonly { path: string; size: number }[], checkAborted?: () => void): Promise<Map<string, SharedDocumentState | null>> {
    const out = new Map<string, SharedDocumentState | null>();
    for (let at = 0; at < pieces.length; at += LOOKED_AT_ONCE) {
      checkAborted?.();
      const some = pieces.slice(at, at + LOOKED_AT_ONCE);
      const found = await this.ask('lookAtLevels', { root: this.folder, names: some.map((p) => nameOf(p.path)) });
      for (const { path, size } of some) {
        const seen = found?.[nameOf(path)];
        if (seen === undefined) out.set(path, 'unverified');
        else if ('code' in seen) out.set(path, ['ENOENT', 'ENOTDIR'].includes(seen.code) ? 'missing' : 'unverified');
        else if (kindOf(seen.stat) !== 'file') out.set(path, 'unverified');
        else out.set(path, Number(seen.stat.size) === size ? null : 'altered');
      }
    }
    return out;
  }

  /** Lit une pièce en entier ; `target` : l'apporte aussi sur le poste. Rend son empreinte et sa taille, ou pourquoi elle n'est pas lue. */
  async read(path: string, target: string | null): Promise<{ sha256: string; size: number } | SharedDocumentState> {
    const from = { root: this.folder, name: nameOf(path) };
    if (this.silent) return 'unverified';
    try {
      const options = { silenceMs: SHARED_FOLDER_RULES.chunkMs, signal: this.signal };
      const place = locationOf(this.folder);
      const read = target === null ? await sharedFolders.ask(place, this.folder, 'content', from, options) : await sharedFolders.ask(place, this.folder, 'bring', { from, target, reread: false }, options);
      return read ?? 'missing';
    } catch (e) {
      if (wentSilent(e)) this.silent = true;
      // Le disque du poste est plein : ce n'est pas la pièce qui est en cause.
      if (target !== null && (e as NodeJS.ErrnoException).code === 'ENOSPC') throw new PosError('VALIDATION', 'Il manque de la place sur ce poste pour lire les documents du dossier partagé. Libérez de la place, puis réessayez.', { code: 'ENOSPC' });
      return 'unverified';
    }
  }
}

const nameOf = (path: string): string => path.slice(DOCUMENTS_FILES_PREFIX.length);

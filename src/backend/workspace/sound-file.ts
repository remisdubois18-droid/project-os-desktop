/** Lire le son d'un enregistrement (D-500) : dans le magasin, ou, d'avant et pas encore rangé, en clair dans `files/recordings/`. */
import { isAbsolute, join, relative } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { Db } from '../db/sqlite';
import { existsSync, realpathSync } from '../util/fs';
import { sha256File } from '../util/hash';
import { keptDocument } from './document-contents';
import { isAltered } from './kept-contents';

/**
 * Chemin à lire par `util/fs.ts` ; `null` : ni dans le magasin, ni à sa place. `path` : sa place d'avant, ou le chemin déjà rendu ici, que le
 * module qui l'envoie contrôle à son tour. Un chemin qui sort du dossier des enregistrements est refusé.
 */
export function soundPath(db: Db, workspaceDir: string, { path, sha256 }: { path: string; sha256: string }): string | null {
  const kept = keptDocument(db, { rel: path, sha256, by: null });
  if (kept !== null) return kept;
  if (!existsSync(path)) return null;
  const real = realpathSync(path);
  const inside = relative(realpathSync(join(workspaceDir, 'files', 'recordings')), real);
  if (!inside || inside.startsWith('..') || isAbsolute(inside)) throw new PosError('VALIDATION', 'Audio hors du dossier des enregistrements de l’Espace de travail : refusé.', { cause: 'fichier audio hors du dossier' });
  return real;
}

/** Vrai si ce fichier porte encore ce son, en entier. */
export async function isSameSound(path: string, sha256: string): Promise<boolean> {
  try {
    return (await sha256File(path)) === sha256;
  } catch (e) {
    if (isAltered(e)) return false;
    throw e;
  }
}

/**
 * Dossiers de projet (D-485), vus des autres parties : comparaison de deux dossiers et refus d'un dossier qui recoupe celui d'un projet.
 * Hors du module `projectfolder` (un module n'en importe pas un autre), comme `station-folder.ts`. Texte et base seulement : aucun
 * dossier n'est touché, il peut être sur un serveur coupé.
 */
import { posix, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { Db } from '../db/sqlite';

/** Relation de deux dossiers sur leur texte (casse ignorée sous Windows et macOS) : rien n'est lu. */
export function relationOf(a: string, b: string, platform: NodeJS.Platform = process.platform): 'same' | 'inside' | 'contains' | 'apart' {
  const p = platform === 'win32' ? win32 : posix;
  const fold = (path: string) => (platform === 'win32' || platform === 'darwin' ? p.resolve(path).normalize('NFC').toLowerCase() : p.resolve(path));
  const within = (dir: string, target: string) => {
    const rel = p.relative(dir, target);
    return rel === '' || (!p.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${p.sep}`));
  };
  const [x, y] = [fold(a), fold(b)];
  if (within(y, x)) return within(x, y) ? 'same' : 'inside';
  return within(x, y) ? 'contains' : 'apart';
}

/** Premier projet dont le dossier recoupe l'un des chemins donnés (texte choisi et chemin réel d'un même dossier) ; `null` sinon. */
export function projectFolderOverlapping(db: Db, paths: readonly string[], exceptProjectId?: string): { projectId: string; name: string } | null {
  const rows = db.all<{ projectId: string; name: string; folder: string; real: string }>(
    'SELECT f.project_id AS projectId, p.name, f.folder, f.real_folder AS real FROM project_folders f JOIN projects p ON p.id = f.project_id',
  );
  const found = rows.find((r) => r.projectId !== exceptProjectId && paths.some((path) => relationOf(path, r.folder) !== 'apart' || relationOf(path, r.real) !== 'apart'));
  return found ? { projectId: found.projectId, name: found.name } : null;
}

/** Refuse un dossier des documents commun (D-33) qui recoupe le dossier d'un projet : les deux y rangeraient leurs fichiers. */
export function refuseProjectFolderOverlap(db: Db, paths: readonly string[]): void {
  const found = projectFolderOverlapping(db, paths);
  if (found) throw new PosError('VALIDATION', `Ce dossier recoupe celui du projet « ${found.name} ». Choisissez un dossier situé ailleurs. Le réglage n’a pas été modifié.`, { overlapsProject: found.projectId });
}

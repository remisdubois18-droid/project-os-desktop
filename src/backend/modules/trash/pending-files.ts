/**
 * Fichiers d'un projet effacé, ou d'éléments supprimés pour de bon (D-841), à retirer du disque (D-379, D-469). La base s'efface en une transaction, les fichiers ensuite : leur liste
 * est notée **dans** la transaction (`trash_pending_files`), et chaque ligne part quand son fichier est parti. Un arrêt entre les deux, ou
 * un fichier retenu par un autre logiciel, est repris à l'ouverture suivante de l'espace.
 *
 * Mêmes garde-fous qu'avant : jamais un lien, jamais hors du dossier `files/` réel de l'espace ; un contenu rangé encore cité reste ; les
 * fichiers d'un projet ou d'un élément revenu entre-temps (fichier de projet repris) ne sont pas touchés. Une ancienne copie mise de côté
 * (`fichiers-mis-de-cote/`) se note comme un fichier : même contrôle, sous son propre dossier.
 */
import { existsSync, lstatSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { removeQuietly } from '../../util/files';
import { SET_ASIDE_DIR } from '../../workspace/orphan-files';
import { keptName, removeUnusedContent } from '../../workspace/kept-contents';
import type { WorkspaceSession } from '../../workspace/session';
import { removeEmptyItemDirs, safeOnDisk } from './disk';

export type Pending = { kind: 'file' | 'dir' | 'content'; path: string };

export function notePendingFiles(s: WorkspaceSession, purgeId: string, erasedId: string, list: readonly Pending[]): void {
  for (const f of list) s.db.run('INSERT OR IGNORE INTO trash_pending_files (purge_id, erased_id, kind, path) VALUES (?, ?, ?, ?)', purgeId, erasedId, f.kind, f.path);
}

/** Retire les fichiers notés (d'un effacement, ou tous) ; rend le nombre retiré et ceux qui restent. Jamais d'exception pour un fichier. */
export function removePendingFiles(s: WorkspaceSession, purgeId?: string): { removed: number; left: string[] } {
  const rows = s.db.all<Pending & { purge_id: string; back: number }>(
    `SELECT f.purge_id, f.kind, f.path, (EXISTS (SELECT 1 FROM projects p WHERE p.id = f.erased_id) OR EXISTS (SELECT 1 FROM items i WHERE i.id = f.erased_id)) AS back FROM trash_pending_files f
     WHERE ? IS NULL OR f.purge_id = ? ORDER BY CASE f.kind WHEN 'file' THEN 0 WHEN 'dir' THEN 1 ELSE 2 END, f.rowid`,
    purgeId ?? null,
    purgeId ?? null,
  );
  let removed = 0;
  const left: string[] = [];
  const done: typeof rows = [];
  for (const r of rows) {
    const state = r.back === 1 ? 'none' : removeOne(s, r);
    if (state === 'removed') removed++;
    if (state === 'left') left.push(r.kind === 'content' ? keptName(r.path) : r.path);
    else done.push(r);
  }
  if (done.length > 0) {
    try {
      s.tx(() => {
        for (const r of done) s.db.run('DELETE FROM trash_pending_files WHERE purge_id = ? AND kind = ? AND path = ?', r.purge_id, r.kind, r.path);
      });
    } catch (e) {
      // Juste après un effacement déjà validé (disque plein, base occupée) : il a réussi, la liste se vide à l'ouverture suivante.
      if (purgeId === undefined) throw e;
    }
  }
  return { removed, left };
}

/** Fichiers effacés encore sur le disque, à retirer à la prochaine ouverture. */
export const countPendingFiles = (s: WorkspaceSession): number => s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM trash_pending_files')!.n;

function removeOne(s: WorkspaceSession, r: Pending): 'removed' | 'left' | 'none' {
  if (r.kind === 'content') return removeUnusedContent(s.db, r.path);
  const parts = r.path.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..') ) return 'none';
  const abs = join(s.info.directory, ...parts);
  if (!safeOnDisk(s.info.directory, parts, parts[0] === SET_ASIDE_DIR ? SET_ASIDE_DIR : 'files')) return unreadable(abs) ? 'left' : 'none';
  if (r.kind === 'file') removeQuietly(abs);
  else {
    try {
      rmSync(abs, { recursive: true, force: true });
    } catch {
      /* fichier retenu par un autre programme : rendu dans `left` */
    }
  }
  if (existsSync(abs)) return 'left';
  if (r.kind === 'file') removeEmptyItemDirs(s.info.directory, parts);
  return 'removed';
}

/** Vrai si le chemin existe peut-être mais ne se lit pas maintenant (droits, disque) : à retenter, jamais à oublier. */
function unreadable(abs: string): boolean {
  try {
    lstatSync(abs);
    return false;
  } catch (e) {
    return !['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '');
  }
}

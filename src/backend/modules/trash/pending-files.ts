/**
 * Fichiers d'un projet effacé, à retirer du disque (D-379, D-469). La base s'efface en une transaction, les fichiers ensuite : leur liste
 * est notée **dans** la transaction (`trash_pending_files`), et chaque ligne part quand son fichier est parti. Un arrêt entre les deux, ou
 * un fichier retenu par un autre logiciel, est repris à l'ouverture suivante de l'espace.
 *
 * Mêmes garde-fous qu'avant : jamais un lien, jamais hors du dossier `files/` réel de l'espace ; un contenu rangé encore cité reste ; les
 * fichiers d'un projet revenu entre-temps (fichier de projet repris) ne sont pas touchés.
 */
import { existsSync, lstatSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { quoteIdent } from '../../db/sqlite';
import { removeQuietly } from '../../util/files';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';
import { safeOnDisk } from './purge';

type Pending = { kind: 'file' | 'dir' | 'content'; path: string };

export function notePendingFiles(s: WorkspaceSession, purgeId: string, projectId: string, list: readonly Pending[]): void {
  for (const f of list) s.db.run('INSERT OR IGNORE INTO trash_pending_files (purge_id, erased_id, kind, path) VALUES (?, ?, ?, ?)', purgeId, projectId, f.kind, f.path);
}

/** Retire les fichiers notés (d'un effacement, ou tous) ; rend le nombre retiré et ceux qui restent. Jamais d'exception pour un fichier. */
export function removePendingFiles(s: WorkspaceSession, purgeId?: string): { removed: number; left: string[] } {
  const rows = s.db.all<Pending & { purge_id: string; back: number }>(
    `SELECT f.purge_id, f.kind, f.path, EXISTS (SELECT 1 FROM projects p WHERE p.id = f.erased_id) AS back FROM trash_pending_files f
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
    if (state === 'left') left.push(r.kind === 'content' ? `files/.contents/${r.path}` : r.path);
    else done.push(r);
  }
  if (done.length > 0) {
    s.tx(() => {
      for (const r of done) s.db.run('DELETE FROM trash_pending_files WHERE purge_id = ? AND kind = ? AND path = ?', r.purge_id, r.kind, r.path);
    });
  }
  return { removed, left };
}

function removeOne(s: WorkspaceSession, r: Pending): 'removed' | 'left' | 'none' {
  if (r.kind === 'content') {
    const abs = join(workspacePaths(s.info.directory).contents, r.path);
    if (!/^[0-9a-f]{64}$/.test(r.path) || stillCited(s, r.path) || !existsSync(abs)) return 'none';
    removeQuietly(abs);
    return existsSync(abs) ? 'left' : 'removed';
  }
  const parts = r.path.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..') ) return 'none';
  const abs = join(s.info.directory, ...parts);
  if (!safeOnDisk(s.info.directory, parts)) return unreadable(abs) ? 'left' : 'none';
  if (r.kind === 'file') removeQuietly(abs);
  else {
    try {
      rmSync(abs, { recursive: true, force: true });
    } catch {
      /* fichier retenu par un autre programme : rendu dans `left` */
    }
  }
  return existsSync(abs) ? 'left' : 'removed';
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

/** Un contenu rangé n'est retiré que si aucune colonne d'empreinte ne le cite plus. */
function stillCited(s: WorkspaceSession, sha256: string): boolean {
  const tables = s.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  for (const t of tables) {
    for (const c of s.db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t.name).filter((x) => /sha256$/i.test(x.name))) {
      if (s.db.get(`SELECT 1 AS x FROM ${quoteIdent(t.name)} WHERE ${quoteIdent(c.name)} = ? LIMIT 1`, sha256)) return true;
    }
  }
  return false;
}

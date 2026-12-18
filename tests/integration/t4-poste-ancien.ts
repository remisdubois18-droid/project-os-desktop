/**
 * Colonne retirée par une version antérieure (T4b, D-87) : depuis « Archiver la colonne », `board.removeColumn` est **toujours
 * refusé**. Capture et rejeu retirés (D-428, lot 3) : il n'existe plus de « poste ancien » dont le rejeu appliquerait encore
 * l'opération. Les essais qui mettaient une colonne hors du tableau posent ici, directement en base, l'état qu'un tel retrait
 * laissait (colonne, limite, archive et accueil retirés ; cartes de la liste placées dans la destination ; placements orphelins
 * retirés) — l'état d'un espace ancien, que l'application doit toujours ouvrir. Les autres méthodes sont appelées normalement.
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ApiMethod, ApiParams, ApiResult } from '../../src/core/contracts/api';

export async function replayAsOldPost<M extends ApiMethod>(app: BackendApp, method: M, params: ApiParams<M>): Promise<ApiResult<M>> {
  if (method !== 'board.removeColumn') return app.call(method, ...([params] as never));
  const p = params as ApiParams<'board.removeColumn'>;
  const db = app.requireSession().db;
  const now = new Date().toISOString();
  const target = p.destinationId && db.get('SELECT 1 AS x FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.destinationId, p.projectId, p.viewKey) ? p.destinationId : null;
  if (target !== null) {
    for (const itemId of new Set(p.cardIds)) {
      if (!db.get('SELECT 1 AS x FROM items WHERE id = ? AND project_id = ?', itemId, p.projectId)) continue;
      db.run(
        `INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (item_id, view_key) DO UPDATE SET project_id = excluded.project_id, column_id = excluded.column_id, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        itemId, p.viewKey, p.projectId, target, now, 'Essai', now, 'Essai',
      );
    }
  }
  db.run('DELETE FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.id, p.projectId, p.viewKey);
  db.run('DELETE FROM board_limits WHERE project_id = ? AND view_key = ? AND column_key = ?', p.projectId, p.viewKey, p.id);
  db.run('DELETE FROM board_archived_columns WHERE project_id = ? AND view_key = ? AND column_id = ?', p.projectId, p.viewKey, p.id);
  db.run('DELETE FROM board_intake WHERE project_id = ? AND view_key = ? AND column_id = ?', p.projectId, p.viewKey, p.id);
  db.run('DELETE FROM board_placements WHERE project_id = ? AND view_key = ? AND column_id NOT IN (SELECT id FROM board_columns WHERE project_id = ? AND view_key = ?)', p.projectId, p.viewKey, p.projectId, p.viewKey);
  return app.call('board.get', { projectId: p.projectId, viewKey: p.viewKey }) as Promise<ApiResult<M>>;
}

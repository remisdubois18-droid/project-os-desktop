/** Place d'une carte dans une colonne libre d'un tableau : écrite ici et nulle part ailleurs (D-1449). */
import type { Db } from '../../db/sqlite';

export function upsertPlacement(db: Db, projectId: string, viewKey: string, itemId: string, columnId: string, now: string, who: string): void {
  db.run(
    `INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (item_id, view_key) DO UPDATE SET project_id = excluded.project_id, column_id = excluded.column_id, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    itemId, viewKey, projectId, columnId, now, who, now, who,
  );
}

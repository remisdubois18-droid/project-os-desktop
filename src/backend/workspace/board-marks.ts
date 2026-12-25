/** Repères du tableau sur les cartes d'un projet (case « Terminé », archive), pour les modules qui disent ce qui reste à faire. Lecture seule. */
import type { Project } from '../../core/contracts/entities';
import type { BoardMarks } from '../../core/domain/work-due';
import type { WorkspaceSession } from './session';

export const isMarkedDone = (s: WorkspaceSession, itemId: string): boolean => s.db.get('SELECT 1 AS x FROM board_done WHERE item_id = ?', itemId) !== undefined;

/** Même règle que `board.getArchive` : archivée une à une, ou rangée dans une colonne archivée d'un tableau qui la porte ; sans tableau, rien n'est masqué. */
export function boardMarks(s: WorkspaceSession, project: Project): BoardMarks {
  const done = new Set(s.db.all<{ item_id: string }>('SELECT item_id FROM board_done WHERE project_id = ?', project.id).map((r) => r.item_id));
  const boards = s.projects.boardMethodOf(project).views.filter((v) => v.kind === 'kanban');
  if (boards.length === 0) return { done, archived: new Set() };
  const archived = new Set(s.db.all<{ item_id: string }>('SELECT item_id FROM board_archived_cards WHERE project_id = ?', project.id).map((r) => r.item_id));
  const holds = new Map(boards.map((v) => [v.key, s.projects.boardHolds(project.id, v)]));
  const shelved = s.db.all<{ item_id: string; view_key: string; type_key: string }>(
    `SELECT p.item_id, p.view_key, i.type_key FROM board_placements p
     JOIN board_archived_columns a ON a.column_id = p.column_id AND a.project_id = p.project_id AND a.view_key = p.view_key
     JOIN board_columns c ON c.id = a.column_id AND c.project_id = a.project_id AND c.view_key = a.view_key
     JOIN items i ON i.id = p.item_id AND i.project_id = p.project_id WHERE p.project_id = ?`,
    project.id,
  );
  for (const r of shelved) if (holds.get(r.view_key)?.({ id: r.item_id, typeKey: r.type_key })) archived.add(r.item_id);
  return { done, archived };
}

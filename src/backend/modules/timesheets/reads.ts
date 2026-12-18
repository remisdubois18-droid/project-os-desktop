/**
 * Lectures du module : ligne d'un élément relue telle quelle (`readRow`, jamais d'exception). Le décideur des lectures
 * (`readDecider`) est retiré (D-428, lot 3).
 */
import type { FieldValues } from '../../../core/contracts/entities';
import type { WorkspaceSession } from '../../workspace/session';

/** Colonnes d'un élément utiles au module. */
export interface ReadRow {
  id: string;
  projectId: string;
  typeKey: string;
  title: string;
  state: string | null;
  fields: FieldValues;
  deleted: boolean;
}

interface ItemColumns {
  id: string;
  project_id: string;
  type_key: string;
  title: string;
  state: string | null;
  fields: string | null;
  deleted_at: string | null;
}

/** Ligne de l'élément relue telle quelle ; `null` : introuvable, ou qui ne se relit plus. */
export function readRow(s: WorkspaceSession, id: string): ReadRow | null {
  try {
    const r = s.db.get<ItemColumns>('SELECT id, project_id, type_key, title, state, fields, deleted_at FROM items WHERE id = ?', id);
    if (!r) return null;
    const fields: unknown = r.fields === null ? {} : JSON.parse(r.fields);
    if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) return null;
    return { id: r.id, projectId: r.project_id, typeKey: r.type_key, title: r.title, state: r.state, fields: fields as FieldValues, deleted: r.deleted_at !== null };
  } catch {
    return null;
  }
}

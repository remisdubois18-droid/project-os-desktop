/**
 * Lectures du module : ligne d'un élément relue telle quelle (`readRow`, jamais d'exception) et décideur des lectures (`readDecider`).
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

export type ReadDecider = ReturnType<typeof readDecider>;

/**
 * Décideur des lectures et droits nommés du module. V1 sans équipe (D-313) : la seule personne du poste lit tout et tient tous les droits
 * nommés ; la décision d'accès qu'il interrogeait (`session.checkServiceWrite`) est retirée (D-428, lot 1). Les branches qui en dépendent
 * dans `service.ts` sont retirées avec lui au lot 3 de D-428.
 */
export function readDecider(_s: WorkspaceSession) {
  return {
    project: (_id: string): boolean => true,
    allItems: (_id: string): boolean => true,
    reads: (_r: Omit<ReadRow, 'deleted'>): boolean => true,
    may: (_method: string, _projectId: string): boolean => true,
  };
}

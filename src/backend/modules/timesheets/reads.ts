/**
 * Lectures du compte de l'appel, décidées « à blanc », sans trace ni écriture (jamais un appel pour voir, qui inscrirait un refus au
 * Journal). La décision est celle de `session.checkServiceWrite` pour une méthode de lecture (`items.get`, `projects.get`). Mode
 * individuel : tout est accordé.
 *
 * Copie réduite de la variante de référence `portfolio/reads.ts` (l'import entre modules est interdit, `lint:boundaries`) — seule
 * différence voulue : la nature d'opération propre au module. Un emplacement commun est déjà demandé à la coordination par ce fichier
 * de référence. Une ligne illisible ou une décision qui échoue valent « non lu », jamais une exception ni un message transmis.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteInput, ServiceWriteTarget } from '../types';

type Kind = ServiceWriteInput['operation']['kind'];

/** Nature d'opération du module (libellé d'un message de refus, jamais rendu ici). */
export const TIMESHEETS_DECISION = 'timesheets' as string as Kind;

/** Colonnes d'un élément utiles à la décision (règles de portée sur le type, le titre, l'état ou les valeurs). */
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

/** Un décideur par appel : il capture le compte de l'appel, n'est jamais gardé d'un appel à l'autre ; ses décisions sont mémorisées le temps de l'appel. */
export function readDecider(s: WorkspaceSession) {
  const actor = s.actor;
  const operation = { kind: TIMESHEETS_DECISION, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  // `action` est sans effet pour une méthode de lecture (décision de lecture d'`authorizeServiceWrite`).
  const ask = (method: string, target: ServiceWriteTarget): boolean => {
    try {
      return s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
    } catch {
      return false;
    }
  };
  const memo = new Map<string, boolean>();
  const once = (key: string, f: () => boolean): boolean => {
    const known = memo.get(key);
    if (known !== undefined) return known;
    const v = f();
    memo.set(key, v);
    return v;
  };
  const d = {
    /** Lit la fiche du projet. */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lit tout élément du projet, sans condition (raccourci : n'accorde que ce que la décision élément par élément accorderait). */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    allOfType: (id: string, typeKey: string) => once(`t|${id}|${typeKey}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey })),
    /** Lit cet élément (même décision qu'un appel direct d'`items.get`). */
    reads: (r: Omit<ReadRow, 'deleted'>): boolean =>
      once(
        `i|${r.id}`,
        () => d.allOfType(r.projectId, r.typeKey) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject: { title: r.title, state: r.state, fields: r.fields } }),
      ),
    /** Écrit dans le projet avec ce droit du catalogue (décision ordinaire d'un appel direct, sans trace). */
    may: (method: string, projectId: string) => once(`m|${method}|${projectId}`, () => ask(method, { projectId })),
  };
  return d;
}

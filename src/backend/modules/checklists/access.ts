/**
 * Cible d'un appel `checklist.*` pour le contrôle d'accès (crochet `resolveAccessTarget`) : une case (`id`) est
 * modifiée par le droit d'écriture de **son action** (projet de la case, objet = l'action) ; pour `renameList`, `removeList`
 * et `moveList` (T7a), `id` désigne une **liste** : elle est cherchée dans `checklist_lists` (carte de la liste). Les appels par `itemId`
 * sont résolus par la règle ordinaire du catalogue. Lecture seule, une requête ; identifiant inconnu → `undefined`
 * (la cible reste l'espace : refus prudent).
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { AccessTarget } from '../types';

const LIST_METHODS = new Set(['checklist.renameList', 'checklist.removeList', 'checklist.moveList']);

export function resolveChecklistAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  if (!call.method.startsWith('checklist.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const id = (call.params as Record<string, unknown>).id;
  if (typeof id !== 'string' || id === '') return undefined;
  const table = LIST_METHODS.has(call.method) ? 'checklist_lists' : 'checklist_items';
  const row = session.db.get<{ project_id: string; item_id: string }>(`SELECT project_id, item_id FROM ${table} WHERE id = ?`, id);
  return row ? { projectId: row.project_id, objectId: row.item_id } : undefined;
}

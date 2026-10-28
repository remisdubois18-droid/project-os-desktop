/**
 * Cible d'un appel `cardfile.*` pour le contrôle d'accès (crochet `resolveAccessTarget`) : une pièce (`id`) est retirée par le
 * droit d'écriture de **sa carte** (projet de la pièce, objet = la carte). Les appels par `itemId` sont résolus par la règle
 * ordinaire du catalogue. Lecture seule, une requête ; identifiant inconnu → `undefined` (refus prudent).
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { AccessTarget } from '../types';

export function resolveCardFileAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  if (!call.method.startsWith('cardfile.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const id = (call.params as Record<string, unknown>).id;
  if (typeof id !== 'string' || id === '') return undefined;
  const row = session.db.get<{ project_id: string; item_id: string }>('SELECT project_id, item_id FROM card_files WHERE id = ?', id);
  return row ? { projectId: row.project_id, objectId: row.item_id } : undefined;
}

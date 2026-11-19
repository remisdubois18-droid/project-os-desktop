/**
 * Cible d'un appel `report.*` pour le contrôle d'accès (crochet `resolveAccessTarget`) : un point (`id`) est lu, modifié ou
 * supprimé sous le droit de **son projet** (projet de la ligne). Les appels par `projectId` sont résolus par la règle ordinaire
 * du catalogue. Lecture seule, une requête ; identifiant inconnu → `undefined` (la cible reste l'espace : refus prudent).
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { AccessTarget } from '../types';

export function resolveReportAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  if (!call.method.startsWith('report.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const id = (call.params as Record<string, unknown>).id;
  if (typeof id !== 'string' || id === '') return undefined;
  const row = session.db.get<{ project_id: string }>('SELECT project_id FROM progress_reports WHERE id = ?', id);
  return row ? { projectId: row.project_id } : undefined;
}

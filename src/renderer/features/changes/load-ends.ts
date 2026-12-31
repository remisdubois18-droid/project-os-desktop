/**
 * Lectures de la section « Dates réelles de fin » (BAO-15, étape 2) : `history.list`, `baselines.list` et
 * `baselines.compare`, méthodes existantes.
 */
import type { ActualEndEvent } from '../../../core/changes/actual-ends';
import type { BaselineComparison, ChangeNotice } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { loadEvents } from '../../api/history-events';

/**
 * Relecture de l'historique seulement sur un passage d'état d'un élément du projet (`item:transitioned`), pas à chaque
 * écriture. Un élément qui devient terminé ou cesse de l'être change aussi la liste lue (clé de la requête).
 */
export const historyRefresh =
  (projectId: string) =>
  (notices: readonly ChangeNotice[]): boolean =>
    notices.some((n) => n.projectId === projectId && n.entityKind === 'item' && n.action === 'transitioned');

/** Événements des éléments donnés, tous (`api/history-events.ts`). */
export const loadItemEvents = (projectId: string, itemIds: readonly string[]): Promise<ActualEndEvent[]> => loadEvents(projectId, 'item', itemIds);

/** Comparaison avec la dernière référence (numéro le plus grand) ; `null` sans référence. */
export async function loadLatestComparison(projectId: string): Promise<BaselineComparison | null> {
  const list = await call('baselines.list', { projectId });
  if (list.length === 0) return null;
  const latest = list.reduce((a, b) => (b.number > a.number ? b : a));
  return call('baselines.compare', { projectId, baselineId: latest.id });
}

/**
 * Lectures de la section « Dates réelles de fin » (BAO-15, étape 2) : `history.list`, `baselines.list` et
 * `baselines.compare`, méthodes existantes.
 */
import type { ActualEndEvent } from '../../../core/changes/actual-ends';
import type { BaselineComparison, ChangeNotice } from '../../../core/contracts/entities';
import { call } from '../../api/client';

/**
 * Relecture de l'historique seulement sur un passage d'état d'un élément du projet (`item:transitioned`), pas à chaque
 * écriture. Un élément qui devient terminé ou cesse de l'être change aussi la liste lue (clé de la requête).
 */
export const historyRefresh =
  (projectId: string) =>
  (notices: readonly ChangeNotice[]): boolean =>
    notices.some((n) => n.projectId === projectId && n.entityKind === 'item' && n.action === 'transitioned');

/** Borne d'une page de l'historique (le contrat accepte au plus 1000). */
export const HISTORY_PAGE = 1000;

/** Éléments demandés en une lecture (borne du contrat). */
const ITEMS_PER_READ = 5000;

/**
 * Événements des éléments donnés, lus **ensemble** (`entityIds`, D-666) et page par page (`beforeSeq`) : la borne par défaut de
 * l'historique (200) ne coupe rien.
 */
export async function loadItemEvents(projectId: string, itemIds: readonly string[]): Promise<ActualEndEvent[]> {
  const out: ActualEndEvent[] = [];
  for (let from = 0; from < itemIds.length; from += ITEMS_PER_READ) {
    const entityIds = itemIds.slice(from, from + ITEMS_PER_READ);
    let beforeSeq: number | undefined;
    for (;;) {
      const page = await call('history.list', { projectId, entityIds, kinds: ['item'], limit: HISTORY_PAGE, ...(beforeSeq !== undefined ? { beforeSeq } : {}) });
      out.push(...page);
      if (page.length < HISTORY_PAGE) break;
      beforeSeq = page.at(-1)!.seq;
    }
  }
  return out;
}

/** Comparaison avec la dernière référence (numéro le plus grand) ; `null` sans référence. */
export async function loadLatestComparison(projectId: string): Promise<BaselineComparison | null> {
  const list = await call('baselines.list', { projectId });
  if (list.length === 0) return null;
  const latest = list.reduce((a, b) => (b.number > a.number ? b : a));
  return call('baselines.compare', { projectId, baselineId: latest.id });
}

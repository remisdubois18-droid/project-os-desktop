/**
 * Lectures de la section « Dates réelles de fin » (BAO-15, étape 2) : `history.list`, `baselines.list` et
 * `baselines.compare`, méthodes existantes, chacune lue avec le droit lu sans trace (aucun refus inscrit au Journal).
 */
import type { ActualEndEvent } from '../../../core/changes/actual-ends';
import type { BaselineComparison, ChangeNotice } from '../../../core/contracts/entities';
import { callFor } from '../../api/client';
import { callIfAllowed, decisionFor } from '../../components/permissions';

/** Historique non lu : `no` sans le droit ; `partial` quand le droit dépend de l'élément (prudence de l'aperçu des droits). */
export type HistoryUnread = 'no' | 'partial';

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

/**
 * Événements des éléments donnés, lus **élément par élément** (`entityId`) et page par page (`beforeSeq`) : la borne
 * par défaut de l'historique (200) ne coupe rien. Lecture par élément plutôt que par projet : en équipe, le résultat est
 * filtré événement par événement après la borne, une page de projet plus courte ne prouverait donc pas la fin de
 * l'historique ; les événements d'un élément que le compte lit ne sont jamais retirés. Sans le droit `history.list` :
 * `no` ; droit « selon l'élément » : `partial` (rien n'est appelé, aucun refus inscrit).
 */
export async function loadItemEvents(projectId: string, itemIds: readonly string[]): Promise<ActualEndEvent[] | HistoryUnread> {
  const decision = await decisionFor('history.list', projectId);
  if (decision.permission !== 'yes') return decision.permission;
  const out: ActualEndEvent[] = [];
  for (const entityId of itemIds) {
    let beforeSeq: number | undefined;
    for (;;) {
      const page = await callFor(decision.account, 'history.list', { projectId, entityId, kinds: ['item'], limit: HISTORY_PAGE, ...(beforeSeq !== undefined ? { beforeSeq } : {}) });
      out.push(...page);
      if (page.length < HISTORY_PAGE) break;
      beforeSeq = Math.min(...page.map((e) => e.seq));
    }
  }
  return out;
}

/** Comparaison avec la dernière référence (numéro le plus grand) ; `null` sans référence ou sans le droit de les lire. */
export async function loadLatestComparison(projectId: string): Promise<BaselineComparison | null> {
  const list = await callIfAllowed('baselines.list', { projectId }, projectId);
  if (!list || list.length === 0) return null;
  const latest = list.reduce((a, b) => (b.number > a.number ? b : a));
  return callIfAllowed('baselines.compare', { projectId, baselineId: latest.id }, projectId);
}

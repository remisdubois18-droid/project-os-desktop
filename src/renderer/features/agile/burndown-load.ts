/**
 * Lecture des données du burndown (BAO-19, étape 3), dépendances injectées pour l'essai. Droit lu SANS TRACE avant tout appel
 * (comme l'historique du projet, `ProjectHistory.tsx`) : burndown seulement si le compte lit tout l'historique et tous les éléments
 * du projet (`history.list` et `items.get` à « yes ») et si le projet n'est pas une copie partielle ; sinon AUCUN appel (aucun
 * refus inscrit au Journal en équipe). Historique lu page par page (`limit` 1000, `beforeSeq`, ordre décroissant de `seq`), genre
 * `item` seulement, jusqu'au premier événement d'un jour antérieur au début du sprint. Jours de l'équipe par `loadTeamCalendar`.
 */
import type { HistoryEvent } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import type { AccountPin } from '../../api/client';
import type { Decision } from '../../components/permissions';

export const BURNDOWN_PAGE = 1000;
/** Garde-fou : au-delà, le burndown est dit « historique trop long » plutôt que de lire sans fin. */
export const BURNDOWN_MAX_PAGES = 50;

export interface BurndownDeps {
  decisionFor(method: string, projectId: string): Promise<Decision>;
  listHistory(account: AccountPin, params: { projectId: string; kinds: ['item']; limit: number; beforeSeq?: number }): Promise<HistoryEvent[]>;
  loadTeamCalendar(projectId: string): Promise<((iso: string) => boolean) | null>;
}

export type BurndownData =
  | { kind: 'denied' }
  | { kind: 'too-long' }
  | { kind: 'ok'; events: HistoryEvent[]; isWorkday: ((iso: string) => boolean) | null };

export async function loadBurndownData(projectId: string, copy: boolean, start: string, deps: BurndownDeps): Promise<BurndownData> {
  if (copy) return { kind: 'denied' };
  const [history, items] = await Promise.all([deps.decisionFor('history.list', projectId), deps.decisionFor('items.get', projectId)]);
  if (history.permission !== 'yes' || items.permission !== 'yes') return { kind: 'denied' };
  const events: HistoryEvent[] = [];
  let beforeSeq: number | undefined;
  for (let page = 0; ; page += 1) {
    if (page >= BURNDOWN_MAX_PAGES) return { kind: 'too-long' };
    const batch = await deps.listHistory(history.account, { projectId, kinds: ['item'], limit: BURNDOWN_PAGE, ...(beforeSeq === undefined ? {} : { beforeSeq }) });
    events.push(...batch);
    const oldest = batch[batch.length - 1];
    if (batch.length < BURNDOWN_PAGE || !oldest || toIsoDate(new Date(oldest.at)) < start) break;
    beforeSeq = oldest.seq;
  }
  return { kind: 'ok', events, isWorkday: await deps.loadTeamCalendar(projectId) };
}

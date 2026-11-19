/**
 * Lecture des données du burndown (BAO-19, étape 3), dépendances injectées pour l'essai. Droit lu SANS TRACE avant tout appel
 * (comme l'historique du projet, `ProjectHistory.tsx`) : burndown seulement si le compte lit tout l'historique et tous les éléments
 * du projet (`history.list` et `items.get` à « yes ») et si le projet n'est pas une copie partielle ; sinon AUCUN appel (aucun
 * refus inscrit au Journal en équipe). Historique lu page par page (`limit` 1000, `beforeSeq`, ordre décroissant de `seq`), genre
 * `item` seulement, jusqu'à une page ENTIÈRE dont tous les événements sont d'un jour antérieur au début du sprint (relance 1) :
 * l'ordre des `seq` n'est pas celui des dates, une opération reçue tard d'un autre poste gardant son heure d'origine sous un seq
 * local plus grand. Limite : un événement du sprint de seq plus petit que toute une page antérieure au sprint (poste resté hors
 * ligne plus de 1000 événements d'éléments) n'est pas relu. Jours de l'équipe par `loadTeamCalendar`.
 */
import type { ChangeNotice, HistoryEvent } from '../../../core/contracts/entities';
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
    if (batch.length < BURNDOWN_PAGE || batch.every((e) => toIsoDate(new Date(e.at)) < start)) break;
    beforeSeq = batch[batch.length - 1]!.seq;
  }
  return { kind: 'ok', events, isWorkday: await deps.loadTeamCalendar(projectId) };
}

/**
 * Relecture du burndown (relance 1) : seulement sur un avis d'élément de CE projet (état, sprint, points, suppression,
 * migration), de droits (`access*`) ou de jours de travail (`workcal.*`) ; jamais à chaque autre écriture du projet.
 */
export const burndownRefresh =
  (projectId: string) =>
  (notices: readonly ChangeNotice[]): boolean =>
    notices.some((n) => (n.entityKind === 'item' && n.projectId === projectId) || n.entityKind.startsWith('access') || n.action.startsWith('workcal.'));

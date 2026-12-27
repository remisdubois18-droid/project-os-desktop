/**
 * Lecture des données du burndown (BAO-19, étape 3), dépendances injectées pour l'essai. Burndown seulement si le projet n'est
 * pas une copie partielle ; sinon AUCUN appel. Historique lu page par page (`limit` 1000, `beforeSeq`, ordre décroissant de `seq`), genre
 * `item` seulement, jusqu'à une page ENTIÈRE dont tous les événements sont d'un jour antérieur au début du sprint (relance 1) :
 * l'ordre des `seq` n'est pas celui des dates, une opération reçue tard d'un autre poste gardant son heure d'origine sous un seq
 * local plus grand. Limite : un événement du sprint de seq plus petit que toute une page antérieure au sprint (poste resté hors
 * ligne plus de 1000 événements d'éléments) n'est pas relu. Jours de l'équipe par `loadTeamCalendar`.
 */
import type { ChangeNotice, HistoryEvent } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';

export const BURNDOWN_PAGE = 1000;
/** Garde-fou : au-delà, le burndown est dit « historique trop long » plutôt que de lire sans fin. */
export const BURNDOWN_MAX_PAGES = 50;

export interface BurndownDeps {
  listHistory(params: { projectId: string; kinds: ['item']; limit: number; beforeSeq?: number }): Promise<HistoryEvent[]>;
  loadTeamCalendar(projectId: string): Promise<((iso: string) => boolean) | null>;
}

export type BurndownData =
  | { kind: 'partial-copy' }
  | { kind: 'too-long' }
  | { kind: 'ok'; events: HistoryEvent[]; isWorkday: ((iso: string) => boolean) | null };

/** Historique des éléments jusqu'au jour `start` compris ; `too-long` : la garde est atteinte, rien n'est rendu. */
export async function loadItemEvents(projectId: string, start: string, listHistory: BurndownDeps['listHistory']): Promise<HistoryEvent[] | 'too-long'> {
  const events: HistoryEvent[] = [];
  let beforeSeq: number | undefined;
  for (let page = 0; ; page += 1) {
    if (page >= BURNDOWN_MAX_PAGES) return 'too-long';
    const batch = await listHistory({ projectId, kinds: ['item'], limit: BURNDOWN_PAGE, ...(beforeSeq === undefined ? {} : { beforeSeq }) });
    events.push(...batch);
    if (batch.length < BURNDOWN_PAGE || batch.every((e) => toIsoDate(new Date(e.at)) < start)) return events;
    beforeSeq = batch[batch.length - 1]!.seq;
  }
}

export async function loadBurndownData(projectId: string, copy: boolean, start: string, deps: BurndownDeps): Promise<BurndownData> {
  if (copy) return { kind: 'partial-copy' };
  const events = await loadItemEvents(projectId, start, deps.listHistory);
  if (events === 'too-long') return { kind: 'too-long' };
  return { kind: 'ok', events, isWorkday: await deps.loadTeamCalendar(projectId) };
}

/**
 * Relecture du burndown (relance 1) : seulement sur un avis d'élément de CE projet (état, sprint, points, suppression,
 * migration) ou de jours de travail (`workcal.*`) ; jamais à chaque autre écriture du projet.
 */
export const burndownRefresh =
  (projectId: string) =>
  (notices: readonly ChangeNotice[]): boolean =>
    notices.some((n) => (n.entityKind === 'item' && n.projectId === projectId) || n.action.startsWith('workcal.'));

/** Textes de « À vérifier » (D-537). */
import type { TeamReviewEntry, TeamReviewValue, TeamReviewView } from '../../../../core/contracts/api/team-review';
import { plural } from '../../../components/text';
import { agoText } from '../team-texts';
import { pushTo } from '../../../../core/domain/grouping';

export const REVIEW_LABEL = 'À vérifier';
/** Repère de la page Équipe : ouvrir cet onglet à l'arrivée. */
export const REVIEW_ANCHOR = 'a-verifier';

/** Ce que la personne peut lire et ranger, ou régler ; le reste attend quelqu'un d'autre. */
const canAct = (e: TeamReviewEntry): boolean => e.actions.length > 0;
/** Le nombre est ce qui reste à faire ici ; ce qui attend une autre personne se montre à part, sans être compté. */
export const reviewTabLabel = (view: TeamReviewView | undefined): string => {
  const count = view ? view.total - view.entries.filter((e) => !canAct(e)).length : 0;
  return count > 0 ? `${REVIEW_LABEL} (${count})` : REVIEW_LABEL;
};

/** Bandeau : seulement ce qui concerne la personne de cet ordinateur. */
export const bannerText = (mine: number): string | null => (mine === 0 ? null : `${plural(mine, 'saisie de l’équipe est à vérifier', 'saisies de l’équipe sont à vérifier')}. `);

export const valueText = (text: string): string => (text === '' ? 'Aucune valeur' : text);
export const saidBy = (v: TeamReviewValue, now?: number): string => `${v.mine ? 'Vous' : (v.memberName ?? 'Une personne de l’équipe')}${v.at === '' ? '' : `, ${agoText(v.at, now)}`}`;

/** Ce qui se range d'un seul clic : des avis à lire, sans choix ni saisie perdue. */
export const onlyToRead = (entries: readonly TeamReviewEntry[]): TeamReviewEntry[] => entries.filter((e) => e.kind !== 'refused' && e.kind !== 'late' && e.actions.length === 1 && e.actions[0] === 'seen');

export interface ReviewGroup {
  key: 'mine' | 'late' | 'others' | 'info' | 'waiting';
  title: string;
  entries: TeamReviewEntry[];
}
/** Vos saisies d'abord, puis ce qui se lit seulement, puis ce qui attend une autre personne. */
export function reviewGroups(entries: readonly TeamReviewEntry[]): ReviewGroup[] {
  const info = new Set(onlyToRead(entries));
  const todo = entries.filter((e) => canAct(e) && !info.has(e));
  const waiting = entries.filter((e) => !canAct(e));
  const groups: ReviewGroup[] = [
    { key: 'mine', title: 'Vos saisies', entries: todo.filter((e) => e.mine) },
    { key: 'late', title: 'Temps à ajouter ou à écarter', entries: todo.filter((e) => e.kind === 'late') },
    { key: 'others', title: 'Entre d’autres personnes', entries: todo.filter((e) => !e.mine && e.kind !== 'late') },
    { key: 'info', title: 'Pour information', entries: [...info] },
    { key: 'waiting', title: `${plural(waiting.length, 'choix attend', 'choix attendent')} une autre personne`, entries: waiting },
  ];
  return groups.filter((g) => g.entries.length > 0);
}

/** Une carte par fiche : les champs en désaccord d'une même fiche se suivent dans la même carte. Le reste garde une carte à soi. */
export function reviewCards(entries: readonly TeamReviewEntry[]): TeamReviewEntry[][] {
  const cards = new Map<string, TeamReviewEntry[]>();
  for (const e of entries) {
    const key = e.kind === 'value' && e.itemId !== null ? `fiche ${e.itemId}` : e.id;
    pushTo(cards, key, e);
  }
  return [...cards.values()];
}

/** Ranger une saisie que l'équipe n'a pas retenue la perd : la question le dit. */
export function dropQuestion(e: TeamReviewEntry): { title: string; message: string } | null {
  if (e.kind === 'late') return { title: 'Écarter ces temps ?', message: 'Ils ne compteront pas dans le projet. Prévenez la personne : elle ne reçoit pas d’avis.' };
  if (e.kind === 'refused') return { title: 'Écarter cette saisie ?', message: 'Elle ne pourra plus être relue ni proposée.' };
  return null;
}

/** Un guillemet ne reste jamais seul au bord d'une ligne. */
export const joined = (text: string): string => text.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»');

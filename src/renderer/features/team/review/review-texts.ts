/** Textes de « À vérifier » (D-537). */
import type { TeamReviewEntry, TeamReviewValue, TeamReviewView } from '../../../../core/contracts/api/team-review';
import { plural } from '../../../components/text';
import { agoText } from '../team-texts';

export const REVIEW_LABEL = 'À vérifier';
/** Repère de la page Équipe : ouvrir cet onglet à l'arrivée. */
export const REVIEW_ANCHOR = 'a-verifier';

/** Le nombre compte tout ce que l'onglet montre. */
export const reviewTabLabel = (view: TeamReviewView | undefined): string => (view && view.total > 0 ? `${REVIEW_LABEL} (${view.total})` : REVIEW_LABEL);

/** Bandeau : seulement ce qui concerne la personne de cet ordinateur. */
export const bannerText = (mine: number): string | null => (mine === 0 ? null : `${plural(mine, 'saisie de l’équipe est à vérifier', 'saisies de l’équipe sont à vérifier')}. `);

export const valueText = (text: string): string => (text === '' ? 'Aucune valeur' : text);
export const saidBy = (v: TeamReviewValue, now?: number): string => `${v.mine ? 'Vous' : (v.memberName ?? 'Une personne de l’équipe')}${v.at === '' ? '' : `, ${agoText(v.at, now)}`}`;

/** Ce qui se range d'un seul clic : des avis à lire, sans choix ni saisie perdue. */
export const onlyToRead = (entries: readonly TeamReviewEntry[]): TeamReviewEntry[] => entries.filter((e) => e.kind !== 'refused' && e.kind !== 'late' && e.actions.length === 1 && e.actions[0] === 'seen');

export interface ReviewGroup {
  title: string;
  entries: TeamReviewEntry[];
}
/** Vos saisies d'abord ; un seul groupe n'a pas besoin de titre. */
export function reviewGroups(entries: readonly TeamReviewEntry[]): ReviewGroup[] {
  const late = entries.filter((e) => e.kind === 'late');
  const [mine, others] = [entries.filter((e) => e.mine), entries.filter((e) => !e.mine && e.kind !== 'late')];
  return [
    { title: 'Vos saisies', entries: mine },
    { title: 'Temps à ajouter ou à écarter', entries: late },
    { title: 'Entre d’autres personnes', entries: others },
  ].filter((g) => g.entries.length > 0);
}

/**
 * Phrases de l'onglet « Lissage » (BAO-26, étape 4). Les règles viennent du noyau (`core/leveling/messages.ts`) ; ici, l'écran seul.
 */
import { formatDateFr } from '../../../core/domain/dates';
import { halvesAfterDates, type DayHalves } from '../../../core/domain/day-halves';
import { plural } from '../../../core/domain/text';

export const TITLE = 'Lisser la charge';
export const INTRO =
  'Le lissage cherche des éléments à repousser quand une période est en surcharge dans la rubrique « Charge ». Le but : que la charge de chaque personne tienne dans sa capacité. Il ne fait que proposer : cochez ce que vous acceptez, puis appliquez en une seule action, qu’un « Annuler » défait.';
export const PROPOSE = 'Proposer un lissage';
export const APPLY = 'Appliquer les propositions cochées';
export const WORKING = 'Enregistrement…';
export const IN_MARGINS_TITLE = 'Dans les marges';
export const END_TITLE = 'Repoussent la fin du projet (décochées : à vous de choisir)';
export const REMAINING_TITLE = 'Surcharges qui restent';
export const COL_APPLY = 'Appliquer';
export const COL_ITEM = 'Élément';
export const COL_BEFORE = 'Avant';
export const COL_AFTER = 'Après';
export const COL_REASON = 'Raison';
export const COL_MARGIN = 'Marge';
export const NONE_FOUND = 'Aucune proposition : aucun élément ne peut être repoussé sans créer une autre surcharge.';
export const LINKS_UNREAD = 'Les dépendances n’ont pas pu être lues : aucun lissage n’est proposé (les tâches qui suivent ne seraient pas vérifiées).';
export const STALE = 'La charge ou les éléments ont changé depuis la proposition : proposez un nouveau lissage.';
export const NOTHING_CHECKED = 'Cochez au moins une proposition.';
export const UNHELD_LEAD = (n: number): string => (n > 1 ? `Avec ces seules cases, ${n} dépendances ne seraient plus tenues :` : 'Avec ces seules cases, une dépendance ne serait plus tenue :');
export const addMissing = (refs: readonly string[]): string => `Cocher aussi ${refs.join(', ')}`;
export const UNHELD_REFUSED = 'Rien n’est écrit : ces cases, seules, ne tiennent plus toutes les dépendances. Lisez le message au-dessus du bouton.';
export const AFTER_APPLY = 'La charge est recalculée dans la rubrique « Charge ».';

type Span = { start: string; end: string; halves?: DayHalves | undefined };
export function span(s: Span): string {
  const [first, last] = halvesAfterDates(s, s.halves);
  return s.start === s.end ? `le ${formatDateFr(s.start)}${first}` : `du ${formatDateFr(s.start)}${first} au ${formatDateFr(s.end)}${last}`;
}
export const workdays = (n: number): string => plural(n, 'jour de travail', 'jours de travail');
export const followersText = (list: readonly { ref: string; after: Span }[]): string =>
  `Repousse aussi : ${list.map((f) => `${f.ref} (${span(f.after)})`).join(', ')}.`;
export const checkLabel = (ref: string): string => `Appliquer la proposition pour ${ref}`;
export const applied = (refs: readonly string[]): string =>
  `${refs.length} ${refs.length > 1 ? 'éléments repoussés' : 'élément repoussé'} : ${refs.join(', ')}. ${AFTER_APPLY}`;
export const changedSince = (ref: string): string => `${ref} a changé depuis la proposition : rien n’est écrit. Proposez un nouveau lissage.`;
/** Pourquoi rien n'est proposé (copie, projet non modifiable) ; `null` : le lissage est offert. */
export const readOnlySentence = (copy: boolean, writable: boolean): string | null =>
  copy ? 'Copie partielle : le lissage ne propose rien.' : writable ? null : 'Ce projet n’est pas modifiable : le lissage ne propose rien.';

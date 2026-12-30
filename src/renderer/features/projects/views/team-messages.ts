/** Textes du plan de l'équipe (D-558). */
import { formatDateFr } from '../../../../core/domain/dates';
import type { NearestPlanned } from '../../../../core/domain/plan-opening';

export const TEAM_REGION = 'Plan de l’équipe';
export const TEAM_HINT = 'Glissez une tâche vers une autre personne ou un autre jour. Au clavier, sur une tâche : Alt + ← / → (un jour), Alt + ↑ / ↓ (une autre personne).';
export const NO_ONE = 'Sans responsable';
export const WEEKS_LABEL = 'Durée affichée';
export const weeksText = (n: number): string => `${n} semaines`;
export const PREVIOUS = 'Semaine précédente';
export const NEXT = 'Semaine suivante';
export const TODAY = 'Aujourd’hui';
export const OTHERS = 'Autres projets';
export const OTHERS_UNREAD = 'Les tâches des autres projets n’ont pas été lues.';
/** Des projets n'ont pas pu être lus : ce qui manque est dit, le reste est montré. */
export const othersUnreadText = (n: number): string => (n === 1 ? '1 autre projet n’a pas été lu : ses tâches manquent ici.' : `${n} autres projets n’ont pas été lus : leurs tâches manquent ici.`);
export const EVERYONE = 'Personnes sans tâche';
export const EMPTY = 'Aucune tâche de ce planning n’a de date.';
/** Période vide alors que le planning a des dates (D-1242). */
export const nothingHereText = (n: NearestPlanned): string => `Rien sur cette période. ${n.side === 'after' ? 'Prochaine' : 'Dernière'} tâche le ${formatDateFr(n.date)}.`;
export const goThereText = (n: NearestPlanned): string => `Aller au ${formatDateFr(n.date)}`;
export const OTHER_FIXED = 'Tâche d’un autre projet : elle se change dans son projet.';
export const busyText = (busy: number, worked: number): string => (worked === 0 ? 'Absence sur toute la période' : busy === 0 ? 'Libre' : `${busy} j pris sur ${worked}`);
export const severalText = (n: number): string => `${n} j à plusieurs tâches`;
export const dayText = (count: number): string => (count === 1 ? '1 tâche' : `${count} tâches`);
export const undatedText = (n: number): string => (n === 1 ? '1 élément sans date non affiché' : `${n} éléments sans date non affichés`);
export const barName = (ref: string, title: string, who: string | null, from: string, to: string, state: string): string => `${ref} ${title}, ${who ?? 'sans responsable'}, du ${from} au ${to}${state ? `, ${state}` : ''}`;
export const blockedText = (n: number): string => (n === 1 ? '1 tâche bloquée' : `${n} tâches bloquées`);
export const lateText = (n: number): string => (n === 1 ? '1 tâche en retard' : `${n} tâches en retard`);

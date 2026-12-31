/** Phrases du glisser d'une date dans le calendrier (BAO-26, étape 3). Les phrases communes au Gantt (annulation, successeurs) viennent de `gantt-messages.ts`. */
import { formatDateFr } from '../../../../core/domain/dates';
import { firstNamed } from '../gantt/gantt-messages';

export const NO_DATE = 'Cet élément n’a pas de date.';
export const NO_PERSON = 'Ce type d’élément n’a pas de responsable.';
export const OUT_OF_RANGE = 'date hors de 2000 à 2999';
export const KEYSHORTCUTS = 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown';
/** Élément dont les bords se tirent (D-1387). */
export const KEYSHORTCUTS_STRETCH = `${KEYSHORTCUTS} Alt+Shift+ArrowLeft Alt+Shift+ArrowRight Alt+Shift+ArrowUp Alt+Shift+ArrowDown`;
export const HINT =
  'Glissez un élément pour le déplacer, tirez un bord pour changer sa durée, glissez sur des jours vides pour en ajouter un. ' +
  'Au clavier, sur une pastille : Alt + ← / → (un jour) et Alt + ↑ / ↓ (une semaine) ; avec Maj en plus, la durée change. ' +
  'Les éléments qui en dépendent ne bougent pas seuls : après le déplacement, un bouton propose de les repousser.';

export const READONLY_COPY = 'Copie partielle : les dates ne se changent pas ici.';
export const READONLY_PROJECT = 'Ce projet n’est pas modifiable : les dates ne se changent pas ici.';
export const readOnlySentence = (copy: boolean): string => (copy ? READONLY_COPY : READONLY_PROJECT);

export const MILESTONE_ONE_DAY = 'Un jalon tient en un jour : il ne s’allonge pas ici.';
export const announceMoved = (ref: string, date: string): string => `${ref} déplacé au ${formatDateFr(date)}.`;
export const startKept = (start: string, origin: string): string => `Début au ${formatDateFr(start)} : durée gardée en jours de travail${origin ? ` (${origin})` : ''}.`;
export const startKeptOff = (start: string): string => `Début au ${formatDateFr(start)} : la période comprend un jour non travaillé, elle garde sa durée en jours du calendrier.`;
export const START_CALENDAR_DAYS = 'Jours de l’équipe non lus : durée gardée en jours du calendrier.';
export const offDay = (date: string, origin: string): string =>
  `Le ${formatDateFr(date)} n’est pas un jour de travail${origin ? ` (${origin})` : ''} : la date est gardée telle quelle.`;
export const OUT_OF_VIEW = 'La nouvelle date est hors de la période affichée.';

export const PUSH = 'Repousser les suivantes';
/** Dite aussi par l'Équipe du Planning (D-558) : elle ne nomme aucune vue. */
export const ONLY_BY_BUTTON = 'Les éléments qui en dépendent ne bougent pas seuls : le bouton les repousse.';
/** « 2 suivantes ne respectent plus leur lien : A-2, A-3. » */
export const successorsLate = (refs: readonly string[]): string =>
  refs.length === 1 ? `1 suivante ne respecte plus son lien : ${refs[0]}.` : `${refs.length} suivantes ne respectent plus leur lien : ${firstNamed(refs)}.`;
export const successorsUnplanned = (why: string): string => `Les suivantes ne sont pas calculées : ${why}`;
/** Liens non lus (pas encore, ou lecture en échec) : rien n'est affirmé sur les suivantes (même idée que `REPORT_DEPS_UNREAD` de BAO-15, non intégré). */
export const DEPS_UNREAD = 'Dépendances non lues : suivantes non vérifiées.';
export const pushedNone = 'Aucune suivante à repousser : leurs liens sont respectés.';

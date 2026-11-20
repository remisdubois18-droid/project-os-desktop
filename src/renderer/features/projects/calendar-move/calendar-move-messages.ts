/** Phrases du glisser d'une date dans le calendrier (BAO-26, étape 3). Les phrases communes au Gantt (annulation, successeurs) viennent de `gantt-messages.ts`. */
import { formatDateFr } from '../../../../core/domain/dates';

export const NO_DATE = 'Cet élément n’a pas de date montrée par le calendrier.';
export const OUT_OF_RANGE = 'date hors de 2000 à 2999';
export const KEYSHORTCUTS = 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown';
export const HINT =
  'Pour changer une date : glissez une pastille sur un autre jour, ou, sur une pastille, Alt + ← / → (un jour) et Alt + ↑ / ↓ (une semaine). ' +
  'Dans le calendrier, les suivantes ne bougent que par le bouton.';

export const READONLY_COPY = 'Copie partielle : les dates ne se changent pas dans le calendrier.';
export const READONLY_PROJECT = 'Ce projet n’est pas modifiable : les dates ne se changent pas dans le calendrier.';
export const READONLY_RIGHTS = 'Votre compte ne peut pas modifier les éléments de ce projet : les dates ne se changent pas dans le calendrier.';
export const readOnlySentence = (copy: boolean, writable: boolean): string => (copy ? READONLY_COPY : !writable ? READONLY_PROJECT : READONLY_RIGHTS);

export const announceMoved = (ref: string, date: string): string => `${ref} déplacé au ${formatDateFr(date)}.`;
export const startKept = (start: string, origin: string): string => `Début au ${formatDateFr(start)} : durée gardée en jours de travail${origin ? ` (${origin})` : ''}.`;
export const START_CALENDAR_DAYS = 'Jours de l’équipe non lus : durée gardée en jours du calendrier.';
export const offDay = (date: string, origin: string): string =>
  `Le ${formatDateFr(date)} n’est pas un jour de travail${origin ? ` (${origin})` : ''} : la date est gardée telle quelle.`;
export const OUT_OF_VIEW = 'La nouvelle date est hors de la période affichée.';

export const PUSH = 'Repousser les suivantes';
export const ONLY_BY_BUTTON = 'Dans le calendrier, les suivantes ne bougent que par le bouton.';
/** « 2 suivantes ne respectent plus leur lien : A-2, A-3. » */
export const successorsLate = (refs: readonly string[]): string =>
  refs.length === 1 ? `1 suivante ne respecte plus son lien : ${refs[0]}.` : `${refs.length} suivantes ne respectent plus leur lien : ${refs.join(', ')}.`;
export const successorsUnplanned = (why: string): string => `Les suivantes ne sont pas calculées : ${why}`;
/** Liens non lus (droit `links.list` absent, ou pas encore lus) : rien n'est affirmé sur les suivantes (même idée que `REPORT_DEPS_UNREAD` de BAO-15, non intégré). */
export const DEPS_UNREAD = 'Dépendances non lues : suivantes non vérifiées.';
export const pushedNone = 'Aucune suivante à repousser : leurs liens sont respectés.';

/** Mots et règles d'affichage des rappels posés par la personne (D-602). */
import type { PersonalReminder } from '../../../core/contracts/api/reminders';
import { remindersNow } from '../../../core/reminders/personal';
import { formatDateTime } from '../../components/dates';

export const REMIND_ME = 'Me le rappeler';
export const LATER = 'Plus tard';
export const DONE = 'Fait';
export const CHOOSE_WHEN = 'Choisir la date et l’heure…';
export const PERSONAL_TITLE = 'Vos rappels';
export const NEW_REMINDER = 'Nouveau rappel';
const WAITING: Record<NonNullable<PersonalReminder['waiting']>, string> = {
  'no-due': 'En attente : l’élément n’a plus d’échéance',
  done: 'En attente : l’élément est terminé',
  cancelled: 'En attente : l’élément est annulé',
  archived: 'En attente : la carte est archivée',
  project: 'En attente : le projet n’est plus en cours',
};

export const isDue = (r: PersonalReminder, now: string): boolean => r.at !== null && r.at <= now;

/** Ce qu'il faut se rappeler : la note, sinon le titre de l'élément. */
export const reminderText = (r: PersonalReminder): string => r.note || r.title || '';

/** Moment du rappel, et ce qui le fixe s'il suit l'échéance. */
export function momentOf(r: PersonalReminder): string {
  if (r.at === null) return WAITING[r.waiting ?? 'no-due'];
  const at = formatDateTime(r.at);
  if (r.when.kind === 'at') return at;
  const { daysBefore } = r.when;
  return `${at} (${daysBefore === 0 ? 'jour de l’échéance' : daysBefore === 1 ? 'veille de l’échéance' : `${daysBefore} jours avant l’échéance`})`;
}

/** Titre du message à l'écran quand des rappels arrivent à l'heure. */
export const arrivedText = (due: readonly PersonalReminder[]): string => (due.length === 1 ? `Rappel : ${reminderText(due[0]!)}` : remindersNow(due.length));

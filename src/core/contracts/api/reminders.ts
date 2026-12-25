/**
 * CONTRAT DE MODULE « reminders » (D-602, UC-15) : rappels posés par la personne, à une date et une heure ou avant une échéance.
 * Personnels : ni dans le Journal, ni dans le fichier d'un projet. Un rappel fait est retiré ; « Annuler » le repose.
 */
import { z } from 'zod';
import { REMINDER_DAYS_BEFORE_MAX, REMINDER_NOTE_MAX, type ReminderWhen } from '../../reminders/personal';
import { idSchema as id, revSchema, type ModuleApi } from './common';

const when = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('at'), at: z.iso.datetime() }),
  z.strictObject({ kind: z.literal('due'), daysBefore: z.number().int().min(0).max(REMINDER_DAYS_BEFORE_MAX), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
]);
const note = z.string().trim().max(REMINDER_NOTE_MAX);

export interface PersonalReminder {
  id: string;
  /** `null` : rappel libre, sans élément. */
  itemId: string | null;
  projectId: string | null;
  projectName: string | null;
  projectCode?: string;
  title: string | null;
  ref: string | null;
  note: string;
  when: ReminderWhen;
  /** Instant du rappel ; `null` : il attend, et `waiting` dit pourquoi. */
  at: string | null;
  /** Rappel lié à l'échéance qui ne sonnera pas : échéance retirée, élément terminé ou annulé, carte archivée, projet clôturé ou archivé. */
  waiting?: 'no-due' | 'done' | 'cancelled' | 'archived' | 'project';
  /** Vrai une fois signalé pour cet instant : il reste dans la liste jusqu'à « Fait ». */
  notified: boolean;
  rev: number;
}

export const remindersParams = {
  /** Rappels en attente, du plus proche au plus lointain ; ceux d'un élément en corbeille n'y sont pas. */
  'reminder.list': z.strictObject({ itemId: id.optional() }).default({}),
  /** Un rappel libre a une note ; un rappel lié à une échéance a un élément. */
  'reminder.create': z.strictObject({ itemId: id.nullable(), note: note.default(''), when }),
  /** Remet un rappel retiré (« Annuler ») tel qu'il était : même en attente, et sans nouveau signal s'il avait déjà été signalé. */
  'reminder.restore': z.strictObject({ itemId: id.nullable(), note, when, notified: z.boolean() }),
  /** Change le moment (« Plus tard ») ou la note ; un nouveau moment sera signalé de nouveau. */
  'reminder.update': z.strictObject({ id, rev: revSchema, note: note.optional(), when: when.optional() }),
  'reminder.remove': z.strictObject({ id, rev: revSchema }),
  /** Rappels que l'écran vient de signaler. */
  'reminder.markNotified': z.strictObject({ ids: z.array(id).min(1).max(100) }),
};

export interface RemindersResults {
  'reminder.list': PersonalReminder[];
  'reminder.create': PersonalReminder;
  'reminder.restore': PersonalReminder;
  'reminder.update': PersonalReminder;
  'reminder.remove': { id: string };
  'reminder.markNotified': { marked: number };
}

export type RemindersApi = ModuleApi<typeof remindersParams, RemindersResults>;

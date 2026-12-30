/**
 * Ce qu'une personne a posé pour elle-même sur un élément (D-1230 ; UC-16) : « Suivre », sa place dans le plan du jour et ses rappels. Un élément
 * déplacé ou fusionné change d'identité : ces repères passent alors à celui qui reste. Propres à l'ordinateur ; ceux d'un collègue n'y sont pas.
 */
import type { MyDay } from '../contracts/api/myday';
import type { PersonalReminder } from '../contracts/api/reminders';
import type { ReminderWhen } from '../reminders/personal';

export interface PersonalMarks {
  followed: boolean;
  /** Jour où il est prévu, heure choisie, durée prévue, et les lignes de ce jour, dans l'ordre. */
  planned: { day: string; start: string | null; minutes: number | null; line: { kind: 'item' | 'own'; id: string }[] } | null;
  reminders: { note: string; when: ReminderWhen; notified: boolean }[];
}
export const NO_MARKS: PersonalMarks = { followed: false, planned: null, reminders: [] };

export function marksOf(day: MyDay, reminders: readonly PersonalReminder[], itemId: string): PersonalMarks {
  const entry = day.entries.find((e) => e.kind === 'item' && e.id === itemId);
  return {
    followed: day.follows.some((f) => f.id === itemId),
    planned: entry ? { day: entry.day, start: entry.start, minutes: entry.minutes, line: day.entries.filter((e) => e.day === entry.day).map(({ kind, id }) => ({ kind, id })) } : null,
    reminders: reminders.filter((r) => r.itemId === itemId).map(({ note, when, notified }) => ({ note, when, notified })),
  };
}

/** Ce que l'élément gardé (`keep`) reçoit de l'autre : il ne perd rien, et rien ne s'y pose deux fois. */
export function marksToGive(keep: PersonalMarks, drop: PersonalMarks): PersonalMarks {
  const known = new Set(keep.reminders.map((r) => JSON.stringify([r.note, r.when])));
  return {
    followed: drop.followed && !keep.followed,
    planned: keep.planned ? null : drop.planned,
    reminders: drop.reminders.filter((r) => !known.has(JSON.stringify([r.note, r.when]))),
  };
}

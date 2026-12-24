/** Rappels posés par la personne (D-602) : lecture et gestes de l'écran. Un rappel n'écrit rien au Journal : les écrans ouverts se préviennent ici. */
import { useEffect } from 'react';
import type { PersonalReminder } from '../../../core/contracts/api/reminders';
import type { ReminderWhen } from '../../../core/reminders/personal';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Rappels en attente, d'un élément ou tous ; relus après un geste sur un rappel et après toute écriture (une échéance a pu changer). */
export function usePersonalReminders(itemId?: string): QueryState<PersonalReminder[]> {
  const q = useQuery(() => call('reminder.list', itemId ? { itemId } : {}), [itemId]);
  const { reload } = q;
  useEffect(() => {
    listeners.add(reload);
    return () => void listeners.delete(reload);
  }, [reload]);
  return q;
}

const done = <T,>(r: T): T => {
  changed();
  return r;
};

export const createReminder = (p: { itemId: string | null; note?: string; when: ReminderWhen }): Promise<PersonalReminder> => call('reminder.create', p).then(done);
export const moveReminder = (r: PersonalReminder, when: ReminderWhen, note?: string): Promise<PersonalReminder> =>
  call('reminder.update', { id: r.id, rev: r.rev, when, ...(note === undefined ? {} : { note }) }).then(done);
export const removeReminder = (r: PersonalReminder): Promise<unknown> => call('reminder.remove', { id: r.id, rev: r.rev }).then(done);
export const restoreReminder = (r: PersonalReminder): Promise<PersonalReminder> => call('reminder.restore', { itemId: r.itemId, note: r.note, when: r.when, notified: r.notified }).then(done);
export const markNotified = (ids: string[]): Promise<unknown> => call('reminder.markNotified', { ids }).then(done);

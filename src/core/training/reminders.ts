/** Présences à noter et formations à refaire dans le centre « Rappels » (D-802) : aide inscrite dans `MODULE_DEADLINES`. */
import type { ModuleDeadlineHelper } from '../reminders/module-deadlines';
import { sessionsToClose, trainingOverview } from './compute';
import { resolveTrainingConfig } from './config';

export const attendanceReminderTitle = (title: string): string => `Présences à noter : ${title}`;
/** Le nom de la personne n'y est pas : il se lit dans la fiche. */
export const redoReminderTitle = (course: string, people: number): string => `Formation à refaire pour ${people} ${people > 1 ? 'personnes' : 'personne'} : ${course}`;

export const trainingDeadlines: ModuleDeadlineHelper = (def, items, today) => {
  const { config } = resolveTrainingConfig(def);
  if (!config) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const o = trainingOverview(def, config, items, today);
  const sessions = sessionsToClose(o).flatMap((s) => {
    const item = byId.get(s.id);
    return item ? [{ item, date: s.end ?? s.date, title: attendanceReminderTitle(s.title) }] : [];
  });
  // Une ligne par formation, à la date la plus proche : vingt personnes ne font pas vingt lignes.
  const redo = o.courses.flatMap((c) => {
    const item = byId.get(c.id);
    const due = c.people.filter((p) => p.cell.status === 'redo' || p.cell.soon).map((p) => p.cell.validUntil!);
    return item && !c.cancelled && due.length > 0 ? [{ item, date: due.sort()[0]!, title: redoReminderTitle(c.title, due.length) }] : [];
  });
  return [...sessions, ...redo];
};

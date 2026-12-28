/** Suites à venir dans le centre « Rappels » (D-794) : aide inscrite dans `MODULE_DEADLINES`. En retard ou à trois jours, le calcul commun les a déjà prises. */
import type { ModuleDeadlineHelper } from '../reminders/module-deadlines';
import { followupsOverview } from './compute';
import { resolveFollowupsConfig } from './config';

export const followupReminderTitle = (title: string): string => `Suite du projet : ${title}`;

export const followupDeadlines: ModuleDeadlineHelper = (def, items, today) => {
  const { config } = resolveFollowupsConfig(def);
  if (!config) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  return followupsOverview(def, config, items, today).open.flatMap((l) => {
    const item = byId.get(l.id);
    return item && l.status === 'soon' ? [{ item, date: l.due, title: followupReminderTitle(item.title) }] : [];
  });
};

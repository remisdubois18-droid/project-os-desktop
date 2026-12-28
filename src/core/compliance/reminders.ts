/** Preuves à renouveler et contrôles à faire dans le centre « Rappels » (D-800) : aide inscrite dans `MODULE_DEADLINES`. */
import type { ModuleDeadline, ModuleDeadlineHelper } from '../reminders/module-deadlines';
import { complianceOverview } from './compute';
import { resolveComplianceConfig } from './config';

export const proofReminderTitle = (title: string): string => `Preuve à renouveler : ${title}`;
export const checkReminderTitle = (title: string): string => `Contrôle à faire : ${title}`;

export const complianceDeadlines: ModuleDeadlineHelper = (def, items, today) => {
  const { config } = resolveComplianceConfig(def);
  if (!config) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const o = complianceOverview(def, config, items, today);
  const line = (id: string, date: string | null, title: (t: string) => string): ModuleDeadline[] => {
    const item = byId.get(id);
    return item ? [{ item, date, title: title(item.title) }] : [];
  };
  return [
    ...o.proofs.filter((p) => p.status === 'soon' || p.status === 'expired').flatMap((p) => line(p.id, p.end, proofReminderTitle)),
    ...o.requirements.filter((r) => r.check === 'soon' || r.check === 'late').flatMap((r) => line(r.id, r.nextCheck, checkReminderTitle)),
  ];
};

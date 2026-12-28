/** Sommes en retard et justificatifs à remettre dans le centre « Rappels » (D-796) : aide inscrite dans `MODULE_DEADLINES`. */
import type { ModuleDeadlineHelper } from '../reminders/module-deadlines';
import { incomeOverview } from './compute';
import { resolveIncomeConfig } from './config';

export const lateMoneyReminderTitle = (title: string): string => `Somme attendue, pas encore reçue : ${title}`;
export const proofDueReminderTitle = (title: string): string => `Justificatif à remettre : ${title}`;

export const incomeDeadlines: ModuleDeadlineHelper = (def, items, today) => {
  const { config } = resolveIncomeConfig(def);
  if (!config) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  return incomeOverview(def, config, items, today).payments.flatMap((p) => {
    const item = byId.get(p.id);
    if (!item) return [];
    // Une ligne par somme : le justificatif d'abord, il dépend du projet et le versement en dépend.
    if (p.proof === 'soon' || p.proof === 'late') return [{ item, date: p.proofDue, title: proofDueReminderTitle(p.title) }];
    return p.late ? [{ item, date: p.expected, title: lateMoneyReminderTitle(p.title) }] : [];
  });
};

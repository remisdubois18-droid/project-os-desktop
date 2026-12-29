/** Invitations à envoyer et réponses attendues dans le centre « Rappels » (D-1112) : une seule ligne chacune, sans aucun nom. */
import { dayNumber } from '../domain/dates';
import type { ModuleDeadlineHelper } from '../reminders/module-deadlines';
import { resolveGuestsConfig } from './config';
import { guestsOverview } from './guests';
import { inOrder, programmeOverview } from './programme';

/** Jours avant le premier temps du programme où les invitations manquantes, puis les réponses, sont rappelées. */
const INVITE_BEFORE = 30;
const ANSWER_BEFORE = 10;

export const inviteReminderTitle = (n: number): string => `Invitations à envoyer : ${n}`;
export const answerReminderTitle = (n: number): string => `Réponses d’invités attendues : ${n}`;

export const guestsDeadlines: ModuleDeadlineHelper = (def, items, today) => {
  const { config } = resolveGuestsConfig(def);
  if (!config?.programme || !config.guests) return [];
  const first = inOrder(programmeOverview(def, config.programme, items)).find((m) => m.date !== null && m.date >= today);
  const item = first && items.find((i) => i.id === first.id);
  if (!item) return [];
  const left = dayNumber(first.date!) - dayNumber(today);
  const { counts } = guestsOverview(def, config.guests, items);
  return [
    ...(counts.toInvite > 0 && left <= INVITE_BEFORE ? [{ item, date: first.date, title: inviteReminderTitle(counts.toInvite) }] : []),
    ...(counts.waiting > 0 && left <= ANSWER_BEFORE ? [{ item, date: first.date, title: answerReminderTitle(counts.waiting) }] : []),
  ];
};

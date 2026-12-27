/**
 * « Rappels » compte ce qui concerne la personne (audit du 27/12/2026, UX-04, D-643), avec la règle de « Mon travail » : ce qui est à son
 * nom, la fin d'étape qu'elle décide, le livrable qu'elle valide, la réunion où elle est attendue. Le reste de ses projets se lit à
 * part. Rien ne porte son nom dans aucun projet : tout compte, comme « Mon travail » s'ouvre alors sur tous les projets.
 */
import type { MethodDefinition } from '../contracts/method';
import type { PhaseOverview } from '../contracts/entities';
import { REMINDER_GROUP_ORDER, type ReminderGroupKey, type ReminderLine, type Reminders } from './compute';

/** Personne attendue pour décider la fin de l'étape courante, avec son rôle ; `undefined` : la méthode n'en désigne pas. */
export function stageDecider(def: MethodDefinition, o: Pick<PhaseOverview, 'current' | 'roles'>): NonNullable<PhaseOverview['roles']>[number] | undefined {
  const roleKey = def.phases.find((ph) => ph.key === o.current)?.exit?.deciderRole;
  return roleKey ? o.roles?.find((r) => r.key === roleKey) : undefined;
}

function remindersOf(lines: Record<ReminderGroupKey, ReminderLine[]>): Reminders {
  const counts = Object.fromEntries(REMINDER_GROUP_ORDER.map((k) => [k, lines[k].length])) as Record<ReminderGroupKey, number>;
  return { groups: REMINDER_GROUP_ORDER.map((key) => ({ key, lines: lines[key] })), counts, total: REMINDER_GROUP_ORDER.reduce((n, k) => n + counts[k], 0) };
}

/** Sépare les lignes sans en perdre ni en changer l'ordre. */
export function splitReminders(all: Reminders, isMine: (line: ReminderLine) => boolean): { mine: Reminders; others: Reminders } {
  const empty = () => Object.fromEntries(REMINDER_GROUP_ORDER.map((k) => [k, [] as ReminderLine[]])) as Record<ReminderGroupKey, ReminderLine[]>;
  const [mine, others] = [empty(), empty()];
  for (const g of all.groups) for (const l of g.lines) (isMine(l) ? mine : others)[g.key].push(l);
  return { mine: remindersOf(mine), others: remindersOf(others) };
}

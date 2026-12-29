/**
 * Échéance en toutes lettres (A4, UC-15 ; CAL-e, D-132 (1), Q4 (a)) : **une seule écriture**, lue par le centre de rappels
 * (`src/renderer/features/reminders/reminders-model.ts`, qui la réexporte) et par l'encart « Jalons à surveiller » de « Mon travail »
 * (mandat D-288, tranche suites-v2, EXT-F-3). Déplacée à l'identique depuis le centre de rappels : aucun mot ni aucune règle changés.
 * Pure : aucun calendrier lu ici ; le compte en jours de travail (`ReminderWork`) est fait par `computeReminders` / `computeMilestoneWatch`.
 */
import { DEFAULT_LATE_UNIT, type LateUnit } from '../domain/late-days';
import { plural } from '../domain/text';
import type { ReminderLine } from './compute';

/** Échéance en toutes lettres, en jours du calendrier : « en retard de 3 jours », « aujourd’hui », « demain », « dans 2 jours ». */
export function dueLabel(days: number | null): string {
  if (days === null) return 'sans date';
  if (days < 0) return `en retard de ${plural(-days, 'jour', 'jours')}`;
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  return `dans ${days} jours`;
}

/**
 * Échéance en toutes lettres **en jours de travail** (CAL-e, D-132 (1), Q4 (a)) : « en retard » (aucun jour travaillé depuis l'échéance : aucun
 * nombre), « en retard de 3 jours de travail », « aujourd’hui », « demain » (le lendemain civil, s'il est travaillé), « au prochain jour de travail »,
 * « tombe un jour non travaillé », « dans 3 jours de travail » (jours de travail après aujourd'hui, jusqu'à l'échéance comprise : D-863, comme un retard, qui ne compte pas son premier jour). Une ligne sans compte
 * (jours de travail non lus) garde les jours du calendrier. La date n'est jamais déplacée : elle est dite à côté. `late` : comment la personne
 * compte un retard (D-620) ; les jours qui restent se comptent toujours en jours de travail.
 */
export function lineDueLabel(line: Pick<ReminderLine, 'days' | 'work'>, late: LateUnit = DEFAULT_LATE_UNIT): string {
  const w = line.work;
  if (!w || line.days === null || (w.late && late === 'calendar')) return dueLabel(line.days);
  if (w.late) return w.count > 0 ? `en retard de ${plural(w.count, 'jour de travail', 'jours de travail')}` : 'en retard';
  if (line.days === 0) return 'aujourd’hui';
  if (w.off) return 'tombe un jour non travaillé';
  if (w.next) return w.tomorrow ? 'demain' : 'au prochain jour de travail';
  return `dans ${plural(w.after, 'jour de travail', 'jours de travail')}`;
}

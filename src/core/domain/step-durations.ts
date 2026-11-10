/**
 * SM-33 (D-132 (2), D-136, D-145) — la durée indicative d'une étape devient une date proposée, en jours du calendrier ou en jours de travail.
 * Calcul pur : aucune base, aucune horloge. La date est **proposée** : ce module ne déplace ni ne recalcule aucune date enregistrée.
 * Sans réglage, jours du calendrier (D-136 (3) : une version publiée ne change pas).
 */
import { addDays } from './dates';
import { addWorkdays, type WorkCalendar } from './workdays';

/** Unité des durées d'une méthode (`durationUnit` du contrat v2) : absente = jours du calendrier. */
export type StepDurationUnit = 'calendar' | 'work';

/** Comment compter la durée d'une étape : l'unité et, pour les jours de travail, le calendrier de la personne nommée ou de l'équipe. */
export interface StepCounting {
  readonly unit: StepDurationUnit;
  readonly calendar: WorkCalendar | null;
}

const WORDS = { calendar: 'jour', work: 'jour de travail' } as const;

/** « 20 jours », « 1 jour de travail », « 20 jours de travail » : le mot de la durée, dans l'unité comptée. */
export function stepDurationWords(n: number, unit: StepDurationUnit): string {
  const word = WORDS[unit];
  if (n <= 1) return `${n} ${word}`;
  return unit === 'work' ? `${n} jours de travail` : `${n} jours`;
}

/**
 * La date proposée `n` jours après `from` (`from` exclu), ou `null` quand le calendrier ne compte pas jusqu'au bout (au-delà de 2999-12-31) ou
 * qu'un calendrier manque pour des jours de travail : jamais d'exception, jamais un repli sur les jours du calendrier.
 */
export function stepEnd(from: string, n: number, counting?: StepCounting | null): string | null {
  if (!counting || counting.unit === 'calendar') return addDays(from, n);
  if (!counting.calendar) return null;
  try {
    return addWorkdays(counting.calendar, from, n);
  } catch {
    return null;
  }
}

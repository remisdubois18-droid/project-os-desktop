/**
 * Compte d'une échéance en jours de travail, pour les rappels et pour les aides « échéances des modules » (BAO-11, relance 1
 * de l'étape 4). Sorti de `compute.ts` sans changement de corps, pour rompre le cycle d'import `compute.ts` ↔
 * `src/core/raid/review.ts` : ce fichier ne dépend ni du calcul des rappels ni d'un module. `compute.ts` rend ces mêmes
 * noms (une seule règle, un seul point d'import pour les appelants existants).
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, fromDayNumber, isIsoDate } from '../domain/dates';
import { findType } from '../domain/method-model';
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, workdaysLeft, type WorkCalendar } from '../domain/workdays';

/** Horizon d'une échéance proche ou d'un jalon : aujourd'hui et les `SOON_DAYS` jours de travail suivants (CAL-e, D-162 ; à ratifier). */
export const SOON_DAYS = 3;

/**
 * Calendrier de travail de la personne nommée responsable (`null` : l'équipe), tel que l'écran l'a lu (D-136 Q1). Fabrique : `calendarOfDay`
 * (CAL-d) ou `calendarsFor` ci-dessous. Le compte est celui des règles d'échéance (`workdaysLeft`, D-132 (1)) : un seul compte, réutilisé.
 */
export type CalendarOfPerson = (assignee: string | null) => WorkCalendar;

/** Compte d'une ligne en jours de travail ; absent (`null` donné à l'appelant) : l'écart reste en jours du calendrier. */
export interface ReminderWork {
  /** `true` : l'échéance est passée (comparaison de dates, inchangée). */
  late: boolean;
  /**
   * En retard : jours de travail après l'échéance jusqu'à aujourd'hui compris (0 : aucun jour travaillé depuis, donc aucun nombre à dire).
   * Sinon : jours de travail d'aujourd'hui à l'échéance, les deux compris (D-132 (1) ; 0 si les deux sont non travaillés).
   */
  count: number;
  /** Jours de travail strictement après aujourd'hui jusqu'à l'échéance comprise : sert aux horizons (« proche », « Me prévenir »). */
  after: number;
  /** L'échéance tombe un jour non travaillé (la date n'est jamais déplacée). */
  off: boolean;
  /** L'échéance est le prochain jour de travail après aujourd'hui. */
  next: boolean;
  /** L'échéance est le lendemain civil d'aujourd'hui. */
  tomorrow: boolean;
}

/**
 * Compte de `date` vu d'aujourd'hui par `cal`. `undefined` si une des dates est hors de la plage du calendrier (2000 à 2999) : l'appelant garde
 * alors le compte en jours du calendrier plutôt que de s'arrêter.
 */
export function reminderWork(cal: WorkCalendar, today: string, date: string): ReminderWork | undefined {
  if (!isIsoDate(today) || !isIsoDate(date) || today < MIN_DATE || today > MAX_DATE || date < MIN_DATE || date > MAX_DATE) return undefined;
  try {
    const gap = dayNumber(date) - dayNumber(today);
    if (gap < 0) {
      return { late: true, count: countWorkdays(cal, fromDayNumber(dayNumber(date) + 1), today), after: 0, off: !isWorkday(cal, date), next: false, tomorrow: false };
    }
    const count = workdaysLeft(cal, today, date);
    const after = count - (isWorkday(cal, today) ? 1 : 0);
    return { late: false, count, after, off: !isWorkday(cal, date), next: gap > 0 && isWorkday(cal, date) && after === 1, tomorrow: gap === 1 };
  } catch {
    return undefined;
  }
}

/** La personne nommée responsable de l'élément (champ du rôle « responsable »), sinon `null` : l'équipe. */
export function assigneeOf(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>): string | null {
  const key = findType(def, item.typeKey)?.roles?.assignee;
  const value = key ? item.fields[key] : null;
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

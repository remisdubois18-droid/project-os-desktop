/**
 * Adaptateur des dates entre le produit et SVAR (BAO-3). Le produit écrit des jours civils `AAAA-MM-JJ` et compte la fin **comprise** (comme la frise) ;
 * SVAR travaille avec des objets `Date` locaux et une fin **exclusive** (minuit du lendemain : `inclusiveEnd` ne change que l'affichage de sa grille,
 * vérifié dans `@svar-ui/gantt-store` 2.8.3). Conversion par les champs locaux de la date et par `dayNumber` / `fromDayNumber`, jamais par
 * `toISOString` (décalage UTC). Aucune exception : une date illisible rend `null`.
 */
import { dayNumber, fromDayNumber, isIsoDate, toIsoDate } from '../../../../core/domain/dates';
import { workdayGap } from '../../../../core/domain/workday-spans';
import { addWorkdays, isWorkday, MIN_DATE, type WorkCalendar } from '../../../../core/domain/workdays';

/** `AAAA-MM-JJ` → minuit local de ce jour. */
export function localDate(iso: string): Date | null {
  if (!isIsoDate(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  // Années 0 à 99 : `new Date(y, …)` les lit comme 1900 + y.
  date.setFullYear(y);
  return date;
}

/** Jour local d'une `Date` (`AAAA-MM-JJ`), ou `null`. */
export function isoOf(date: Date | null | undefined): string | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const iso = toIsoDate(date);
  return isIsoDate(iso) ? iso : null;
}

/** Fin comprise du produit → fin exclusive de SVAR (minuit local du lendemain). */
export function svarEnd(inclusiveEnd: string): Date | null {
  if (!isIsoDate(inclusiveEnd)) return null;
  return localDate(fromDayNumber(dayNumber(inclusiveEnd) + 1));
}

/** Fin exclusive de SVAR → fin comprise du produit : le jour qui contient l'instant juste avant `end` (minuit pile → la veille). */
export function inclusiveEndOf(end: Date | null | undefined): string | null {
  if (!(end instanceof Date) || Number.isNaN(end.getTime())) return null;
  return isoOf(new Date(end.getTime() - 1));
}

/** Décale un jour civil de `n` jours du calendrier. */
export function shiftDays(iso: string, n: number): string {
  return fromDayNumber(dayNumber(iso) + n);
}

/**
 * Décale un jour civil de `n` jours de travail (n = +1 ou −1 au clavier) sur le calendrier de l'équipe : vers l'avant par `addWorkdays`, vers l'arrière
 * jusqu'au jour de travail précédent (`isWorkday`). `null` hors de 2000 à 2999 ou si aucun jour de travail n'est trouvé.
 */
export function shiftWorkdays(cal: WorkCalendar, iso: string, n: number): string | null {
  try {
    if (n >= 0) return addWorkdays(cal, iso, n);
    let left = -n;
    for (let d = dayNumber(iso) - 1; d >= dayNumber(MIN_DATE); d -= 1) {
      const day = fromDayNumber(d);
      if (isWorkday(cal, day)) {
        left -= 1;
        if (left === 0) return day;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Décalage d'un geste : en jours de travail si le calendrier est lu, sinon en jours du calendrier (la vue le dit). */
export function stepper(cal: WorkCalendar | null): (iso: string, n: number) => string | null {
  return cal ? (iso, n) => shiftWorkdays(cal, iso, n) : (iso, n) => shiftDays(iso, n);
}

/**
 * Geste de souris aligné sur les jours de travail de la personne en charge (réponse à la question 5, relance 1) : la case visée (`anchor` décalé de
 * `diff` jours du calendrier) est ramenée au jour de travail suivant dans le sens du geste ; l'écart en jours de travail ainsi obtenu est appliqué à
 * chaque date écrite (`shiftWorkdays`), comme au clavier. Sans calendrier : jours du calendrier (la vue le dit).
 */
export function dropShift(cal: WorkCalendar | null, anchor: string, diff: number): (iso: string) => string | null {
  if (!cal || diff === 0) return (iso) => shiftDays(iso, diff);
  const dir = diff > 0 ? 1 : -1;
  let target = shiftDays(anchor, diff);
  try {
    for (let i = 0; i < 366 && !isWorkday(cal, target); i += 1) target = shiftDays(target, dir);
  } catch {
    return () => null;
  }
  const n = workdayGap(cal, anchor, target);
  if (n === undefined || n === 0) return () => null;
  return (iso) => shiftWorkdays(cal, iso, n);
}

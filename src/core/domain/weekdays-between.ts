/**
 * Jours de travail d'une formule (D-1420) : du lundi au vendredi, sans les jours fériés de métropole. Le calendrier de l'équipe n'est pas lu :
 * une valeur calculée est enregistrée avec la fiche, elle ne doit pas changer parce qu'un réglage a changé ailleurs. Fonctions pures.
 */
import { dayNumber, isIsoDate } from './dates';
import { holidayDates } from './public-holidays';
import { MAX_DATE, MIN_DATE } from './workdays';

/** Rang dans la semaine : 0 = lundi, 6 = dimanche (le jour 0, 1er janvier 1970, est un jeudi). */
const weekday = (day: number): number => (((day + 3) % 7) + 7) % 7;
/** Jours du lundi au vendredi jusqu'à ce jour compris, comptés depuis un lundi fixe. */
const upTo = (day: number): number => 5 * Math.floor((day + 3) / 7) + Math.min(weekday(day) + 1, 5);

const byYear = new Map<number, readonly number[]>();
/** Jours fériés de l'année qui tombent du lundi au vendredi. */
function closedDays(year: number): readonly number[] {
  let days = byYear.get(year);
  if (!days) byYear.set(year, (days = holidayDates(year).map(dayNumber).filter((d) => weekday(d) < 5)));
  return days;
}

/**
 * Nombre de jours du lundi au vendredi, premier et dernier compris ; négatif si la fin précède le début, comme dans un tableur. `holidays` :
 * compter aussi les jours fériés. `null` : date absente, ou hors des années connues (2000 à 2999).
 */
export function weekdaysBetween(from: unknown, to: unknown, holidays = false): number | null {
  if (!isIsoDate(from) || !isIsoDate(to)) return null;
  const [first, last] = from <= to ? [from, to] : [to, from];
  if (first < MIN_DATE || last > MAX_DATE) return null;
  const [a, b] = [dayNumber(first), dayNumber(last)];
  let count = upTo(b) - upTo(a - 1);
  if (!holidays) {
    for (let year = Number(first.slice(0, 4)); year <= Number(last.slice(0, 4)); year += 1) count -= closedDays(year).filter((d) => d >= a && d <= b).length;
  }
  return count === 0 ? 0 : from <= to ? count : -count;
}

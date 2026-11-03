/**
 * Jours fériés : seul le calcul de Pâques est ici (CAL-a). La liste des jours fériés légaux, les zones et les retraits
 * relèvent de CAL-b (réponse Q7 du propriétaire) ; rien n'est codé ici sans relecture à la source. Calcul pur, sans
 * horloge ni réseau.
 */
import { MAX_YEAR, MIN_YEAR } from './workdays';

/**
 * Dimanche de Pâques (calendrier grégorien), algorithme de Meeus/Jones/Butcher. `year` : entier de 2000 à 2999 ;
 * sinon `RangeError`. Rend une date civile `AAAA-MM-JJ`.
 */
export function easterSunday(year: number): string {
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
    throw new RangeError(`Année hors ${MIN_YEAR} à ${MAX_YEAR} : ${String(year)}`);
  }
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

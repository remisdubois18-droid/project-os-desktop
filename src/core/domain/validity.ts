/** Dates de validité qui restent dans le calendrier lu par l'application (D-799 à D-802) : au-delà du 31/12/9999, il n'y a plus de date. */
import { addDays } from './dates';
import { addMonths } from './quick-date';

const LAST_DAY = '9999-12-31';
/** Dix mille ans et plus : aucune date, quel que soit le départ. */
const TOO_MANY_MONTHS = 120_000;

/** Lendemain ; `null` après le dernier jour du calendrier. */
export const dayAfter = (iso: string): string | null => (iso >= LAST_DAY ? null : addDays(iso, 1));

/** Même jour, `months` mois plus tard ; `null` hors du calendrier. */
export function monthsAfter(iso: string, months: number): string | null {
  if (months >= TOO_MANY_MONTHS) return null;
  const out = addMonths(iso, months);
  return out.length === LAST_DAY.length ? out : null;
}

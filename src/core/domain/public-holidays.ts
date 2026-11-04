/**
 * Jours fériés de métropole (CAL-b, D-136 Q7, D-142) : calcul pur, sans horloge ni réseau, sans composant (`date-holidays` est écarté :
 * licence CC-BY-3.0 absente de `PERMISSIVE`). **Liste [H]** : connaissance du Code du travail, non relue à la source
 * (`www.legifrance.gouv.fr` n'est pas joignable depuis les sessions) ; le propriétaire la confirme avant toute livraison.
 *   - L3133-1 : 1er janvier, lundi de Pâques, 1er mai, 8 mai, Ascension, lundi de Pentecôte, 14 juillet, 15 août, 1er novembre,
 *     11 novembre, 25 décembre ;
 *   - L3134-13 (Alsace-Moselle, case à cocher) : Vendredi saint et 26 décembre.
 * Aucune liste d'outre-mer par défaut : outre-mer et jours propres se saisissent à la main (fermetures). Hors 2000 à 2999 : aucun férié.
 */
import { addDays } from './dates';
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

/** Liste confirmée par le propriétaire le 2026-11-04 (D-143) : ce n'est plus une hypothèse. Le drapeau reste pour qu'une liste future non confirmée puisse l'être. */
export const HOLIDAYS_ARE_HYPOTHESIS = false;

export interface PublicHoliday {
  /** Clé stable (retrait pour une année). */
  readonly key: string;
  /** Date civile de l'année demandée. */
  readonly date: string;
  readonly label: string;
  readonly zone: 'metropole' | 'alsace-moselle';
}

export interface HolidayOptions {
  /** Ajoute le Vendredi saint et le 26 décembre (L3134-13). */
  readonly alsaceMoselle?: boolean;
  /** Clés retirées pour cette année (lundi de Pentecôte travaillé) ; une clé inconnue est refusée (`RangeError`). */
  readonly removed?: readonly string[];
}

type Rule = { key: string; label: string; zone: PublicHoliday['zone']; at: (year: number, easter: string) => string };
const fixed = (month: string, day: string) => (year: number) => `${year}-${month}-${day}`;
const RULES: readonly Rule[] = [
  { key: 'jour-de-l-an', label: 'Jour de l’An', zone: 'metropole', at: fixed('01', '01') },
  { key: 'vendredi-saint', label: 'Vendredi saint', zone: 'alsace-moselle', at: (_y, easter) => addDays(easter, -2) },
  { key: 'lundi-de-paques', label: 'Lundi de Pâques', zone: 'metropole', at: (_y, easter) => addDays(easter, 1) },
  { key: 'fete-du-travail', label: 'Fête du Travail', zone: 'metropole', at: fixed('05', '01') },
  { key: 'victoire-1945', label: 'Victoire 1945', zone: 'metropole', at: fixed('05', '08') },
  { key: 'ascension', label: 'Ascension', zone: 'metropole', at: (_y, easter) => addDays(easter, 39) },
  { key: 'lundi-de-pentecote', label: 'Lundi de Pentecôte', zone: 'metropole', at: (_y, easter) => addDays(easter, 50) },
  { key: 'fete-nationale', label: 'Fête nationale', zone: 'metropole', at: fixed('07', '14') },
  { key: 'assomption', label: 'Assomption', zone: 'metropole', at: fixed('08', '15') },
  { key: 'toussaint', label: 'Toussaint', zone: 'metropole', at: fixed('11', '01') },
  { key: 'armistice-1918', label: 'Armistice 1918', zone: 'metropole', at: fixed('11', '11') },
  { key: 'noel', label: 'Noël', zone: 'metropole', at: fixed('12', '25') },
  { key: 'saint-etienne', label: 'Saint-Étienne (26 décembre)', zone: 'alsace-moselle', at: fixed('12', '26') },
];

/** Clés de tous les fériés connus (métropole puis Alsace-Moselle) : sert à valider un retrait. */
export const HOLIDAY_KEYS: readonly string[] = RULES.map((r) => r.key);

/**
 * Fériés légaux d'une année, rangés par date puis par clé. Plusieurs fériés peuvent tomber le même jour (l'Ascension est le 1er mai en
 * 2008, le 8 mai en 2059, 2070, 2081 et 2092) : tous sont rendus, avec leur clé. `[]` hors 2000 à 2999.
 */
export function frenchHolidays(year: number, options: Pick<HolidayOptions, 'alsaceMoselle'> = {}): PublicHoliday[] {
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) return [];
  const easter = easterSunday(year);
  return RULES.filter((r) => r.zone === 'metropole' || options.alsaceMoselle === true)
    .map((r) => ({ key: r.key, date: r.at(year, easter), label: r.label, zone: r.zone }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
}

/** Dates des fériés d'une année, sans doublon, rangées, moins ceux retirés pour cette année. */
export function holidayDates(year: number, options: HolidayOptions = {}): string[] {
  const removed = new Set(options.removed ?? []);
  for (const key of removed) if (!HOLIDAY_KEYS.includes(key)) throw new RangeError(`Jour férié inconnu : ${key}`);
  const dates = frenchHolidays(year, options)
    .filter((h) => !removed.has(h.key))
    .map((h) => h.date);
  return [...new Set(dates)];
}

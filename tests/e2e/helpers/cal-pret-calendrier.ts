/**
 * CAL-j — calendriers posés par l'e2e `cal-pret-echeance` autour du jour réel J : fonction **pure**, sans Playwright, essayée en unitaire
 * (`tests/unit/cal-pret-echeance.test.ts`) pour les sept jours de la semaine et pour les jours où un férié tombe à J+1 ou J+3.
 *
 * Paul : sept jours sur sept, fériés de métropole retirés pour y−1, y et y+1 (y = année de J), équipe fermée à J et à J+2. Marie : sept jours sur sept, mêmes fériés
 * retirés, aucune fermeture. Les valeurs sont celles de `workcal.setTeam` (valeurs absolues). N'importe que `dates.ts` et `public-holidays.ts`.
 */
import { addDays } from '../../../src/core/domain/dates';
import { frenchHolidays } from '../../../src/core/domain/public-holidays';

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);

export interface PretTeamParams {
  rhythm: { weeks: { day: number; part: 'day' }[][]; anchor: null };
  closed: { from: string; to: string; part: 'day' }[];
  worked: never[];
  alsaceMoselle: false;
  holidaysOff: { year: number; key: string }[];
}

/** Paramètres de `workcal.setTeam` de Paul et de Marie pour un jour réel `today` (AAAA-MM-JJ). */
export function pretCalendars(today: string): { paul: PretTeamParams; marie: PretTeamParams } {
  const year = Number(today.slice(0, 4));
  const base = (closed: PretTeamParams['closed']): PretTeamParams => ({
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null },
    closed,
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  return {
    paul: base([today, addDays(today, 2)].map((d) => ({ from: d, to: d, part: 'day' as const }))),
    marie: base([]),
  };
}

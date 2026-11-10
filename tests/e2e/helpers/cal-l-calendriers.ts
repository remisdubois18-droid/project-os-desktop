/**
 * CAL-l : calendriers explicites des e2e au jour réel (fonctions **pures**, sans Playwright, sans horloge : le jour J est toujours un paramètre).
 * N'importe que `src/core/domain/dates.ts` et `src/core/domain/public-holidays.ts`. Essayées en unitaire par `tests/unit/cal-cadence-jours.test.ts` (1.17).
 *
 * FORME DES RETOURS (identique à ce que prend `workcal.setTeam`, et convertible tel quel par `calendarFor(null, { team, people: [], project: null })`)
 *
 *   type TeamParams = {
 *     rhythm: { weeks: { day: number; part: 'day' }[][]; anchor: null };   // une semaine
 *     closed: { from: string; to: string; part: 'day' }[];
 *     worked: [];
 *     alsaceMoselle: false;
 *     holidaysOff: { year: number; key: string }[];   // fériés de métropole retirés pour y−1, y et y+1
 *   };
 *
 *   cadenceCalendars(J: 'AAAA-MM-JJ'): { today: J; team: TeamParams }
 *     Équipe sept jours sur sept, aucun férié retenu (y−1, y, y+1), fermée à J−2 et à J+2 (un seul jour chacune).
 *     Donc J−3, J−1, J, J+1, J+3 et J+4 sont travaillés ; J−2 et J+2 ne le sont pas, quel que soit le jour de la semaine de J.
 *     Usage e2e : `await api(page, 'workcal.setTeam', cadenceCalendars(isoToday()).team)`.
 *
 *   chargePretCalendars(J): { today: J; w1: string; w2: string; paul: TeamParams; marie: TeamParams }
 *     `w1` et `w2` sont les LUNDIS des deux semaines qui suivent la semaine de J (w1 = lundi de la semaine de J + 7 jours, w2 = + 14 jours).
 *     Paul : lundi à vendredi, fériés retirés (y−1, y, y+1), fermé toute la semaine W2 (lundi à dimanche) : 5 jours travaillés en W1, aucun en W2.
 *     Marie : lundi à vendredi, fériés retirés, aucune fermeture : 5 jours travaillés en W1 comme en W2.
 *     Usage e2e : `workcal.setTeam` avec `paul` chez Paul puis avec `marie` chez Marie.
 */
import { addDays, dayNumber } from '../../../src/core/domain/dates';
import { frenchHolidays } from '../../../src/core/domain/public-holidays';

export interface CalLTeamParams {
  rhythm: { weeks: { day: number; part: 'day' }[][]; anchor: null };
  closed: { from: string; to: string; part: 'day' }[];
  worked: [];
  alsaceMoselle: false;
  holidaysOff: { year: number; key: string }[];
}

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);
const rhythmOf = (days: readonly number[]): CalLTeamParams['rhythm'] => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });
const holidaysOffAround = (iso: string): CalLTeamParams['holidaysOff'] => {
  const y = Number(iso.slice(0, 4));
  return [y - 1, y, y + 1].flatMap((year) => METROPOLE_KEYS.map((key) => ({ year, key })));
};
/** Lundi de la semaine de `iso` (le jour 0 de l'époque, 1970-01-01, est un jeudi). */
const mondayOf = (iso: string): string => addDays(iso, -((((dayNumber(iso) + 3) % 7) + 7) % 7));

export function cadenceCalendars(today: string): { today: string; team: CalLTeamParams } {
  return {
    today,
    team: {
      rhythm: rhythmOf([1, 2, 3, 4, 5, 6, 7]),
      closed: [
        { from: addDays(today, -2), to: addDays(today, -2), part: 'day' },
        { from: addDays(today, 2), to: addDays(today, 2), part: 'day' },
      ],
      worked: [],
      alsaceMoselle: false,
      holidaysOff: holidaysOffAround(today),
    },
  };
}

export function chargePretCalendars(today: string): { today: string; w1: string; w2: string; paul: CalLTeamParams; marie: CalLTeamParams } {
  const w1 = addDays(mondayOf(today), 7);
  const w2 = addDays(w1, 7);
  const base = { rhythm: rhythmOf([1, 2, 3, 4, 5]), worked: [] as [], alsaceMoselle: false as const, holidaysOff: holidaysOffAround(today) };
  return {
    today,
    w1,
    w2,
    paul: { ...base, closed: [{ from: w2, to: addDays(w2, 6), part: 'day' }] },
    marie: { ...base, closed: [] },
  };
}

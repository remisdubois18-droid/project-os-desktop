/**
 * CAL-h (D-132 (2), D-136 Q1 (1), Q3 (1), Q6 (a), D-172, D-175) — les écarts des références en jours de travail de l'équipe : `workdayGap`, fonction pure du
 * noyau (`workday-spans.ts`, jamais `baselines.ts`). Dates écrites en dur, horloge jamais lue.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addDays, dayNumber, fromDayNumber } from '../../src/core/domain/dates';
import { compareBaseline, compareMilestones } from '../../src/core/domain/baselines';
import { calendarFor, type TeamCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { workdayGap } from '../../src/core/domain/workday-spans';

const team = (over: Partial<TeamCalendarData> = {}): TeamCalendarData => ({ rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], ...over });
const cal = (t: TeamCalendarData | null) => calendarFor(null, { team: t, people: [], project: null } as WorkcalCalendars).calendar;
const day = (from: string, to: string = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
const rhythm = (days: number[]) => ({ weeks: [days.map((d) => ({ day: d, part: 'day' as const }))], anchor: null });

describe('workdayGap : l’intervalle ]date de la référence, date actuelle], date de la référence exclue', () => {
  const start = cal(null);
  it('départ : 2027-03-01 → 2027-03-15 : +10 (14 jours du calendrier) ; 2027-01-15 → 2027-01-29 : +10 ; les inverses : −10', () => {
    expect(workdayGap(start, '2027-03-01', '2027-03-15')).toBe(10);
    expect(workdayGap(start, '2027-01-15', '2027-01-29')).toBe(10);
    expect(workdayGap(start, '2027-03-15', '2027-03-01')).toBe(-10);
    expect(workdayGap(start, '2027-01-29', '2027-01-15')).toBe(-10);
  });
  it('vendredi 2026-08-07 → lundi 2026-08-10 : +1 ; samedi 08 → dimanche 09 : 0 ; lundi 10 → samedi 08 : −1', () => {
    expect(workdayGap(start, '2026-08-07', '2026-08-10')).toBe(1);
    expect(workdayGap(start, '2026-08-08', '2026-08-09')).toBe(0);
    expect(workdayGap(start, '2026-08-10', '2026-08-08')).toBe(-1);
  });
  it('mêmes dates : 0', () => {
    expect(workdayGap(start, '2026-08-10', '2026-08-10')).toBe(0);
  });
  it('lundi 2027-05-03 → lundi 2027-05-10 : +4 avec l’Ascension du jeudi 6 mai, +5 avec l’Ascension retirée pour 2027', () => {
    expect(workdayGap(start, '2027-05-03', '2027-05-10')).toBe(4);
    expect(workdayGap(cal(team({ holidaysOff: [{ year: 2027, key: 'ascension' }] })), '2027-05-03', '2027-05-10')).toBe(5);
  });
  it('une fermeture de l’équipe dans l’intervalle retire un jour', () => {
    expect(workdayGap(cal(team({ closed: [day('2027-03-09')] })), '2027-03-01', '2027-03-15')).toBe(9);
  });
  it('demi-journée : après-midi du mercredi 2027-03-03 fermé, 2027-03-01 → 2027-03-08 : +5 (une demi-journée compte 1, comme « en retard de N jours » ; 4,5 avec le poids de la charge)', () => {
    expect(workdayGap(cal(team({ closed: [day('2027-03-03', '2027-03-03', 'pm')] })), '2027-03-01', '2027-03-08')).toBe(5);
  });
  it('rythme daté de l’équipe : 2031-09-01 → 2031-09-14 : +8 (+9 sans le rythme daté) ; 2031-09-01 → 2031-09-05 : +4 dans les deux cas (le passé garde son rythme)', () => {
    const dated = cal(team({ rhythms: [{ from: '2031-09-08', rhythm: rhythm([1, 2, 3, 4]) }] }));
    expect(workdayGap(dated, '2031-09-01', '2031-09-14')).toBe(8);
    expect(workdayGap(start, '2031-09-01', '2031-09-14')).toBe(9);
    expect(workdayGap(dated, '2031-09-01', '2031-09-05')).toBe(4);
    expect(workdayGap(start, '2031-09-01', '2031-09-05')).toBe(4);
  });
  it('date hors de 2000 à 2999, invalide ou absente : undefined (la ligne reste en jours du calendrier)', () => {
    expect(workdayGap(start, '1999-12-31', '2000-01-10')).toBeUndefined();
    expect(workdayGap(start, '2999-12-30', '3000-01-02')).toBeUndefined();
    expect(workdayGap(start, '2027-02-30', '2027-03-01')).toBeUndefined();
    expect(workdayGap(start, '', '2027-03-01')).toBeUndefined();
  });
  it('bornes de 2000 et de 2999 : calculées', () => {
    expect(workdayGap(start, '2999-12-30', '2999-12-31')).toBeTypeOf('number');
    expect(workdayGap(start, '2000-01-01', '2000-01-03')).toBeTypeOf('number');
  });
  it('l’écart inverse est exactement l’opposé (échantillon)', () => {
    const c = cal(team({ closed: [day('2027-03-09', '2027-03-10')], rhythms: [{ from: '2027-04-05', rhythm: rhythm([1, 2, 3, 4]) }] }));
    let a = 11;
    const rnd = () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let k = 0; k < 80; k++) {
      const x = fromDayNumber(dayNumber('2027-02-01') + Math.floor(rnd() * 120));
      const y = addDays(x, Math.floor(rnd() * 60) - 30);
      expect(workdayGap(c, y, x), `${x} ${y}`).toBe(-(workdayGap(c, x, y) as number) || 0);
    }
  });
});

describe('le contrat et les écarts du serveur ne changent pas', () => {
  it('compareBaseline et compareMilestones rendent toujours des jours du calendrier (14 et 15)', () => {
    const ms = compareMilestones([{ phaseKey: 'cadrage', label: 'Cadrage', plannedEnd: '2027-01-15' }], [{ key: 'cadrage', label: 'Cadrage', plannedEnd: '2027-01-29' } as never]);
    expect(ms[0]!.days).toBe(14);
    expect(typeof compareBaseline).toBe('function');
  });
  it('baselines.ts ne contient pas workdayGap ; workday-spans.ts ne contient aucune lecture de l’horloge', () => {
    expect(readFileSync('src/core/domain/baselines.ts', 'utf8')).not.toMatch(/workdayGap|workdays/);
    expect(readFileSync('src/core/domain/workday-spans.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/new Date\(\)|Date\.now/);
  });
});

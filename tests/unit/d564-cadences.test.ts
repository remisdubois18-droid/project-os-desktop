/** D-564 — cadences « chaque année », « jours choisis », « 2e mardi du mois » : dates pures, sans fuseau ni horloge. */
import { describe, expect, it } from 'vitest';
import {
  advanceDates, firstOnOrAfter, isOnSequence, lastIndexOnOrBefore, nextOccurrence, nthCode, nthOf, nthOfDate, occurrenceAt, validateRule, weekdayMask, weekdayOf, weekdaysOf, type RepeatRule,
} from '../../src/core/domain/automation-dates';
import { validateRepeat } from '../../src/core/domain/automation-repeat';

const series = (rule: RepeatRule, from: string, n: number) => Array.from({ length: n }, (_, k) => occurrenceAt(rule, from, k + 1));

describe('jours de la semaine choisis', () => {
  const monThu = weekdayMask([3, 0]);
  it('le jour de la semaine ne dépend pas du poste', () => {
    expect(['2026-12-21', '2026-12-24', '2026-12-27', '1969-12-29'].map(weekdayOf)).toEqual([0, 3, 6, 0]);
    expect(weekdaysOf(monThu)).toEqual([0, 3]);
  });
  it('chaque semaine, le lundi et le jeudi', () => {
    // 24/12/2026 : un jeudi.
    expect(series({ unit: 'weekdays', every: 1, anchorDay: monThu }, '2026-12-24', 4)).toEqual(['2026-12-28', '2026-12-31', '2027-01-04', '2027-01-07']);
    // Partir d'un jour non choisi : le prochain jour choisi de la même semaine.
    expect(nextOccurrence({ unit: 'weekdays', every: 1, anchorDay: monThu }, '2026-12-22')).toBe('2026-12-24');
  });
  it('une semaine sur deux : les deux jours de la même semaine, puis deux semaines plus tard', () => {
    expect(series({ unit: 'weekdays', every: 2, anchorDay: monThu }, '2026-12-21', 4)).toEqual(['2026-12-24', '2027-01-04', '2027-01-07', '2027-01-18']);
  });
  it('en retard de plusieurs dates : la première qui n’est pas passée, les autres sont comptées', () => {
    expect(advanceDates({ unit: 'weekdays', every: 1, anchorDay: monThu }, '2026-12-03', '2026-12-01', '2026-12-24')).toEqual({ due: '2026-12-24', start: '2026-12-22', skipped: 5 });
  });
});

describe('rang dans le mois', () => {
  const rule = (nth: number, weekday: number, every = 1): RepeatRule => ({ unit: 'monthday', every, anchorDay: nthCode({ nth, weekday }) });
  it('le 2e mardi', () => {
    expect(series(rule(2, 1), '2026-12-08', 3)).toEqual(['2027-01-12', '2027-02-09', '2027-03-09']);
    // La date de ce mois est encore à venir : elle compte.
    expect(nextOccurrence(rule(2, 1), '2026-12-02')).toBe('2026-12-08');
  });
  it('le dernier vendredi, mois de quatre ou cinq vendredis', () => {
    expect(series(rule(5, 4), '2026-12-25', 3)).toEqual(['2027-01-29', '2027-02-26', '2027-03-26']);
  });
  it('tous les trois mois, à travers l’année', () => {
    expect(series(rule(1, 0, 3), '2026-11-02', 2)).toEqual(['2027-02-01', '2027-05-03']);
  });
  it('le code se relit ; un code impossible est refusé', () => {
    for (let nth = 1; nth <= 5; nth += 1) for (let weekday = 0; weekday < 7; weekday += 1) expect(nthOf(nthCode({ nth, weekday }))).toEqual({ nth, weekday });
    expect([0, 10, 18, 61, 127].map(nthOf)).toEqual([null, null, null, null, null]);
    expect(nthOfDate('2026-12-31')).toEqual({ nth: 5, weekday: 3 });
  });
});

describe('chaque année', () => {
  it('le 29 février revient au 28, puis au 29 l’année bissextile', () => {
    expect(series({ unit: 'year', every: 1, anchorDay: 29 }, '2028-02-29', 4)).toEqual(['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  });
});

describe('règles communes', () => {
  it('suite croissante, retrouvée par dichotomie, pour toutes les cadences', () => {
    for (const rule of [
      { unit: 'weekdays', every: 3, anchorDay: 127 }, { unit: 'weekdays', every: 2, anchorDay: 64 }, { unit: 'monthday', every: 5, anchorDay: 57 }, { unit: 'year', every: 2, anchorDay: 31 },
    ] as RepeatRule[]) {
      const dates = ['2026-01-31', ...series(rule, '2026-01-31', 60)];
      expect(dates).toEqual([...new Set(dates)].sort());
      dates.forEach((d, k) => {
        expect(lastIndexOnOrBefore(rule, '2026-01-31', d)).toBe(k);
        expect(isOnSequence(rule, '2026-01-31', d)).toBe(true);
        expect(firstOnOrAfter(rule, '2026-01-31', d)).toBe(d);
      });
    }
  });
  it('chaque unité a ses bornes', () => {
    const ok = (unit: string, anchorDay: number) => validateRule({ unit, every: 1, anchorDay }).ok;
    expect([ok('weekdays', 0), ok('weekdays', 127), ok('weekdays', 128), ok('monthday', 22), ok('monthday', 9), ok('month', 32), ok('year', 32), ok('month', 31)]).toEqual([false, true, false, true, false, false, false, true]);
  });
  it('une carte qui se répète accepte l’année, pas les jours choisis', () => {
    const v = (unit: string) => validateRepeat({ unit, every: 1, firstOn: '2026-12-24', dueOffset: null }).ok;
    expect([v('year'), v('weekdays'), v('monthday')]).toEqual([true, false, false]);
  });
});

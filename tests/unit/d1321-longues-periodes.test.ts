/** Jours de travail d'une longue période (D-1321) : le même compte qu'en parcourant les jours, sans les parcourir pour chaque tâche. */
import { describe, expect, it } from 'vitest';
import { dayNumber, fromDayNumber } from '../../src/core/domain/dates';
import { countWorkdays, createWorkCalendar, isWorkday, workWeight, workWeightBetween, type WorkCalendar } from '../../src/core/domain/workdays';
import { chanceBy, chanceOfEnd, type ChanceTask } from '../../src/core/whatif/chance';
import { criticalPath } from '../../src/core/domain/critical-path';
import { farYears } from '../../src/renderer/components/dates';

const CALENDRIERS: Record<string, WorkCalendar> = {
  'cinq jours': createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }),
  'sept jours': createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] }),
  'deux semaines, demi-journées, fériés, fermetures, jours rattrapés et nouveau rythme': createWorkCalendar({
    weeks: [[1, 2, { day: 3, part: 'am' }, 4, 5], [1, 2, 4, 5]],
    anchor: '2026-06-01',
    periods: [{ from: '2027-09-01', weekdays: [1, 2, 3, 4] }],
    holidays: (year) => [`${year}-01-01`, `${year}-05-01`, `${year}-12-25`],
    closed: [{ from: '2027-08-02', to: '2027-08-20' }, { from: '2028-02-29', to: '2028-02-29', part: 'pm' }],
    worked: ['2027-05-01'],
  }),
};

describe('jours comptés', () => {
  it.each(Object.entries(CALENDRIERS))('%s : égal au parcours jour par jour', (_nom, cal) => {
    let graine = 11;
    const hasard = (n: number) => ((graine = (graine * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
    const depart = dayNumber('2026-06-01');
    for (let i = 0; i < 400; i += 1) {
      const a = depart + hasard(900);
      const b = a - 3 + hasard(i % 3 === 0 ? 70 : 1_500);
      let jours = 0;
      let poids = 0;
      for (let d = a; d <= b; d += 1) {
        if (isWorkday(cal, fromDayNumber(d))) jours += 1;
        poids += workWeight(cal, fromDayNumber(d));
      }
      const [de, vers] = [fromDayNumber(a), fromDayNumber(b)];
      expect([de, vers, countWorkdays(cal, de, vers), workWeightBetween(cal, de, vers)]).toEqual([de, vers, jours, poids]);
    }
  });

  it('les bornes du calendrier et une année entière', () => {
    const cal = CALENDRIERS['sept jours']!;
    expect(countWorkdays(cal, '2000-01-01', '2999-12-31')).toBe(365_243);
    expect(countWorkdays(cal, '2028-01-01', '2028-12-31')).toBe(366);
    expect(countWorkdays(cal, '2028-01-02', '2028-01-01')).toBe(0);
  });
});

describe('une seule échéance très lointaine', () => {
  const cal = CALENDRIERS['cinq jours']!;
  const taches = Array.from({ length: 600 }, (_, i) => {
    const start = fromDayNumber(dayNumber('2027-01-04') + i);
    return { id: `t${i}`, start, end: i === 300 ? '2227-02-15' : fromDayNumber(dayNumber(start) + 9) };
  });
  const liens = Array.from({ length: 599 }, (_, i) => ({ pred: `t${i}`, succ: `t${i + 1}` }));

  it('le chemin critique et la chance de tenir la date restent calculés en moins de deux secondes', () => {
    const debut = performance.now();
    const cpm = criticalPath({ tasks: taches, links: liens, calendar: cal });
    expect(cpm.finish).toBe('2227-02-15');
    const joues = taches.map((t): ChanceTask => ({ ...t, milestone: false, calendar: null, state: 'todo', progress: 0, spread: 'sure' }));
    const chance = chanceOfEnd({ tasks: joues, links: [], risks: [], calendar: cal, today: '2027-01-04', draws: 200 })!;
    expect([chanceBy(chance, '2227-02-13'), chanceBy(chance, '2227-02-15')]).toEqual([0, 1]);
    // Avant : plus de dix secondes ici.
    expect(performance.now() - debut).toBeLessThan(2_000);
  });

  it('le champ prévient au-delà de vingt ans, sans rien dire pendant la frappe', () => {
    const le = new Date(2026, 11, 30);
    expect(['2227-02-15', '2047-01-01', '2046-12-31', '2027-01-01', '0202-01-01', '', null, 12].map((v) => farYears(v, le))).toEqual([201, 21, 0, 0, 0, 0, 0, 0]);
  });
});

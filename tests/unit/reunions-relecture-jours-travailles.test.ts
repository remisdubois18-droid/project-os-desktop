/** Relecture des réunions (reunions-15) : « chaque jour » suit les jours de travail du projet, jamais le samedi ni un jour fermé. Règle pure. */
import { describe, expect, it } from 'vitest';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { nonWorkedDates, repeatWords, seriesDates } from '../../src/core/meetings/recurrence';

const weekdays = [1, 2, 3, 4, 5];
const calendar = createWorkCalendar({ weekdays, closed: [{ from: '2027-02-10', to: '2027-02-10' }] });
const daily = (over: { interval?: number; count?: number; until?: string }) => ({ unit: 'day' as const, interval: 1, ...over });

describe('« chaque jour de travail »', () => {
  it('passe par-dessus la fin de semaine et le jour fermé', () => {
    expect(seriesDates('2027-02-04', daily({ count: 6 }), null, calendar)).toEqual(['2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-11', '2027-02-12']);
    expect(seriesDates('2027-02-04', daily({ until: '2027-02-09' }), null, calendar)).toEqual(['2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09']);
    expect(seriesDates('2027-02-05', daily({ interval: 2, count: 3 }), null, calendar)).toEqual(['2027-02-05', '2027-02-09', '2027-02-12']);
  });
  it('la première date reste celle qui a été choisie, même un samedi', () => {
    expect(seriesDates('2027-02-06', daily({ count: 3 }), null, calendar)).toEqual(['2027-02-06', '2027-02-08', '2027-02-09']);
  });
  it('sans les jours de travail, ne devine rien ; au plafond ou au bout du calendrier, s’arrête', () => {
    expect(seriesDates('2027-02-04', daily({ count: 6 }))).toEqual(['2027-02-04']);
    expect(seriesDates('2027-02-04', daily({ until: '2030-01-01' }), null, calendar)).toHaveLength(60);
    expect(seriesDates('2999-12-31', daily({ count: 6 }), null, calendar)).toEqual(['2999-12-31']);
  });
  it('se dit en mots', () => {
    expect(repeatWords('2027-02-04', daily({}))).toBe('chaque jour de travail');
    expect(repeatWords('2027-02-04', daily({ interval: 2 }))).toBe('tous les 2 jours de travail');
  });
});

it('les autres rythmes ne changent pas de date : celles qui tombent un jour non travaillé se retrouvent', () => {
  const dates = seriesDates('2027-02-03', { unit: 'week', interval: 1, count: 3 }, null, calendar);
  expect(dates).toEqual(['2027-02-03', '2027-02-10', '2027-02-17']);
  expect(nonWorkedDates(dates, calendar)).toEqual(['2027-02-10']);
  // Année en cours de frappe dans le champ de date : hors du calendrier, rien n'est jugé.
  expect(nonWorkedDates(['0002-02-06', '2027-02-06'], calendar)).toEqual(['2027-02-06']);
});

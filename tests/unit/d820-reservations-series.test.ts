/** D-820 et D-821 : dates d'une réservation répétée, et réservation qui suit sa réunion. */
import { describe, expect, it } from 'vitest';
import { movedToDay, movedToHours, repeatedSpans, seriesProblem, spansForMeetings } from '../../src/core/bookings/series';
import { datesText } from '../../src/core/bookings/words';
import { spanProblem, wholeDays } from '../../src/core/bookings';
import { calendarFor } from '../../src/core/domain/workcal-resolve';

const de = (jour: string, a: string, b: string) => ({ startAt: `${jour}T${a}`, endAt: `${jour}T${b}` });
const matin = de('2027-01-12', '09:00', '10:00');

describe('D-820, répétition', () => {
  it('chaque semaine, toutes les deux semaines, chaque mois le même jour', () => {
    const jours = (r: 'week-1' | 'week-2' | 'month-1', fin: string) => repeatedSpans(matin, r, fin, null).map((s) => s.startAt.slice(0, 10));
    expect(jours('week-1', '2027-02-02')).toEqual(['2027-01-12', '2027-01-19', '2027-01-26', '2027-02-02']);
    expect(jours('week-2', '2027-02-10')).toEqual(['2027-01-12', '2027-01-26', '2027-02-09']);
    expect(jours('month-1', '2027-03-31')).toEqual(['2027-01-12', '2027-02-09', '2027-03-09']);
    expect(jours('week-1', '2040-01-01')).toHaveLength(60);
    expect(datesText(repeatedSpans(matin, 'week-1', '2027-02-02', null))).toBe('4 dates, du 12/01/2027 au 02/02/2027');
  });
  it('saute les jours non travaillés, et garde les heures et la durée', () => {
    const { calendar } = calendarFor(null, { team: null, people: [] } as never);
    // Le samedi n'est pas travaillé : seule la première date, choisie par la personne, reste.
    expect(repeatedSpans(de('2027-01-16', '09:00', '10:00'), 'week-1', '2027-02-10', calendar)).toHaveLength(1);
    expect(repeatedSpans({ startAt: '2027-01-12T18:00', endAt: '2027-01-13T08:00' }, 'week-1', '2027-01-19', calendar)[1]).toEqual({ startAt: '2027-01-19T18:00', endAt: '2027-01-20T08:00' });
  });
  it('refuse des réservations qui se chevauchent entre elles', () => {
    expect(seriesProblem(repeatedSpans(wholeDays('2027-01-12', '2027-01-20'), 'week-1', '2027-02-10', null))).toContain('finir avant');
    expect(seriesProblem(repeatedSpans(wholeDays('2027-01-12', '2027-01-18'), 'week-1', '2027-02-10', null))).toBeNull();
  });
  it('réserve chaque réunion à ses heures, avec la même marge', () => {
    const heures = (start: string, end: string) => ({ start, end });
    const autour = de('2027-01-12', '08:45', '10:15');
    expect(
      spansForMeetings(autour, { date: '2027-01-12', hours: heures('09:00', '10:00') }, [
        { id: 'a', date: '2027-01-19', hours: heures('09:00', '10:00') },
        { id: 'b', date: '2027-01-27', hours: heures('14:00', '15:30') },
        { id: 'c', date: '2027-02-02', hours: null },
      ]),
    ).toEqual([{ ...de('2027-01-19', '08:45', '10:15'), itemId: 'a' }, { ...de('2027-01-27', '13:45', '15:45'), itemId: 'b' }, { ...de('2027-02-02', '08:45', '10:15'), itemId: 'c' }]);
  });
  it('sans heures ici, une réunion suivante qui en a est réservée aux siennes ; une journée entière le reste', () => {
    const suivantes = [{ id: 'a', date: '2027-01-19', hours: { start: '14:00', end: '15:00' } }];
    expect(spansForMeetings(matin, { date: '2027-01-12', hours: null }, suivantes)).toEqual([{ ...de('2027-01-19', '14:00', '15:00'), itemId: 'a' }]);
    expect(spansForMeetings(wholeDays('2027-01-12', '2027-01-12'), { date: '2027-01-12', hours: null }, suivantes)).toEqual([{ ...wholeDays('2027-01-19', '2027-01-19'), itemId: 'a' }]);
  });
});

describe('D-821, réunion déplacée', () => {
  it('le jour : la réservation se décale d’autant si elle couvrait l’ancien jour', () => {
    expect(movedToDay(matin, '2027-01-12', '2027-01-14')).toEqual(de('2027-01-14', '09:00', '10:00'));
    expect(movedToDay(wholeDays('2027-01-11', '2027-01-12'), '2027-01-12', '2027-02-01')).toEqual(wholeDays('2027-01-31', '2027-02-01'));
    expect(movedToDay(matin, '2027-01-13', '2027-01-14')).toBeNull();
    expect(movedToDay(wholeDays('2027-01-11', '2027-01-11'), '2027-01-12', '2027-01-14')).toBeNull();
    expect(movedToDay(matin, '2027-01-12', '2027-01-12')).toBeNull();
  });
  it('les heures : la marge reste, une journée entière ou d’autres heures ne bougent pas', () => {
    const avant = { start: '09:00', end: '10:00' };
    expect(movedToHours(matin, '2027-01-12', avant, { start: '14:00', end: '16:00' })).toEqual(de('2027-01-12', '14:00', '16:00'));
    expect(movedToHours(de('2027-01-12', '08:30', '10:30'), '2027-01-12', avant, { start: '22:00', end: '23:45' })).toEqual({ startAt: '2027-01-12T21:30', endAt: '2027-01-13T00:00' });
    expect(movedToHours(wholeDays('2027-01-12', '2027-01-12'), '2027-01-12', avant, { start: '14:00', end: '16:00' })).toBeNull();
    expect(movedToHours(de('2027-01-12', '09:30', '10:00'), '2027-01-12', avant, { start: '14:00', end: '16:00' })).toBeNull();
    expect(movedToHours(matin, '2027-01-12', avant, avant)).toBeNull();
  });
});

it('une réservation impossible dans une série est refusée, avec sa raison (VIT-10)', () => {
  const inverse = de('2027-01-19', '11:00', '10:00');
  expect(seriesProblem([matin])).toBeNull();
  expect(seriesProblem([matin, inverse])).toBe(spanProblem(inverse));
  expect(spanProblem(inverse)).not.toBeNull();
});

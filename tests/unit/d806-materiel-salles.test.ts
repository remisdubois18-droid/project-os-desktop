/** D-807 : ce qui fait une réservation, ce qui est libre, et les phrases qui le disent. */
import { describe, expect, it } from 'vitest';
import { isMoment, isWholeDays, lastDayOf, mostTaken, overbooked, overlaps, spanProblem, validateBookingsBlock, wholeDays, type Taken } from '../../src/core/bookings';
import { bookingFor, dayPart, spanText, thingText } from '../../src/core/bookings/words';

const h = (from: string, to: string, day = '2027-01-12') => ({ startAt: `${day}T${from}`, endAt: `${day}T${to}` });
const pris = (id: string, from: string, to: string, quantity = 1): Taken => ({ id, quantity, ...h(from, to) });

describe('D-807, moments', () => {
  it('un moment est une vraie date et une vraie heure', () => {
    expect(['2027-01-12T09:30', '2028-02-29T00:00'].every(isMoment)).toBe(true);
    expect(['2027-02-29T09:00', '2027-01-12T24:00', '2027-01-12', '2027-01-12T09:00:00', '', null, 5].some(isMoment)).toBe(false);
  });
  it('des journées entières vont de minuit à minuit, dernier jour compris', () => {
    const s = wholeDays('2027-01-12', '2027-01-14');
    expect(s).toEqual({ startAt: '2027-01-12T00:00', endAt: '2027-01-15T00:00' });
    expect([isWholeDays(s), lastDayOf(s)]).toEqual([true, '2027-01-14']);
    expect([isWholeDays(h('09:00', '10:00')), lastDayOf(h('09:00', '10:00'))]).toEqual([false, '2027-01-12']);
  });
  it('refuse une fin avant le début, ou un an de trop', () => {
    expect(spanProblem(h('09:00', '10:00'))).toBeNull();
    expect(spanProblem(h('10:00', '10:00'))).toMatch(/après le début/);
    expect(spanProblem({ startAt: '', endAt: '' })).toMatch(/un début et une fin/);
    expect(spanProblem({ startAt: '2027-01-12T09:00', endAt: '2028-01-12T09:00' })).toBeNull();
    expect(spanProblem({ startAt: '2027-01-12T09:00', endAt: '2072-01-12T09:00' })).toMatch(/366 jours/);
  });
});

describe('D-807, ce qui est pris', () => {
  it('deux réservations qui se suivent ne se gênent pas', () => {
    expect(overlaps(h('09:00', '10:00'), h('10:00', '11:00'))).toBe(false);
    expect(overbooked([pris('a', '09:00', '10:00'), pris('b', '10:00', '11:00')], 1).size).toBe(0);
    expect(mostTaken([pris('a', '09:00', '10:00'), pris('b', '10:00', '11:00')], h('09:00', '11:00'))).toBe(1);
  });
  it('compte les exemplaires pris au même moment, pas sur toute la période', () => {
    const taken = [pris('a', '08:00', '10:00', 2), pris('b', '10:00', '12:00', 3), pris('c', '11:00', '14:00')];
    expect(mostTaken(taken, h('09:00', '13:00'))).toBe(4);
    expect(mostTaken(taken, h('09:00', '10:30'))).toBe(3);
    expect(mostTaken(taken, h('14:00', '15:00'))).toBe(0);
  });
  it('désigne seulement les réservations du moment où il en manque', () => {
    const taken = [pris('a', '08:00', '09:00', 2), pris('b', '10:00', '12:00', 2), pris('c', '11:00', '14:00'), pris('d', '13:00', '15:00')];
    expect([...overbooked(taken, 2)].sort()).toEqual(['b', 'c']);
    expect(overbooked(taken, 3).size).toBe(0);
  });
});

describe('D-807, phrases', () => {
  it('dit une heure, une journée, plusieurs jours', () => {
    expect(spanText(h('09:00', '12:30'))).toBe('le 12/01/2027, de 9 h à 12 h 30');
    expect(spanText({ startAt: '2027-01-12T20:00', endAt: '2027-01-13T00:00' })).toBe('le 12/01/2027, de 20 h à minuit');
    expect(spanText(wholeDays('2027-01-12', '2027-01-12'))).toBe('le 12/01/2027, toute la journée');
    expect(spanText(wholeDays('2027-01-12', '2027-01-14'))).toBe('du 12/01/2027 au 14/01/2027');
    expect(spanText({ startAt: '2027-01-12T14:00', endAt: '2027-01-13T10:00' })).toBe('du 12/01/2027 à 14 h au 13/01/2027 à 10 h');
  });
  it('dit ce qu’un jour en porte', () => {
    const s = { startAt: '2027-01-12T14:00', endAt: '2027-01-14T10:00' };
    expect(['2027-01-12', '2027-01-13', '2027-01-14'].map((d) => dayPart(s, d))).toEqual(['dès 14 h', 'Journée', 'jusqu’à 10 h']);
    expect(dayPart(h('09:00', '12:00'), '2027-01-12')).toBe('9 h à 12 h');
    expect(dayPart(wholeDays('2027-01-12', '2027-01-12'), '2027-01-12')).toBe('Journée');
  });
  it('dit pour quoi : motif, élément, projet, personne', () => {
    const b = { label: '', item: null, project: null, createdBy: 'Camille' };
    const project = { id: 'p', name: 'Site public', code: null };
    expect([bookingFor(b), bookingFor({ ...b, project: 'unknown' }), bookingFor({ ...b, project }), bookingFor({ ...b, project, item: { id: 'i', ref: 'A-1', title: 'Atelier' } }), bookingFor({ ...b, project, label: 'Démo' })]).toEqual(['Camille', 'Camille', 'Site public', 'Atelier', 'Démo']);
    expect([thingText('Tablette', 3), thingText('Salle A', 1)]).toEqual(['Tablette (3)', 'Salle A']);
  });
  it('le réglage de la méthode est vide', () => {
    expect(validateBookingsBlock({})).toEqual([]);
    expect([null, [], true, { a: 1 }].map((b) => validateBookingsBlock(b).length)).toEqual([1, 1, 1, 1]);
  });
});

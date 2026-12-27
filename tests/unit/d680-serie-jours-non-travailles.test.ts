/** Série de réunions et jours non travaillés (D-680) : garder la date, passer au jour de travail suivant, ou ne pas créer. */
import { describe, expect, it } from 'vitest';
import type { MeetingRepeat } from '../../src/core/contracts/api/meetings';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { patternDate, seriesDates } from '../../src/core/meetings/recurrence';

const closed = (...ranges: [string, string][]) => createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: ranges.map(([from, to]) => ({ from, to })) });
const weekly = (p: Partial<MeetingRepeat>): MeetingRepeat => ({ unit: 'week', interval: 1, ...p });
const monday8 = closed(['2027-02-08', '2027-02-08']);

describe('dates de la série', () => {
  it('garder la date : rien ne bouge, choix écrit ou non', () => {
    const plain = ['2027-02-01', '2027-02-08', '2027-02-15'];
    expect(seriesDates('2027-02-01', weekly({ count: 3 }), null, monday8)).toEqual(plain);
    expect(seriesDates('2027-02-01', weekly({ count: 3, offDays: 'keep' }), null, monday8)).toEqual(plain);
  });
  it('jour de travail suivant : la réunion glisse, les autres gardent leur jour', () => {
    expect(seriesDates('2027-02-01', weekly({ count: 3, offDays: 'next' }), null, monday8)).toEqual(['2027-02-01', '2027-02-09', '2027-02-15']);
  });
  it('ne pas créer : le nombre demandé est tenu par une date de plus', () => {
    expect(seriesDates('2027-02-01', weekly({ count: 3, offDays: 'skip' }), null, monday8)).toEqual(['2027-02-01', '2027-02-15', '2027-02-22']);
    expect(seriesDates('2027-02-01', weekly({ until: '2027-02-15', offDays: 'skip' }), null, monday8)).toEqual(['2027-02-01', '2027-02-15']);
  });
  it('jamais deux réunions le même jour, ni après la dernière date possible', () => {
    // Fermé du 8 au 15 février : les lundis 8 et 15 arrivent tous deux le mardi 16.
    const long = closed(['2027-02-08', '2027-02-15']);
    expect(seriesDates('2027-02-01', weekly({ count: 3, offDays: 'next' }), null, long)).toEqual(['2027-02-01', '2027-02-16', '2027-02-22']);
    expect(seriesDates('2027-02-01', weekly({ until: '2027-02-08', offDays: 'next' }), null, monday8)).toEqual(['2027-02-01']);
  });
  it('la première date choisie reste, même un jour non travaillé', () => {
    expect(seriesDates('2027-02-08', weekly({ count: 2, offDays: 'next' }), null, monday8)).toEqual(['2027-02-08', '2027-02-15']);
  });
  it('un rythme qui ne tombe que sur des samedis s’arrête ; sans jours de travail lus, aucune date devinée', () => {
    expect(seriesDates('2027-02-06', weekly({ count: 60, offDays: 'skip' }), null, monday8)).toEqual(['2027-02-06']);
    expect(seriesDates('2027-02-01', weekly({ count: 3, offDays: 'next' }))).toEqual(['2027-02-01']);
  });
});

describe('prolonger depuis une réunion reportée', () => {
  it('chaque semaine : la série revient à son jour', () => {
    expect(patternDate('2027-02-09', '2027-02-01', 'week', monday8)).toBe('2027-02-08');
    expect(seriesDates('2027-02-09', weekly({ count: 3 }), '2027-02-01', monday8)).toEqual(['2027-02-09', '2027-02-15', '2027-02-22']);
  });
  it('chaque mois, report passé au mois suivant : aucun mois n’est sauté', () => {
    const cal = closed();
    // 31/01/2027 est un dimanche : la réunion de janvier se tient le lundi 1er février, celle de février le 28 (dimanche), donc le 1er mars.
    expect(seriesDates('2026-12-31', { unit: 'month', interval: 1, count: 4, offDays: 'next' }, null, cal)).toEqual(['2026-12-31', '2027-02-01', '2027-03-01', '2027-03-31']);
    expect(seriesDates('2027-02-01', { unit: 'month', interval: 1, count: 3, offDays: 'next' }, '2026-12-31', cal)).toEqual(['2027-02-01', '2027-03-01', '2027-03-31']);
  });
  it('une réunion déplacée pour une autre raison porte elle-même le nouveau rythme', () => {
    expect(patternDate('2027-02-10', '2027-02-01', 'week', monday8)).toBe('2027-02-10');
    expect(patternDate('2027-02-09', '2027-02-01', 'week', closed())).toBe('2027-02-09');
  });
});

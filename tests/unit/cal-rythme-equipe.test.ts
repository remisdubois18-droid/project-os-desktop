/**
 * CAL-k (D-172, D-136 Q3 et Q8) — rythme de travail de l'équipe daté : `rhythm` est le rythme de base (tout jour d'avant la première date),
 * `rhythms` les rythmes datés ; chaque jour prend le rythme de la dernière période commencée au plus tard ce jour-là. Une personne sans période
 * en vigueur (avant sa première, ou période « comme l'équipe ») suit le rythme de l'équipe **de ce jour-là** ; une personne à périodes propres
 * n'est pas touchée. Dates écrites en dur, aucune horloge. Recompte à la main : le lundi 2031-09-01 est un lundi ; du 2031-09-01 au 2031-09-14,
 * la semaine du 1er (lundi à vendredi) vaut 5, celle du 8 (lundi à jeudi, depuis le lundi 8) vaut 4 : **9** (un seul rythme donnerait 10 ou 8).
 */
import { describe, expect, it } from 'vitest';
import type { WorkcalRhythm } from '../../src/core/contracts/api/workcal';
import { calendarFor, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { addWorkdays, countWorkdays, isWorkday } from '../../src/core/domain/workdays';

const rh = (days: number[]): WorkcalRhythm => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });
const MON_FRI = rh([1, 2, 3, 4, 5]);
const MON_THU = rh([1, 2, 3, 4]);
const MON_WED = rh([1, 2, 3]);
const none = { closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };
const person = (name: string, extra: object = {}) => ({ name, account: null, rhythm: null, rhythms: [], off: [], worked: [], ...extra });
const calendars = (team: object, people: object[] = []): WorkcalCalendars =>
  ({ team: { rhythm: MON_FRI, ...none, ...team }, people, project: null }) as unknown as WorkcalCalendars;
const SPAN = ['2031-09-01', '2031-09-14'] as const;
const CHANGE = [{ from: '2031-09-08', rhythm: MON_THU }];

describe('CAL-k : le rythme de l’équipe change à une date', () => {
  it('lundi-vendredi puis lundi-jeudi le lundi 2031-09-08 : du 2031-09-01 au 2031-09-14, 5 + 4 = 9', () => {
    const c = calendarFor(null, calendars({ rhythms: CHANGE })).calendar;
    expect(countWorkdays(c, '2031-09-01', '2031-09-07')).toBe(5);
    expect(countWorkdays(c, '2031-09-08', '2031-09-14')).toBe(4);
    expect(countWorkdays(c, ...SPAN)).toBe(9);
    expect(isWorkday(c, '2031-09-05')).toBe(true); // vendredi d'avant : le passé garde l'ancien (Q3)
    expect(isWorkday(c, '2031-09-12')).toBe(false); // vendredi d'après
  });
  it('sans `rhythms` (champ absent) ou vide : le rythme de base seul, comme avant', () => {
    expect(countWorkdays(calendarFor(null, calendars({})).calendar, ...SPAN)).toBe(10);
    expect(countWorkdays(calendarFor(null, calendars({ rhythms: [] })).calendar, ...SPAN)).toBe(10);
    expect(countWorkdays(calendarFor(null, calendars({ rhythm: MON_THU })).calendar, ...SPAN)).toBe(8);
  });
  it('équipe jamais réglée (`team` null) : lundi à vendredi', () => {
    const c = calendarFor(null, { team: null, people: [], project: null }).calendar;
    expect(countWorkdays(c, ...SPAN)).toBe(10);
  });
  it('un compte de jours de travail franchit le changement : addWorkdays', () => {
    const c = calendarFor(null, calendars({ rhythms: CHANGE })).calendar;
    // jeudi 4 + 5 jours : ven 5, lun 8, mar 9, mer 10, jeu 11 ; le vendredi 12 n'est plus travaillé
    expect(addWorkdays(c, '2031-09-04', 5)).toBe('2031-09-11');
    expect(addWorkdays(c, '2031-09-04', 6)).toBe('2031-09-15');
  });
  it('rythmes non rangés, début égal (le dernier l’emporte) : le résultat ne dépend pas de l’ordre', () => {
    const later = [{ from: '2031-10-06', rhythm: MON_FRI }, { from: '2031-09-08', rhythm: MON_THU }];
    const c = calendarFor(null, calendars({ rhythms: later })).calendar;
    expect(isWorkday(c, '2031-09-12')).toBe(false);
    expect(isWorkday(c, '2031-10-10')).toBe(true);
    expect(isWorkday(c, '2031-10-03')).toBe(false);
  });
  it('une période `rhythm: null` de l’équipe : lundi à vendredi (même si la base est autre)', () => {
    const c = calendarFor(null, calendars({ rhythm: MON_WED, rhythms: [{ from: '2031-09-08', rhythm: null }] })).calendar;
    expect(isWorkday(c, '2031-09-05')).toBe(false); // vendredi, base lundi-mercredi
    expect(isWorkday(c, '2031-09-12')).toBe(true);
  });
  it('le rythme de base est celui d’avant la première date, même si elle est lointaine', () => {
    const c = calendarFor(null, calendars({ rhythm: MON_WED, rhythms: [{ from: '2040-01-07', rhythm: MON_FRI }] })).calendar;
    expect(isWorkday(c, '2031-09-04')).toBe(false); // jeudi, base lundi-mercredi
    expect(isWorkday(c, '2040-01-10')).toBe(true); // mercredi, après
    expect(isWorkday(c, '2040-01-11')).toBe(true); // jeudi, après : lundi-vendredi
  });
});

describe('CAL-k : les personnes', () => {
  it('une personne « comme l’équipe » (aucune période) suit les deux rythmes', () => {
    const c = calendarFor('Paul', calendars({ rhythms: CHANGE }, [person('Paul')])).calendar;
    expect(countWorkdays(c, ...SPAN)).toBe(9);
  });
  it('une personne à période « comme l’équipe » (`rhythm: null`) suit aussi les deux', () => {
    const r = calendarFor('Paul', calendars({ rhythms: CHANGE }, [person('Paul', { rhythms: [{ from: '2031-01-06', rhythm: null }] })]));
    expect(countWorkdays(r.calendar, ...SPAN)).toBe(9);
    expect(r.originOf('2031-09-12')).toBe('team');
    expect(r.origin).toBe('person');
  });
  it('une personne à périodes propres n’est pas touchée par le changement de l’équipe', () => {
    const own = person('Léa', { rhythms: [{ from: '2031-01-06', rhythm: MON_WED }] });
    const r = calendarFor('Léa', calendars({ rhythms: CHANGE }, [own]));
    expect(countWorkdays(r.calendar, ...SPAN)).toBe(6);
    expect(r.originOf('2031-09-09')).toBe('person');
  });
  it('avant sa première période, la personne suit le rythme de l’équipe de CE jour-là (pas seulement le dernier)', () => {
    // équipe : lundi-vendredi puis lundi-jeudi le 8 ; la personne a son rythme propre (lundi-mercredi) à partir du lundi 15.
    const p = person('Léa', { rhythms: [{ from: '2031-09-15', rhythm: MON_WED }] });
    const r = calendarFor('Léa', calendars({ rhythms: CHANGE }, [p]));
    expect(isWorkday(r.calendar, '2031-09-05')).toBe(true); // vendredi, équipe lundi-vendredi
    expect(isWorkday(r.calendar, '2031-09-12')).toBe(false); // vendredi, équipe lundi-jeudi
    expect(isWorkday(r.calendar, '2031-09-11')).toBe(true); // jeudi, équipe lundi-jeudi
    expect(isWorkday(r.calendar, '2031-09-18')).toBe(false); // jeudi, rythme propre lundi-mercredi
    expect(r.originOf('2031-09-11')).toBe('team');
    expect(r.originOf('2031-09-16')).toBe('person');
  });
  it('un changement de l’équipe qui tombe pendant une période « comme l’équipe » de la personne est suivi ; sa période propre suivante reprend la main', () => {
    const p = person('Léa', { rhythms: [{ from: '2031-09-01', rhythm: null }, { from: '2031-09-22', rhythm: MON_WED }] });
    const r = calendarFor('Léa', calendars({ rhythms: CHANGE }, [p]));
    expect(isWorkday(r.calendar, '2031-09-12')).toBe(false);
    expect(isWorkday(r.calendar, '2031-09-19')).toBe(false); // équipe lundi-jeudi
    expect(isWorkday(r.calendar, '2031-09-25')).toBe(false); // propre lundi-mercredi
    expect(isWorkday(r.calendar, '2031-09-24')).toBe(true);
  });
  it('une absence de la personne et une fermeture de l’équipe valent sous tous les rythmes', () => {
    const p = person('Paul', { off: [{ from: '2031-09-09', to: '2031-09-09', part: 'day' }] });
    const c = calendarFor('Paul', calendars({ rhythms: CHANGE, closed: [{ from: '2031-09-03', to: '2031-09-03', part: 'day' }] }, [p])).calendar;
    expect(countWorkdays(c, ...SPAN)).toBe(7);
  });
  it('projet porté : son équipe (avec ses rythmes datés) sert de base ; la nôtre est ignorée', () => {
    const state = { team: { rhythm: MON_FRI, ...none, rhythms: [] }, people: [], project: { team: { rhythm: MON_FRI, ...none, rhythms: CHANGE }, people: [] } } as unknown as WorkcalCalendars;
    expect(countWorkdays(calendarFor(null, state).calendar, ...SPAN)).toBe(9);
  });
});

describe('CAL-k : rythme de deux semaines de l’équipe, parité de sa propre ancre', () => {
  const twoWeeks: WorkcalRhythm = { weeks: [[{ day: 1, part: 'day' }, { day: 2, part: 'day' }], [{ day: 3, part: 'day' }, { day: 4, part: 'day' }]], anchor: '2031-09-08' };
  it('depuis le lundi 2031-09-08 : lundi-mardi, puis mercredi-jeudi, et ainsi de suite ; avant : lundi-vendredi', () => {
    const c = calendarFor(null, calendars({ rhythms: [{ from: '2031-09-08', rhythm: twoWeeks }] })).calendar;
    const yes = ['2031-09-05', '2031-09-08', '2031-09-09', '2031-09-17', '2031-09-18', '2031-09-22', '2031-09-23'];
    const no = ['2031-09-10', '2031-09-11', '2031-09-12', '2031-09-15', '2031-09-16', '2031-09-19', '2031-09-24'];
    for (const d of yes) expect(isWorkday(c, d), d).toBe(true);
    for (const d of no) expect(isWorkday(c, d), d).toBe(false);
  });
  it('une personne « comme l’équipe » en suit la parité', () => {
    const c = calendarFor('Paul', calendars({ rhythms: [{ from: '2031-09-08', rhythm: twoWeeks }] }, [person('Paul')])).calendar;
    expect(isWorkday(c, '2031-09-17')).toBe(true);
    expect(isWorkday(c, '2031-09-16')).toBe(false);
  });
});

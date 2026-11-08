/**
 * CAL-r (Demande 21, D-164) — calendrier à périodes de rythme : chaque jour compté prend le rythme en vigueur ce jour-là (la dernière période
 * commencée au plus tard ce jour) ; avant la première période, le rythme de base ; un rythme de deux semaines garde la parité de sa propre
 * ancre. Exemple de la fiche : lundi à mercredi depuis le 2031-09-01, lundi à vendredi depuis le lundi 2032-01-05 ; le 1er janvier 2032 est
 * férié. Dates écrites en dur, aucune horloge. Recompte à la main (2031-12-29 est un lundi) :
 *   - du 2031-12-29 au 2032-01-09, périodes : lun 29, mar 30, mer 31 (lundi-mercredi) = 3 ; jeu 1 férié ; ven 2 non travaillé (lundi-mercredi) ;
 *     lun 5 à ven 9 (lundi-vendredi) = 5 ; total **8** ;
 *   - avec le seul rythme lundi-mercredi (l'ancien code, `asOf` du 29) : 3 + (5, 6, 7) = **6** ; avec le seul lundi-vendredi (`asOf` du 5) :
 *     3 + ven 2 + 5 = **9** (le jeudi 1er est férié).
 */
import { describe, expect, it } from 'vitest';
import { calendarFor, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { addWorkdays, countWorkdays, createWorkCalendar, isWorkday, workWeightBetween, workdaysLeft } from '../../src/core/domain/workdays';

const MON_FRI = [1, 2, 3, 4, 5];
const MON_WED = [1, 2, 3];
const holidays = (year: number) => (year === 2032 ? ['2032-01-01'] : []);
const SPAN = ['2031-12-29', '2032-01-09'] as const;

const periodic = (extra: object = {}) =>
  createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2031-09-01', weekdays: MON_WED }, { from: '2032-01-05', weekdays: MON_FRI }], holidays, ...extra });

describe('CAL-r : un compte qui franchit un changement de rythme', () => {
  it('du 2031-12-29 au 2032-01-09 : 8 (6 avec le seul premier rythme, 9 avec le seul second)', () => {
    expect(countWorkdays(periodic(), ...SPAN)).toBe(8);
    expect(countWorkdays(createWorkCalendar({ weekdays: MON_WED, holidays }), ...SPAN)).toBe(6);
    expect(countWorkdays(createWorkCalendar({ weekdays: MON_FRI, holidays }), ...SPAN)).toBe(9);
    expect(workdaysLeft(periodic(), ...SPAN)).toBe(8);
  });
  it('jour par jour : le rythme du jour décide, férié et vendredi 2 comme attendu', () => {
    const c = periodic();
    const expected: Record<string, boolean> = {
      '2031-12-29': true, '2031-12-30': true, '2031-12-31': true, '2032-01-01': false, '2032-01-02': false, '2032-01-03': false, '2032-01-04': false,
      '2032-01-05': true, '2032-01-06': true, '2032-01-07': true, '2032-01-08': true, '2032-01-09': true,
    };
    for (const [d, ok] of Object.entries(expected)) expect(isWorkday(c, d), d).toBe(ok);
  });
  it('addWorkdays franchit le changement : 6 jours après le lundi 29 → jeudi 8 janvier (le seul rythme lundi-mercredi donnerait le 12)', () => {
    expect(addWorkdays(periodic(), '2031-12-29', 5)).toBe('2032-01-07');
    expect(addWorkdays(periodic(), '2031-12-29', 6)).toBe('2032-01-08');
    expect(addWorkdays(createWorkCalendar({ weekdays: MON_WED, holidays }), '2031-12-29', 6)).toBe('2032-01-12');
    expect(addWorkdays(periodic(), '2031-12-29', 0)).toBe('2031-12-29');
  });
  it('workWeightBetween franchit le changement (préalable de CAL-g) : 7,5 (6 avec le premier rythme seul, 8 avec le second seul)', () => {
    const half = { weekdays: MON_FRI, periods: [{ from: '2031-09-01', weekdays: MON_WED }, { from: '2032-01-05', weeks: [[1, 2, 3, 4, { day: 5, part: 'pm' as const }]] }], holidays };
    expect(workWeightBetween(createWorkCalendar(half), ...SPAN)).toBe(7.5);
    expect(workWeightBetween(createWorkCalendar({ weekdays: MON_WED, holidays }), ...SPAN)).toBe(6);
    expect(workWeightBetween(createWorkCalendar({ weeks: [[1, 2, 3, 4, { day: 5, part: 'pm' }]], holidays }), ...SPAN)).toBe(8);
  });
  it('avant la première période : le rythme de base ; fermetures et jours travaillés notés valent sous tous les rythmes', () => {
    const c = periodic({ closed: [{ from: '2032-01-07', to: '2032-01-07' }], worked: ['2032-01-02'] });
    expect(isWorkday(c, '2031-08-08')).toBe(true); // vendredi avant le 2031-09-01 : base lundi-vendredi
    expect(isWorkday(c, '2031-09-05')).toBe(false); // vendredi sous lundi-mercredi
    expect(isWorkday(c, '2032-01-07')).toBe(false); // fermé
    expect(isWorkday(c, '2032-01-02')).toBe(true); // travaillé quand même
    expect(countWorkdays(c, ...SPAN)).toBe(8); // -1 (fermé le 7) +1 (travaillé le 2)
  });
});

describe('CAL-r : rythme de deux semaines, parité de sa propre ancre', () => {
  // Semaine A : lundi seul ; semaine B : mardi seul.
  const two = (anchor: string) => ({ weeks: [[1], [2]], anchor });
  it('chaque période garde l’ancre qu’elle porte (jamais celle de la précédente, ni la parité ISO)', () => {
    const c = createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2031-09-01', ...two('2031-09-01') }, { from: '2031-10-06', ...two('2031-10-06') }] });
    expect(isWorkday(c, '2031-09-01')).toBe(true); // lundi, semaine A
    expect(isWorkday(c, '2031-09-02')).toBe(false);
    expect(isWorkday(c, '2031-09-09')).toBe(true); // mardi, semaine B
    expect(isWorkday(c, '2031-09-08')).toBe(false);
    expect(isWorkday(c, '2031-10-06')).toBe(true); // nouvelle ancre : lundi 6, semaine A (avec l'ancre du 1er septembre ce serait la semaine B)
    expect(isWorkday(c, '2031-10-07')).toBe(false);
    expect(isWorkday(c, '2031-10-14')).toBe(true);
  });
  it('un rythme de deux semaines en base garde son ancre sous une période d’une semaine, avant et après', () => {
    const c = createWorkCalendar({ ...two('2031-09-01'), periods: [{ from: '2031-09-15', weekdays: MON_WED }, { from: '2031-10-27', ...two('2031-10-27') }] });
    expect(isWorkday(c, '2031-09-09')).toBe(true); // base, semaine B (mardi)
    expect(isWorkday(c, '2031-09-16')).toBe(true); // mardi sous lundi-mercredi
    expect(isWorkday(c, '2031-09-19')).toBe(false);
    expect(isWorkday(c, '2031-10-27')).toBe(true);
  });
});

describe('CAL-r : périodes non rangées, en double, avant 2000 ; un rythme seul', () => {
  it('l’ordre de la liste ne change rien', () => {
    const forward = periodic();
    const backward = createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2032-01-05', weekdays: MON_FRI }, { from: '2031-09-01', weekdays: MON_WED }], holidays });
    expect(countWorkdays(backward, ...SPAN)).toBe(8);
    expect(countWorkdays(backward, '2031-01-01', '2032-12-31')).toBe(countWorkdays(forward, '2031-01-01', '2032-12-31'));
    expect(backward.periods.map((p) => p.from)).toEqual([...backward.periods.map((p) => p.from)].sort((a, b) => a - b));
  });
  it('deux périodes au même début : la dernière de la liste l’emporte, sans erreur', () => {
    const c = createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2031-09-01', weekdays: MON_WED }, { from: '2031-09-01', weekdays: [4] }] });
    expect(c.periods).toHaveLength(1);
    expect(isWorkday(c, '2031-09-04')).toBe(true);
    expect(isWorkday(c, '2031-09-01')).toBe(false);
  });
  it('une période commencée avant 2000 vaut dès le début du calendrier', () => {
    const c = createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '1999-06-07', weekdays: MON_WED }] });
    expect(isWorkday(c, '2000-01-03')).toBe(true); // lundi
    expect(isWorkday(c, '2000-01-06')).toBe(false); // jeudi : lundi-mercredi déjà en vigueur
    expect(isWorkday(c, '2031-09-04')).toBe(false);
  });
  it('un rythme seul = une seule période : aucun changement par rapport au rythme de base', () => {
    const alone = createWorkCalendar({ weekdays: [1, 3], periods: [{ from: '2000-01-01', weekdays: MON_FRI }] });
    const base = createWorkCalendar({ weekdays: MON_FRI });
    expect(countWorkdays(alone, '2000-01-01', '2040-12-31')).toBe(countWorkdays(base, '2000-01-01', '2040-12-31'));
    const none = createWorkCalendar({ weekdays: MON_FRI, periods: [] });
    expect(none.periods).toEqual([]);
    expect(countWorkdays(none, '2000-01-01', '2040-12-31')).toBe(countWorkdays(base, '2000-01-01', '2040-12-31'));
  });
  it('période invalide : début impossible, rythme vide, ancre qui n’est pas un lundi refusés', () => {
    expect(() => createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2031-02-30', weekdays: MON_WED }] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2031-09-01', weeks: [[]] }] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2031-09-01', weeks: [[1], [2]], anchor: '2031-09-02' }] })).toThrow(RangeError);
    expect(() => createWorkCalendar({ weekdays: MON_FRI, periods: [{ from: '2031-09-01' }] })).toThrow(RangeError);
  });
});

describe('CAL-r : calendarFor met toutes les périodes de la personne dans le calendrier', () => {
  const day = (d: number) => ({ day: d, part: 'day' as const });
  const rh = (days: number[]) => ({ weeks: [days.map(day)], anchor: null });
  const empty = { team: null, people: [], project: null } satisfies WorkcalCalendars;
  const marie = { name: 'Marie', rhythm: null, off: [], worked: [], rhythms: [{ from: '2031-09-01', rhythm: rh(MON_WED) }, { from: '2032-01-05', rhythm: rh(MON_FRI) }] };
  it('le même calendrier sert à tout compte, quel que soit `asOf` : 8 du 2031-12-29 au 2032-01-09 (férié par défaut le 1er janvier)', () => {
    for (const asOf of [undefined, '2031-12-29', '2032-01-05', '2040-01-01']) {
      const r = calendarFor('Marie', { ...empty, people: [marie] }, asOf === undefined ? {} : { asOf });
      expect(countWorkdays(r.calendar, ...SPAN), String(asOf)).toBe(8);
    }
  });
  it('sans période, le rythme unique `rhythm` sert encore (compatibilité) ; avec au moins une période il n’est jamais lu', () => {
    const solo = { name: 'Solo', rhythm: rh([1]), off: [], worked: [] };
    expect(isWorkday(calendarFor('Solo', { ...empty, people: [solo] }).calendar, '2031-09-02')).toBe(false);
    const stale = { ...solo, rhythms: [{ from: '2031-09-01', rhythm: rh(MON_WED) }] };
    const c = calendarFor('Solo', { ...empty, people: [stale] }).calendar;
    expect(isWorkday(c, '2031-08-01')).toBe(true); // avant la période : le départ, pas le lundi seul de `rhythm`
    expect(isWorkday(c, '2031-09-03')).toBe(true);
  });
});

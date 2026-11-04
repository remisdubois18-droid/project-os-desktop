/**
 * CAL-b (D-136 Q7, D-142) : liste des jours fériés de métropole, case Alsace-Moselle, retrait pour une année. La liste légale est
 * [H] : connaissance du Code du travail (L3133-1, L3134-13) non relue à la source ; le propriétaire la confirme avant toute
 * livraison. Dates écrites en dur, aucune horloge.
 */
import { describe, expect, it } from 'vitest';
import { easterSunday, frenchHolidays, holidayDates, HOLIDAYS_ARE_HYPOTHESIS } from '../../src/core/domain/public-holidays';
import { countWorkdays, createWorkCalendar, isWorkday, workdaysLeft } from '../../src/core/domain/workdays';

const MON_FRI = [1, 2, 3, 4, 5];
const dateOf = (year: number, key: string, alsace = false) => frenchHolidays(year, { alsaceMoselle: alsace }).find((h) => h.key === key)?.date;

describe('CAL-b : fériés de métropole (L3133-1) [H]', () => {
  it('la liste est confirmée par le propriétaire (D-143) : elle n’est plus marquée hypothèse', () => {
    expect(HOLIDAYS_ARE_HYPOTHESIS).toBe(false);
  });
  it('2026 : onze fériés, rangés par date, avec leur clé stable', () => {
    const list = frenchHolidays(2026);
    expect(list.map((h) => [h.key, h.date])).toEqual([
      ['jour-de-l-an', '2026-01-01'],
      ['lundi-de-paques', '2026-04-06'],
      ['fete-du-travail', '2026-05-01'],
      ['victoire-1945', '2026-05-08'],
      ['ascension', '2026-05-14'],
      ['lundi-de-pentecote', '2026-05-25'],
      ['fete-nationale', '2026-07-14'],
      ['assomption', '2026-08-15'],
      ['toussaint', '2026-11-01'],
      ['armistice-1918', '2026-11-11'],
      ['noel', '2026-12-25'],
    ]);
  });
  it('Ascension, lundi de Pâques et lundi de Pentecôte suivent Pâques (+39, +1, +50 jours)', () => {
    for (const [year, easter] of [[2026, '2026-04-05'], [2027, '2027-03-28'], [2038, '2038-04-25']] as const) {
      expect(easterSunday(year)).toBe(easter);
    }
    expect(dateOf(2027, 'ascension')).toBe('2027-05-06');
    expect(dateOf(2027, 'lundi-de-paques')).toBe('2027-03-29');
    expect(dateOf(2027, 'lundi-de-pentecote')).toBe('2027-05-17');
    expect(dateOf(2038, 'ascension')).toBe('2038-06-03');
  });
  it('coïncidences : l’Ascension tombe le 1er mai en 2008 et le 8 mai en 2059, 2070, 2081, 2092 : rangées par date, sans doublon de jour', () => {
    expect(dateOf(2008, 'ascension')).toBe('2008-05-01');
    for (const y of [2059, 2070, 2081, 2092]) expect(dateOf(y, 'ascension')).toBe(`${y}-05-08`);
    for (const y of [2008, 2059, 2070, 2081, 2092]) {
      const entries = frenchHolidays(y);
      expect(entries).toHaveLength(11);
      const dates = holidayDates(y);
      expect(dates).toHaveLength(10);
      expect(new Set(dates).size).toBe(10);
      expect([...dates].sort()).toEqual(dates);
      expect(entries.map((e) => e.date)).toEqual([...entries.map((e) => e.date)].sort());
    }
  });
  it('Alsace-Moselle (L3134-13) : Vendredi saint et 26 décembre, seulement si la case est cochée', () => {
    expect(frenchHolidays(2026).map((h) => h.key)).not.toContain('vendredi-saint');
    expect(dateOf(2026, 'vendredi-saint', true)).toBe('2026-04-03');
    expect(dateOf(2026, 'saint-etienne', true)).toBe('2026-12-26');
    expect(frenchHolidays(2026, { alsaceMoselle: true })).toHaveLength(13);
    expect(holidayDates(2026, { alsaceMoselle: true })).toContain('2026-12-26');
    expect(holidayDates(2026)).not.toContain('2026-12-26');
  });
  it('un férié se retire pour une année (lundi de Pentecôte travaillé) sans toucher les autres années', () => {
    expect(holidayDates(2026, { removed: ['lundi-de-pentecote'] })).not.toContain('2026-05-25');
    expect(holidayDates(2026, { removed: ['lundi-de-pentecote'] })).toHaveLength(10);
    expect(holidayDates(2027)).toContain('2027-05-17');
  });
  it('une clé inconnue à retirer est refusée ; une année hors 2000 à 2999 n’a aucun férié', () => {
    expect(() => holidayDates(2026, { removed: ['inconnu'] })).toThrow(RangeError);
    expect(frenchHolidays(1999)).toEqual([]);
    expect(frenchHolidays(3000)).toEqual([]);
    expect(holidayDates(1999)).toEqual([]);
  });
});

describe('CAL-b : fériés dans le compte des jours', () => {
  const holidays = (year: number, removed: readonly string[] = []) => holidayDates(year, { removed });
  const cal = createWorkCalendar({ weekdays: MON_FRI, holidays });
  it('Ascension 2027 : échéance le lundi 10 mai, « 3 jours » : le mercredi 5 compte 3 (le jeudi 6 est férié) ; sans le férié, le jeudi 6', () => {
    expect(isWorkday(cal, '2027-05-06')).toBe(false);
    expect(workdaysLeft(cal, '2027-05-05', '2027-05-10')).toBe(3);
    expect(workdaysLeft(cal, '2027-05-04', '2027-05-10')).toBe(4);
    const without = createWorkCalendar({ weekdays: MON_FRI, holidays: (y) => holidays(y, ['ascension']) });
    expect(workdaysLeft(without, '2027-05-05', '2027-05-10')).toBe(4);
    expect(workdaysLeft(without, '2027-05-06', '2027-05-10')).toBe(3);
  });
  it('un jour « travaillé quand même » l’emporte sur un férié ; une fermeture et un férié le même jour ne comptent qu’une fois', () => {
    const c = createWorkCalendar({ weekdays: MON_FRI, holidays, worked: ['2026-12-25'], closed: [{ from: '2026-05-14', to: '2026-05-15' }] });
    expect(isWorkday(c, '2026-12-25')).toBe(true);
    expect(countWorkdays(c, '2026-05-11', '2026-05-15')).toBe(3);
  });
  it('hors 2000 à 2999 aucun calcul de férié ne plante : les dates restent refusées par le domaine', () => {
    expect(() => isWorkday(cal, '1999-12-25')).toThrow(RangeError);
  });
});

/** T8a — règles pures des semaines du Calendrier : aucune dépendance au jour courant ni à l'heure. */
import { describe, expect, it } from 'vitest';
import { dayLongName, daysInMonth, firstOfMonth, monthOf, shiftMonths, shiftWeeks, weekOf, weekTitle, weekdayIndex } from '../../src/core/domain/calendar-weeks';

describe('weekOf', () => {
  it('rend le lundi de la semaine pour chacun des sept jours, dimanche compris', () => {
    // Semaine du lundi 2 au dimanche 8 novembre 2026.
    for (let d = 2; d <= 8; d++) {
      const w = weekOf(`2026-11-0${d}`);
      expect(w.monday).toBe('2026-11-02');
      expect(w.sunday).toBe('2026-11-08');
      expect(w.days).toHaveLength(7);
    }
    expect(weekdayIndex('2026-11-02')).toBe(0);
    expect(weekdayIndex('2026-11-08')).toBe(6);
  });
  it('une semaine à cheval sur deux mois et sur deux années', () => {
    expect(weekOf('2026-11-01').days).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01']);
    expect(weekOf('2026-01-01').days[0]).toBe('2025-12-29');
    expect(weekOf('2026-01-01').sunday).toBe('2026-01-04');
  });
  it('le 29 février d’une année bissextile', () => {
    const w = weekOf('2028-02-29');
    expect(w.days).toContain('2028-02-29');
    expect(w.monday).toBe('2028-02-28');
    expect(w.sunday).toBe('2028-03-05');
    expect(weekOf('2027-03-01').days).not.toContain('2027-02-29');
  });
  it('les semaines des deux changements d’heure comptent sept jours distincts dans l’ordre', () => {
    for (const day of ['2026-03-29', '2026-10-25', '2027-03-28', '2027-10-31']) {
      const w = weekOf(day);
      expect(new Set(w.days).size).toBe(7);
      expect([...w.days].sort()).toEqual(w.days);
      expect(w.days).toContain(day);
      for (let k = 1; k < 7; k++) expect(Date.parse(`${w.days[k]}T00:00:00Z`) - Date.parse(`${w.days[k - 1]}T00:00:00Z`)).toBe(86_400_000);
    }
  });
  it('est idempotente', () => {
    for (const d of ['2026-11-05', '2026-03-29', '2028-02-29', '2025-12-31']) expect(weekOf(weekOf(d).monday)).toEqual(weekOf(d));
  });
  it('rejette une date invalide', () => {
    expect(() => weekOf('2026-13-01')).toThrow();
  });
});

describe('décalages', () => {
  it('une semaine plus loin garde le jour de la semaine', () => {
    expect(shiftWeeks('2026-11-05', 1)).toBe('2026-11-12');
    expect(shiftWeeks('2026-11-05', -1)).toBe('2026-10-29');
    expect(shiftWeeks('2026-12-31', 1)).toBe('2027-01-07');
  });
  it('un mois depuis le 31 janvier se replie sur le dernier jour du mois, jamais un saut de mois', () => {
    expect(shiftMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(shiftMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(shiftMonths('2026-03-31', 1)).toBe('2026-04-30');
    expect(shiftMonths('2026-05-31', -1)).toBe('2026-04-30');
    expect(shiftMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(shiftMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(shiftMonths('2026-01-15', 13)).toBe('2027-02-15');
  });
  it('compte les jours des mois', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 11)).toBe(30);
  });
  it('mois et premier jour du mois', () => {
    expect(monthOf('2026-11-05')).toEqual({ y: 2026, m: 10 });
    expect(firstOfMonth(2026, 10)).toBe('2026-11-01');
  });
});

describe('intitulés', () => {
  it('un mois, deux mois, deux années', () => {
    expect(weekTitle('2026-11-05')).toBe('Semaine du 2 au 8 novembre 2026');
    expect(weekTitle('2026-11-01')).toBe('Semaine du 26 octobre au 1er novembre 2026');
    expect(weekTitle('2026-11-02')).toBe('Semaine du 2 au 8 novembre 2026');
    expect(weekTitle('2026-10-30')).toBe('Semaine du 26 octobre au 1er novembre 2026');
    expect(weekTitle('2026-01-01')).toBe('Semaine du 29 décembre 2025 au 4 janvier 2026');
    expect(weekTitle('2026-03-31')).toBe('Semaine du 30 mars au 5 avril 2026');
  });
  it('nom long d’un jour', () => {
    expect(dayLongName('2026-11-05')).toBe('jeudi 5 novembre');
    expect(dayLongName('2026-11-01')).toBe('dimanche 1er novembre');
  });
  it('ne lit ni l’heure ni le jour courant', async () => {
    const { readFileSync } = await import('node:fs');
    const text = readFileSync('src/core/domain/calendar-weeks.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(text).not.toMatch(/new Date\(|Date\.now|Math\.random/);
  });
});

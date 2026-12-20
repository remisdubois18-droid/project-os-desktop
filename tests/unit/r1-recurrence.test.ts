/**
 * Chantier R1 (D-478) — calcul des dates des séances d'une réunion qui se répète : dates civiles seulement (aucun fuseau), mois
 * courts, « le dernier mardi », bornes et refus dits en clair, mots du rythme.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { rhythmLabel, seriesDates, seriesProblem, seriesSentence, sessionDate, SERIES_MAX_SESSIONS, untilFromCount, weekdayIndex, weekdayRank } from '../../src/core/meetings/recurrence';

const zoneBefore = process.env.TZ;
afterEach(() => {
  if (zoneBefore === undefined) delete process.env.TZ;
  else process.env.TZ = zoneBefore;
});

describe('dates des séances', () => {
  it('chaque semaine et toutes les deux semaines, à travers les deux changements d’heure, dans plusieurs fuseaux', () => {
    for (const tz of ['Europe/Paris', 'America/New_York', 'Pacific/Auckland', 'UTC']) {
      process.env.TZ = tz;
      expect(seriesDates('2026-03-24', 'weekly', '2026-04-07')).toEqual(['2026-03-24', '2026-03-31', '2026-04-07']);
      expect(seriesDates('2026-10-20', 'weekly', '2026-11-03')).toEqual(['2026-10-20', '2026-10-27', '2026-11-03']);
      expect(seriesDates('2026-10-13', 'biweekly', '2026-11-24')).toEqual(['2026-10-13', '2026-10-27', '2026-11-10', '2026-11-24']);
    }
  });

  it('chaque mois à la même date : le dernier jour d’un mois plus court, années bissextiles comprises', () => {
    expect(seriesDates('2027-01-31', 'monthly_day', '2027-06-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
    expect(sessionDate('2028-01-30', 'monthly_day', 1)).toBe('2028-02-29');
    expect(sessionDate('2026-12-15', 'monthly_day', 1)).toBe('2027-01-15');
    expect(sessionDate('2026-11-15', 'monthly_day', 14)).toBe('2028-01-15');
  });

  it('chaque mois le même jour de la semaine : 1er au 4e, ou le dernier', () => {
    // Mardi 6 janvier 2026 : 1er mardi.
    expect(weekdayIndex('2026-01-06')).toBe(1);
    expect(weekdayRank('2026-01-06')).toBe(1);
    expect(seriesDates('2026-01-06', 'monthly_weekday', '2026-04-30')).toEqual(['2026-01-06', '2026-02-03', '2026-03-03', '2026-04-07']);
    // Jeudi 15 janvier 2026 : 3e jeudi.
    expect(seriesDates('2026-01-15', 'monthly_weekday', '2026-03-31')).toEqual(['2026-01-15', '2026-02-19', '2026-03-19']);
    // Vendredi 30 janvier 2026, dans la dernière semaine : le dernier vendredi.
    expect(weekdayRank('2026-01-30')).toBe(-1);
    expect(seriesDates('2026-01-30', 'monthly_weekday', '2026-05-31')).toEqual(['2026-01-30', '2026-02-27', '2026-03-27', '2026-04-24', '2026-05-29']);
  });

  it('nombre de séances → dernière date ; bornes', () => {
    expect(untilFromCount('2026-10-13', 'weekly', 10)).toBe('2026-12-15');
    expect(seriesDates('2026-10-13', 'weekly', untilFromCount('2026-10-13', 'weekly', 10))).toHaveLength(10);
    expect(seriesDates('2026-10-13', 'weekly', '2026-10-12')).toEqual([]);
    expect(seriesDates('2026-01-05', 'weekly', '2030-01-01')).toHaveLength(SERIES_MAX_SESSIONS + 1);
  });
});

describe('refus et mots', () => {
  it('refus dits en clair', () => {
    expect(seriesProblem('2026-10-13', 'weekly', '2026-10-20')).toBeNull();
    expect(seriesProblem('2026-10-13', 'weekly', '2026-10-13')).toContain('au moins deux');
    expect(seriesProblem('2026-10-13', 'weekly', '2026-10-01')).toContain('après la première');
    expect(seriesProblem('2026-10-13', 'weekly', '2028-10-01')).toContain(`au plus ${SERIES_MAX_SESSIONS}`);
    expect(seriesProblem('', 'weekly', '2026-10-20')).toContain('première séance');
  });

  it('rythme en mots simples', () => {
    expect(rhythmLabel('weekly', '2026-10-13')).toBe('chaque mardi');
    expect(rhythmLabel('biweekly', '2026-10-13')).toBe('un mardi sur deux');
    expect(rhythmLabel('monthly_day', '2026-10-01')).toBe('chaque mois, le 1er');
    expect(rhythmLabel('monthly_day', '2026-10-31')).toBe('chaque mois, le 31 (ou le dernier jour du mois)');
    expect(rhythmLabel('monthly_weekday', '2026-10-13')).toBe('chaque mois, le 2e mardi');
    expect(rhythmLabel('monthly_weekday', '2026-10-27')).toBe('chaque mois, le dernier mardi');
    expect(seriesSentence(['2026-01-06', '2026-03-10'])).toBe('2 séances, du mardi 6 janvier 2026 au mardi 10 mars 2026.');
  });
});

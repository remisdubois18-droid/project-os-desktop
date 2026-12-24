/**
 * T11b (UC-16, UC-37) — dates d'une échéance qui se répète : règles pures. Dates fixes, « aujourd'hui » injecté, aucun essai qui dépende
 * du jour de la semaine ou de la date du poste.
 */
import { describe, expect, it } from 'vitest';
import { advanceDates, dayOfMonth, firstOnOrAfter, nextOccurrence, validateRule, type RepeatRule } from '../../src/core/domain/automation-dates';

const rule = (unit: RepeatRule['unit'], every: number, anchorDay = 1): RepeatRule => ({ unit, every, anchorDay });

describe('T11b : suite de dates', () => {
  it('jours et semaines : dates civiles, à travers les mois et les années', () => {
    expect(nextOccurrence(rule('day', 10), '2026-03-25')).toBe('2026-04-04');
    expect(nextOccurrence(rule('week', 2), '2026-12-28')).toBe('2027-01-11');
    expect(nextOccurrence(rule('day', 1), '2028-02-28')).toBe('2028-02-29');
    expect(nextOccurrence(rule('day', 1), '2027-02-28')).toBe('2027-03-01');
  });

  it('mois : le jour d’ancrage est gardé (31 janvier → 28 février → 31 mars ; année bissextile → 29 février)', () => {
    const r = rule('month', 1, 31);
    expect(nextOccurrence(r, '2027-01-31')).toBe('2027-02-28');
    expect(nextOccurrence(r, '2027-02-28')).toBe('2027-03-31');
    expect(nextOccurrence(r, '2028-01-31')).toBe('2028-02-29');
    expect(nextOccurrence(r, '2028-02-29')).toBe('2028-03-31');
    expect(nextOccurrence(rule('month', 3, 30), '2026-11-30')).toBe('2027-02-28');
    expect(nextOccurrence(rule('month', 12, 29), '2027-02-28')).toBe('2028-02-29');
    expect(nextOccurrence(rule('month', 1, 15), '2026-12-15')).toBe('2027-01-15');
  });

  it('une date invalide ne donne rien', () => {
    expect(nextOccurrence(rule('day', 1), '2026-02-31')).toBeNull();
    expect(nextOccurrence(rule('day', 1), 'demain')).toBeNull();
    expect(firstOnOrAfter(rule('day', 1), '2026-13-01', '2026-01-01')).toBeNull();
  });

  it('première date à venir : on saute les périodes passées', () => {
    expect(firstOnOrAfter(rule('week', 1), '2026-01-05', '2026-01-20')).toBe('2026-01-26');
    expect(firstOnOrAfter(rule('week', 1), '2026-01-05', '2026-01-19')).toBe('2026-01-19');
    expect(firstOnOrAfter(rule('month', 1, 31), '2026-01-31', '2026-03-01')).toBe('2026-03-31');
    expect(firstOnOrAfter(rule('day', 7), '2026-01-05', '2026-01-04')).toBe('2026-01-05');
  });

  it('cocher à l’heure : l’échéance suivante part de l’ancienne échéance, rien n’est sauté', () => {
    expect(advanceDates(rule('month', 1, 5), '2026-11-05', null, '2026-11-05')).toEqual({ due: '2026-12-05', start: null, skipped: 0 });
    // Coché en avance : la date suivante reste celle de la cadence.
    expect(advanceDates(rule('month', 1, 5), '2026-11-05', null, '2026-10-20')).toEqual({ due: '2026-12-05', start: null, skipped: 0 });
  });

  it('en retard de plusieurs périodes : saut jusqu’à la première date qui n’est pas passée, et le nombre de périodes sautées est dit', () => {
    expect(advanceDates(rule('month', 1, 5), '2026-06-05', null, '2026-11-20')).toEqual({ due: '2026-12-05', start: null, skipped: 5 });
    expect(advanceDates(rule('week', 1, 1), '2026-01-05', null, '2026-01-19')).toEqual({ due: '2026-01-19', start: null, skipped: 1 });
    // Le jour même d'une date de la cadence compte comme « à venir ».
    expect(advanceDates(rule('day', 3, 1), '2026-01-01', null, '2026-01-07')).toEqual({ due: '2026-01-07', start: null, skipped: 1 });
  });

  it('le début garde le même écart avec l’échéance', () => {
    expect(advanceDates(rule('month', 1, 15), '2026-11-15', '2026-11-10', '2026-11-15')).toEqual({ due: '2026-12-15', start: '2026-12-10', skipped: 0 });
    expect(advanceDates(rule('week', 1, 1), '2026-01-05', '2025-12-29', '2026-01-19')).toEqual({ due: '2026-01-19', start: '2026-01-12', skipped: 1 });
  });

  it('échéance vide ou invalide, ou jour invalide : aucune répétition', () => {
    expect(advanceDates(rule('day', 1), null, null, '2026-01-01')).toBeNull();
    expect(advanceDates(rule('day', 1), '2026-02-30', null, '2026-01-01')).toBeNull();
    expect(advanceDates(rule('day', 1), '2026-01-01', null, 'x')).toBeNull();
  });

  it('règle : bornes, clés inconnues, idempotence', () => {
    expect(validateRule({ unit: 'month', every: 1, anchorDay: 31 })).toEqual({ ok: true, value: { unit: 'month', every: 1, anchorDay: 31 } });
    for (const bad of [
      { unit: 'century', every: 1, anchorDay: 1 },
      { unit: 'day', every: 0, anchorDay: 1 },
      { unit: 'day', every: 366, anchorDay: 1 },
      { unit: 'day', every: 1.5, anchorDay: 1 },
      { unit: 'day', every: 1, anchorDay: 0 },
      { unit: 'day', every: 1, anchorDay: 32 },
      { unit: 'day', every: 1, anchorDay: 1, extra: true },
      { unit: 'day', every: 1 },
      null,
      [],
      'x',
    ]) expect(validateRule(bad).ok, JSON.stringify(bad)).toBe(false);
    const once = validateRule({ unit: 'week', every: 2, anchorDay: 9 });
    expect(once.ok && validateRule(once.value)).toEqual(once);
    expect(dayOfMonth('2026-11-09')).toBe(9);
    expect(dayOfMonth(null)).toBeNull();
  });

  it('limites : 365 jours d’un coup, et un très long retard ne boucle pas', () => {
    expect(nextOccurrence(rule('day', 365), '2026-01-01')).toBe('2027-01-01');
    expect(advanceDates(rule('day', 1, 1), '2020-01-01', null, '2026-06-15')).toEqual({ due: '2026-06-15', start: null, skipped: 2356 });
  });
});

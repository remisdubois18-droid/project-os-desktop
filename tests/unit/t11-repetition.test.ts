/**
 * T11c (UC-16, UC-37) — cartes qui se répètent à l'ouverture : règle de rattrapage pure. Dates fixes, « aujourd'hui » injecté, aucun essai qui dépende
 * du jour de la semaine ou de la date du poste.
 */
import { describe, expect, it } from 'vitest';
import { isOnSequence, lastIndexOnOrBefore, occurrenceAt } from '../../src/core/domain/automation-dates';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { dueOfOccurrence, isOccurrenceOf, planOpening, readRepeat, sequenceOf, validateRepeat, type CardRepeatRule } from '../../src/core/domain/automation-repeat';

const weekly = (firstOn = '2026-11-02'): CardRepeatRule => ({ unit: 'week', every: 1, firstOn, dueOffset: null });
const monthly = (firstOn: string, every = 1): CardRepeatRule => ({ unit: 'month', every, firstOn, dueOffset: 0 });

describe('T11c : suite de dates indexée', () => {
  const seq = sequenceOf(monthly('2026-01-31'));
  it('rang, dernier rang avant un jour, appartenance à la suite (le 31 est gardé)', () => {
    expect([0, 1, 2, 3].map((k) => occurrenceAt(seq, '2026-01-31', k))).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(lastIndexOnOrBefore(seq, '2026-01-31', '2026-03-30')).toBe(1);
    expect(lastIndexOnOrBefore(seq, '2026-01-31', '2026-03-31')).toBe(2);
    expect(lastIndexOnOrBefore(seq, '2026-01-31', '2026-01-30')).toBe(-1);
    expect(isOnSequence(seq, '2026-01-31', '2026-02-28')).toBe(true);
    expect(isOnSequence(seq, '2026-01-31', '2026-02-27')).toBe(false);
    expect(lastIndexOnOrBefore(seq, 'x', '2026-03-31')).toBe(-1);
  });
});

describe('T11c : ce que fait l’ouverture', () => {
  it('rien n’est dû avant la première date, ni quand tout est fait', () => {
    expect(planOpening(weekly('2026-11-09'), null, '2026-11-08')).toEqual({ due: null, missed: [], older: 0 });
    expect(planOpening(weekly('2026-11-02'), '2026-11-16', '2026-11-20')).toEqual({ due: null, missed: [], older: 0 });
    expect(planOpening(weekly('2026-11-02'), '2026-11-16', '2026-11-16')).toEqual({ due: null, missed: [], older: 0 });
  });

  it('une date venue : la carte de cette date (la première date comprise, le jour même compris)', () => {
    expect(planOpening(weekly('2026-11-02'), null, '2026-11-02')).toEqual({ due: '2026-11-02', missed: [], older: 0 });
    expect(planOpening(weekly('2026-11-02'), null, '2026-11-05')).toEqual({ due: '2026-11-02', missed: [], older: 0 });
    expect(planOpening(weekly('2026-11-02'), '2026-11-02', '2026-11-09')).toEqual({ due: '2026-11-09', missed: [], older: 0 });
  });

  it('plusieurs manquées : UNE seule carte (la plus récente), les autres dates sont listées pour « Créer aussi les cartes manquées »', () => {
    // Fait jusqu'au 26 octobre ; ouverture le 18 novembre : 2, 9 et 16 novembre sont venues.
    expect(planOpening(weekly('2026-10-05'), '2026-10-26', '2026-11-18')).toEqual({ due: '2026-11-16', missed: ['2026-11-02', '2026-11-09'], older: 0 });
    // Première ouverture, première date très ancienne : la plus récente seulement ; 10 manquées listées au plus, les autres comptées.
    const p = planOpening(weekly('2026-01-05'), null, '2026-11-18');
    expect(p.due).toBe('2026-11-16');
    expect(p.missed).toHaveLength(10);
    expect(p.missed[9]).toBe('2026-11-09');
    expect(p.missed[0]).toBe('2026-09-07');
    expect(p.older).toBe(46 - 1 - 10);
  });

  it('jour d’ancrage : le 31 de chaque mois donne le 28 puis le 31', () => {
    expect(planOpening(monthly('2026-01-31'), '2026-01-31', '2026-03-31')).toEqual({ due: '2026-03-31', missed: ['2026-02-28'], older: 0 });
  });

  it('la dernière date faite peut ne pas être sur la cadence (cadence changée depuis) : on part de la première date de la cadence après elle', () => {
    expect(planOpening(weekly('2026-11-02'), '2026-11-04', '2026-11-18')).toEqual({ due: '2026-11-16', missed: ['2026-11-09'], older: 0 });
    expect(planOpening(weekly('2026-11-02'), '2026-01-01', '2026-11-04')).toEqual({ due: '2026-11-02', missed: [], older: 0 });
  });

  it('dates invalides : rien (jamais d’exception, jamais de boucle)', () => {
    expect(planOpening(weekly(), null, 'demain')).toEqual({ due: null, missed: [], older: 0 });
    expect(planOpening({ ...weekly(), firstOn: '2026-02-31' }, null, '2026-11-18')).toEqual({ due: null, missed: [], older: 0 });
    expect(planOpening(weekly(), 'x', '2026-11-18').due).toBe('2026-11-16');
  });

  it('une seule date par ouverture est créée, quelle que soit la longueur de l’absence (jamais d’inondation) : au plus 1 + 10 avec le bouton', () => {
    const p = planOpening({ unit: 'day', every: 1, firstOn: '2020-01-01', dueOffset: null }, null, '2026-11-18');
    expect(p.due).toBe('2026-11-18');
    expect(1 + p.missed.length).toBeLessThanOrEqual(11);
    expect(p.older).toBeGreaterThan(2000);
  });
});

describe('T11c : règle, échéance de la carte créée, idempotence', () => {
  it('validation : bornes, clés inconnues, date civile valide, échéance de 0 à 365 ou aucune', () => {
    const ok = { unit: 'month', every: 1, firstOn: '2026-11-02', dueOffset: 3 };
    expect(validateRepeat(ok)).toEqual({ ok: true, value: ok });
    for (const bad of [
      { ...ok, firstOn: '2026-02-31' },
      { ...ok, firstOn: '02/11/2026' },
      { ...ok, unit: 'weekdays' },
      { ...ok, every: 0 },
      { ...ok, every: 366 },
      { ...ok, dueOffset: -1 },
      { ...ok, dueOffset: 366 },
      { ...ok, dueOffset: 1.5 },
      { ...ok, dueOffset: '3' },
      { ...ok, script: 'x' },
      { unit: 'month', every: 1, firstOn: '2026-11-02' },
      null,
      [],
      'x',
    ]) expect(validateRepeat(bad).ok, JSON.stringify(bad)).toBe(false);
    expect(validateRepeat({ ...ok, dueOffset: null }).ok).toBe(true);
    const once = validateRepeat(ok);
    expect(once.ok && validateRepeat(once.value)).toEqual(once);
    expect(readRepeat('month', 1, '2026-11-02', null)?.dueOffset).toBeNull();
    expect(readRepeat('weekdays', 1, '2026-11-02', null)).toBeNull();
  });
  it('échéance de la carte créée : aucune, le jour même, ou N jours après la date de la carte', () => {
    // CAL-f : N jours de travail après la date (lundi à vendredi, sans férié), la date exclue ; l'issue dit d'où viennent les jours.
    const days = () => ({ ok: true as const, calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] }), origin: 'jours de l’équipe' });
    expect(dueOfOccurrence({ dueOffset: null }, '2026-11-16', null, days)).toBeNull();
    expect(dueOfOccurrence({ dueOffset: 0 }, '2026-11-16', null, days)).toEqual({ due: '2026-11-16', origin: 'jours de l’équipe', nonWorkday: false });
    expect(dueOfOccurrence({ dueOffset: 14 }, '2026-11-25', null, days)).toEqual({ due: '2026-12-15', origin: 'jours de l’équipe', nonWorkday: false });
  });
  it('appartenance à la cadence', () => {
    expect(isOccurrenceOf(weekly('2026-11-02'), '2026-11-16')).toBe(true);
    expect(isOccurrenceOf(weekly('2026-11-02'), '2026-11-17')).toBe(false);
    expect(isOccurrenceOf(weekly('2026-11-02'), '2026-10-26')).toBe(false); // avant la première date
    expect(isOccurrenceOf(weekly('2026-11-02'), 'x')).toBe(false);
  });
});

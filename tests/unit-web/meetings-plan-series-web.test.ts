/** D-565 et D-566 : règles pures des écrans (glisser un point, durée saisie, répétition, tri des suites, fin de séance). */
import { describe, expect, it } from 'vitest';
import type { MeetingFollowUp } from '../../src/core/contracts/api/meetings';

(globalThis as unknown as { window: object }).window = {};

const { durationToSend, orderAfterDrop } = await import('../../src/renderer/features/meetings/AgendaEditor');
const { NO_REPEAT, repeatToSend, rhythmOf } = await import('../../src/renderer/features/meetings/RepeatFields');
const { sortFollowUps } = await import('../../src/renderer/features/meetings/FollowUps');
const { buildPublicState, minutesToEnd } = await import('../../src/renderer/features/meetings/SessionConsole');

describe('ordre du jour', () => {
  it('dépose un point à la place d’un autre, vers le haut comme vers le bas', () => {
    expect(orderAfterDrop(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(orderAfterDrop(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a']);
    expect(orderAfterDrop(['a', 'b'], 'x', 'a')).toEqual(['a', 'b']);
    expect(orderAfterDrop(['a', 'b'], 'a', 'a')).toEqual(['a', 'b']);
  });

  it('distingue une durée vide d’une durée impossible', () => {
    expect(durationToSend(' ')).toBeNull();
    expect(durationToSend('15')).toBe(15);
    for (const bad of ['0', '-3', '2,5', '2.5', 'dix', '99999']) expect(durationToSend(bad), bad).toBeUndefined();
  });
});

describe('répétition', () => {
  const weekly = { ...NO_REPEAT, rhythm: 'week-1' };
  it('n’envoie qu’une répétition complète', () => {
    expect(repeatToSend(NO_REPEAT, '2027-01-05')).toBeNull();
    expect(repeatToSend({ ...weekly, count: '4' }, '2027-01-05')).toEqual({ unit: 'week', interval: 1, count: 4 });
    expect(repeatToSend({ ...weekly, end: 'until', until: '2027-02-02' }, '2027-01-05')).toEqual({ unit: 'week', interval: 1, until: '2027-02-02' });
    for (const [c, date] of [[{ ...weekly, count: '1' }, '2027-01-05'], [{ ...weekly, count: '61' }, '2027-01-05'], [{ ...weekly, end: 'until' as const, until: '2027-01-06' }, '2027-01-05']] as const) {
      expect(repeatToSend(c, date)).toBeUndefined();
    }
  });
  it('sans date, ne répète rien ; prolongée, garde la règle de la première date', () => {
    expect(repeatToSend(weekly, '')).toBeNull();
    expect(repeatToSend({ ...weekly, rhythm: 'month-1', count: '3' }, '2027-02-28', '2027-01-31')).toEqual({ unit: 'month', interval: 1, count: 3 });
  });
  it('retrouve le rythme d’une série', () => {
    expect(rhythmOf({ unit: 'week', interval: 1 })).toBe('week-1');
    expect(rhythmOf(null)).toBe('week-1');
  });
});

it('range les suites : en cours par échéance, sans échéance ensuite, terminées à la fin', () => {
  const f = (ref: string, category: MeetingFollowUp['category'], due: string | null) => ({ ref, category, due }) as MeetingFollowUp;
  const list = [f('A-1', 'done', '2026-01-01'), f('A-10', 'todo', null), f('A-2', 'todo', null), f('A-3', 'todo', '2027-02-01'), f('A-4', 'todo', '2027-01-01')];
  expect(sortFollowUps(list).map((x) => x.ref)).toEqual(['A-4', 'A-3', 'A-2', 'A-10', 'A-1']);
});

describe('séance', () => {
  it('compte les minutes jusqu’à la fin, le jour même et dans le même fuseau seulement', () => {
    const hours = { start: '10:00', end: '11:00', timeZone: 'Europe/Paris' };
    const at = (h: number, m: number) => new Date(2027, 0, 5, h, m);
    expect(minutesToEnd('2027-01-05', hours, at(10, 48), 'Europe/Paris')).toBe(12);
    expect(minutesToEnd('2027-01-05', hours, at(11, 5), 'Europe/Paris')).toBe(-5);
    expect(minutesToEnd('2027-01-05', hours, at(9, 0), 'Europe/Paris')).toBeNull();
    expect(minutesToEnd('2027-01-06', hours, at(10, 48), 'Europe/Paris')).toBeNull();
    expect(minutesToEnd('2027-01-05', hours, at(10, 48), 'America/Montreal')).toBeNull();
    expect(minutesToEnd('2027-01-05', null, at(10, 48), 'Europe/Paris')).toBeNull();
  });
  it('donne le temps prévu à l’écran public, seulement s’il existe', () => {
    const base = { titre: 'Budget', running: true, anchor: { base: 0, at: 1 }, noir: false, slide: null, collecte: null };
    expect(buildPublicState({ ...base, durationMin: 15 })).toMatchObject({ minuteur: { prevu: 900 } });
    expect(buildPublicState(base).minuteur).not.toHaveProperty('prevu');
  });
});

/** D-1565, D-1566 : où « Placer mes tâches » pose chaque tâche, et quelles heures du plan préviennent. */
import { describe, expect, it } from 'vitest';
import type { DayEntry, MyDay, OwnTask } from '../../src/core/contracts/api/myday';
import { hourText, minuteOf, openHours, placeAll, workHours } from '../../src/core/domain/day-hours';
import { hourNotices, hoursReached, nextHour, tasksNowText } from '../../src/core/domain/day-notices';
import { localInstant } from '../../src/core/reminders/personal';

const at = minuteOf;
const span = (from: string, to: string) => ({ from: at(from), to: at(to) });
const text = (spans: { from: number; to: number }[]) => spans.map((s) => `${hourText(s.from)}-${hourText(s.to)}`);
const task = (id: string, minutes: number | null) => ({ id, minutes });
const places = (m: Map<string, number>) => [...m].map(([id, from]) => `${id} ${hourText(from)}`);

describe('D-1565 — heures où poser', () => {
  const work = workHours(undefined, 420);
  it('la journée sans la pause de midi, à partir de maintenant', () => {
    expect(text(openHours(work, 420, null, 0))).toEqual(['09 h 00-12 h 00', '13 h 00-17 h 00']);
    expect(text(openHours(work, 420, null, at('10:07')))).toEqual(['10 h 07-12 h 00', '13 h 00-17 h 00']);
    expect(text(openHours(work, 420, null, at('12:20')))).toEqual(['13 h 00-17 h 00']);
    expect(openHours(work, 420, null, at('17:00'))).toEqual([]);
  });
  it('sans écart entre les heures et la durée, ou pour une journée loin de midi, pas de pause ; deux heures au plus', () => {
    expect(text(openHours(span('09:00', '16:00'), 420, null, 0))).toEqual(['09 h 00-16 h 00']);
    expect(text(openHours(span('08:00', '12:00'), 180, null, 0))).toEqual(['08 h 00-12 h 00']);
    expect(text(openHours(span('07:00', '20:00'), 420, null, 0))).toEqual(['07 h 00-12 h 00', '14 h 00-20 h 00']);
    // Une durée plus longue que les heures écrites n'ajoute rien.
    expect(text(openHours(span('09:00', '12:30'), 420, null, 0))).toEqual(['09 h 00-12 h 30']);
  });
  it('une demi-journée non travaillée est laissée ; un jour de repos, la personne a demandé : ses heures valent', () => {
    expect(text(openHours(work, 420, 'am', 0))).toEqual(['12 h 00-17 h 00']);
    expect(text(openHours(work, 420, 'pm', 0))).toEqual(['09 h 00-12 h 00']);
    expect(text(openHours(work, 420, 'day', 0))).toEqual(['09 h 00-12 h 00', '13 h 00-17 h 00']);
  });
});

describe('D-1565 — place de chaque tâche', () => {
  const open = [span('09:00', '12:00'), span('13:00', '17:00')];
  it('dans l’ordre du plan, autour de ce qui est posé, au quart d’heure', () => {
    expect(places(placeAll([task('a', 60), task('b', null), task('c', 90)], [span('09:30', '10:10'), span('14:00', '16:00')], open))).toEqual(['a 10 h 15', 'b 09 h 00']);
    expect(places(placeAll([task('a', 60)], [], [span('10:07', '12:00')]))).toEqual(['a 10 h 15']);
  });
  it('jamais coupée ni sur la pause ; ce qui ne tient pas est laissé et n’empêche pas la suivante', () => {
    expect(places(placeAll([task('longue', 300), task('b', 150), task('c', 60)], [], open))).toEqual(['b 09 h 00', 'c 13 h 00']);
    expect(placeAll([task('a', 30)], [], []).size).toBe(0);
    expect(placeAll([task('a', 30)], [span('08:00', '18:00')], open).size).toBe(0);
  });
  it('au hasard : aucune ne chevauche rien, aucune ne sort des heures ouvertes', () => {
    let seed = 7;
    const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let turn = 0; turn < 500; turn++) {
      const taken = Array.from({ length: r(5) }, () => { const from = 480 + r(600); return { from, to: from + 1 + r(120) }; });
      const tasks = Array.from({ length: r(8) }, (_, i) => task(String(i), r(4) === 0 ? null : 1 + r(200)));
      const now = 480 + r(300);
      const hours = openHours(workHours(undefined, 420), 420, null, now);
      const out = [...placeAll(tasks, taken, hours)].map(([id, from]) => ({ from, to: from + (tasks[Number(id)]!.minutes ?? 30) }));
      for (const [i, o] of out.entries()) {
        expect(o.from % 15).toBe(0);
        expect(hours.some((h) => h.from <= o.from && o.to <= h.to)).toBe(true);
        for (const b of [...taken, ...out.slice(0, i)]) expect(b.from < o.to && o.from < b.to).toBe(false);
      }
    }
  });
});

describe('D-1566 — heures qui préviennent', () => {
  const FRI = '2027-03-12';
  const SAT = '2027-03-13';
  const own = (id: string, start: string | null, over: Partial<OwnTask> = {}): OwnTask => ({ id, title: id, dueOn: null, high: false, minutes: null, start, repeat: null, doneAt: null, ...over });
  const entry = (id: string, day: string, start: string | null): DayEntry => ({ kind: 'own', id, day, start, minutes: null });
  const day = (tasks: OwnTask[], entries: DayEntry[]): MyDay => ({ tasks, entries, timer: null, follows: [] });
  const ms = (d: string, t: string) => Date.parse(localInstant(d, t)!);
  const d = day([own('a', '14:00'), own('b', '10:00'), own('sans', null), own('faite', '11:00', { doneAt: '2027-03-12T08:00:00.000Z' }), own('due', '09:00', { dueOn: SAT })], [entry('a', FRI, '14:00'), entry('b', FRI, '10:00'), entry('sans', FRI, null), entry('faite', FRI, '11:00')]);
  const ids = (n: { line: { id: string } }[]) => n.map((x) => x.line.id);

  it('les lignes du jour qui ont une heure et restent à faire, dans l’ordre ; une réunion garde ses heures', () => {
    expect(ids(hourNotices(d, FRI, false, new Set()))).toEqual(['b', 'a']);
    expect(ids(hourNotices(d, FRI, false, new Set(['b'])))).toEqual(['a']);
  });
  it('pas faite la veille, elle sonne à la même heure ; un jour de repos, seulement ce qui est prévu ce jour-là', () => {
    expect(ids(hourNotices(d, SAT, false, new Set()))).toEqual(['due', 'b', 'a']);
    expect(ids(hourNotices(d, SAT, true, new Set()))).toEqual(['due']);
  });
  it('sonne quand l’heure passe, une fois ; posée à une heure déjà passée, elle se tait', () => {
    const all = hourNotices(d, FRI, false, new Set());
    const two = ms(FRI, '14:00');
    expect(ids(hoursReached(all, two - 15_000, two - 1))).toEqual([]);
    expect(ids(hoursReached(all, two - 15_000, two))).toEqual(['a']);
    expect(ids(hoursReached(all, two, two + 15_000))).toEqual([]);
    // Au démarrage : dix minutes. Après une veille ou un verrouillage : une heure.
    expect(ids(hoursReached(all, 0, two + 9 * 60_000))).toEqual(['a']);
    expect(ids(hoursReached(all, 0, two + 10 * 60_000))).toEqual([]);
    expect(ids(hoursReached(all, two - 60_000, two + 50 * 60_000))).toEqual(['a']);
    expect(ids(hoursReached(all, two - 60_000, two + 60 * 60_000))).toEqual([]);
  });
  it('donne l’heure de la prochaine, et une notification sans titre', () => {
    const all = hourNotices(d, FRI, false, new Set());
    expect(nextHour(all, ms(FRI, '10:00'))).toBe(localInstant(FRI, '14:00'));
    expect(nextHour(all, ms(FRI, '14:00'))).toBeNull();
    expect([tasksNowText(1), tasksNowText(3)]).toEqual(['1 tâche prévue maintenant', '3 tâches prévues maintenant']);
  });
});

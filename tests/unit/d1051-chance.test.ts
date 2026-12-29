/** Chance de tenir la date (D-1051) : tirages du noyau, mesurés contre la règle des liens et des cas calculés à la main. */
import { describe, expect, it } from 'vitest';
import { dayNumber, fromDayNumber } from '../../src/core/domain/dates';
import { DEPENDENCY_TYPES, dependencyGap, shifted, type TimedTask } from '../../src/core/domain/link-timing';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { chanceBy, chanceOfEnd, endAt, endBins, triangle, type ChanceInput, type ChanceTask } from '../../src/core/whatif/chance';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const four = createWorkCalendar({ weekdays: [1, 2, 4, 5] });
const task = (id: string, start: string, end: string, more: Partial<ChanceTask> = {}): ChanceTask => ({ id, start, end, milestone: false, calendar: null, state: 'todo', progress: 0, spread: 'sure', ...more });
const run = (tasks: ChanceTask[], more: Partial<ChanceInput> = {}) => chanceOfEnd({ tasks, links: [], risks: [], calendar: week, today: '2031-01-06', ...more })!;

describe('chance de tenir la date', () => {
  it('durées sûres et liens tenus : la fin prévue, à chaque tirage', () => {
    const r = run([task('a', '2031-10-13', '2031-10-17'), task('b', '2031-10-20', '2031-10-31')], { links: [{ pred: 'a', succ: 'b' }] });
    expect(new Set(r.ends)).toEqual(new Set(['2031-10-31']));
    expect([chanceBy(r, '2031-10-30'), chanceBy(r, '2031-10-31'), r.weights]).toEqual([0, 1, []]);
  });

  it('repousse comme la règle des liens, pour chaque type, décalage, calendrier et jalon', () => {
    let checked = 0;
    for (const type of DEPENDENCY_TYPES)
      for (const lag of [-3, -1, 0, 1, 4])
        for (const pm of [false, true])
          for (const sm of [false, true])
            for (const [pc, sc] of [[week, week], [week, four], [four, week]] as const)
              for (let d = 0; d < 7; d += 1) {
                const pStart = fromDayNumber(dayNumber('2031-10-13') + d);
                const p: TimedTask = shifted(pc, { start: '2031-10-06', end: pm ? '2031-10-06' : '2031-10-10', milestone: pm }, 5 + (dayNumber(pStart) % 5))!;
                const s: TimedTask = { start: '2031-10-07', end: sm ? '2031-10-07' : '2031-10-10', milestone: sm };
                let want = s;
                for (let k = 1; dependencyGap({ type, lag }, p, pc, want, sc)! < 0; k += 1) want = shifted(sc, s, k)!;
                // La suivante doit décider de la fin : une dernière tâche la suit de loin.
                const r = run([task('p', p.start, p.end, { milestone: pm, calendar: pc }), task('s', s.start, s.end, { milestone: sm, calendar: sc }), task('z', '2031-10-08', '2032-10-08')], {
                  links: [{ pred: 'p', succ: 's', type, lag }, { pred: 's', succ: 'z', type: 'ss', lag: 0 }],
                  draws: 200,
                });
                const z = shifted(week, { start: '2031-10-08', end: '2032-10-08', milestone: false }, 0)!;
                let zz = z;
                for (let k = 1; dependencyGap({ type: 'ss', lag: 0 }, want, sc, zz, week)! < 0; k += 1) zz = shifted(week, z, k)!;
                expect([type, lag, pm, sm, d, r.ends[0]]).toEqual([type, lag, pm, sm, d, zz.end]);
                checked += 1;
              }
    expect(checked).toBe(4 * 5 * 2 * 2 * 3 * 7);
  });

  it('la loi en triangle garde ses bornes, sa pointe et sa moyenne', () => {
    let sum = 0;
    for (let i = 0; i < 1000; i += 1) sum += triangle((i + 0.5) / 1000, 0.8, 2);
    expect(sum / 1000).toBeCloseTo((0.8 + 1 + 2) / 3, 2);
    expect([triangle(0, 0.8, 2), triangle(1, 0.8, 2), triangle(0.7, 1, 1)]).toEqual([0.8, 2, 1]);
  });

  it('deux chemins parallèles : tenir la date est moins probable qu’avec un seul, et la réponse ne change pas d’une fois à l’autre', () => {
    const one = [task('a', '2031-10-06', '2031-10-31', { spread: 'normal' }), task('z', '2031-11-03', '2031-11-03', { milestone: true })];
    const two = [...one, task('b', '2031-10-06', '2031-10-31', { spread: 'normal' })];
    const r1 = run(one, { links: [{ pred: 'a', succ: 'z' }] });
    const r2 = run(two, { links: [{ pred: 'a', succ: 'z' }, { pred: 'b', succ: 'z' }] });
    expect(chanceBy(r2, '2031-11-03')).toBeLessThan(chanceBy(r1, '2031-11-03'));
    expect(run(two, { links: [{ pred: 'a', succ: 'z' }, { pred: 'b', succ: 'z' }] })).toEqual(r2);
    expect(r2.weights.map((w) => w.id).sort()).toEqual(['a', 'b']);
    expect(endAt(r2, 0.5)! <= endAt(r2, 0.8)!).toBe(true);
    expect(endBins(r2).reduce((n, b) => n + b.share, 0)).toBeCloseTo(1, 9);
  });

  it('un risque arrive aussi souvent que sa chance, sur sa tâche ou, sans tâche, sur la fin', () => {
    const plan = [task('a', '2031-10-06', '2031-10-10'), task('b', '2031-10-13', '2031-10-17')];
    const links = [{ pred: 'a', succ: 'b' }];
    for (const taskIds of [['a'], []]) {
      const r = run(plan, { links, risks: [{ id: 'r', chance: 0.3, days: 5, taskIds }] });
      expect(new Set(r.ends)).toEqual(new Set(['2031-10-17', '2031-10-24']));
      expect(chanceBy(r, '2031-10-17')).toBeCloseTo(0.7, 1);
    }
    const w = run(plan, { links, risks: [{ id: 'r', chance: 0.3, days: 5, taskIds: ['a'] }] }).weights;
    expect(w).toHaveLength(1);
    expect(w[0]!.days).toBeCloseTo(1.5, 0);
    // Une tâche terminée ne prend plus de retard.
    expect(new Set(run([task('a', '2031-10-06', '2031-10-10', { state: 'done' }), plan[1]!], { links, risks: [{ id: 'r', chance: 1, days: 5, taskIds: ['a'] }] }).ends)).toEqual(new Set(['2031-10-17']));
  });

  it('part d’aujourd’hui pour une tâche qui aurait dû commencer, et laisse de côté une boucle', () => {
    expect(run([task('a', '2031-10-06', '2031-10-10')], { today: '2031-10-20' }).ends[0]).toBe('2031-10-24');
    const loop = run([task('a', '2031-10-06', '2031-10-10'), task('b', '2031-10-13', '2031-10-17'), task('c', '2031-10-13', '2031-10-14')], { links: [{ pred: 'a', succ: 'b' }, { pred: 'b', succ: 'a' }] });
    expect([loop.skipped.sort(), loop.ends[0]]).toEqual([['a', 'b'], '2031-10-14']);
    expect(run([])).toMatchObject({ draws: 0, ends: [] });
  });

  it('commencée et en retard : le travail qui reste part d’aujourd’hui', () => {
    // 10 jours, 10 % faits, fin prévue le 17 : 9 jours à partir du 20.
    const late = run([task('a', '2031-10-06', '2031-10-17', { state: 'started', progress: 0.1 })], { today: '2031-10-20' });
    expect(new Set(late.ends)).toEqual(new Set(['2031-10-30']));
    expect(late.weights).toEqual([{ id: 'a', decides: 1, days: 9 }]);
    // Encore dans ses dates : sa fin prévue tient.
    expect(run([task('a', '2031-10-06', '2031-10-17', { state: 'started', progress: 0.1 })], { today: '2031-10-16' }).ends[0]).toBe('2031-10-17');
  });

  it('un planning de 1 500 tâches se calcule en moins de deux secondes', () => {
    const many = Array.from({ length: 1500 }, (_, i) => task(`t${i}`, fromDayNumber(dayNumber('2031-01-06') + (i % 300)), fromDayNumber(dayNumber('2031-01-10') + (i % 300)), { spread: 'normal' }));
    const links = many.slice(10).map((t, i) => ({ pred: `t${i}`, succ: t.id }));
    const t0 = performance.now();
    const r = run(many, { links });
    expect(r.draws).toBeGreaterThan(1000);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

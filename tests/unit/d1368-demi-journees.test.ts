/** D-1368 : durées en demi-journées ou en heures, calcul du planning (UC-16, UC-17). Janvier et février 2027, lundi à vendredi. */
import { describe, expect, it } from 'vitest';
import { criticalPath, type CriticalPathTask } from '../../src/core/domain/critical-path';
import { countedHalves, halvesOver, parseDuration, withHalves, workDuration, type DayHalves } from '../../src/core/domain/day-halves';
import { dependencyGap, shifted, type DependencyType, type TimedTask } from '../../src/core/domain/link-timing';
import { reschedule, type RescheduleLink, type RescheduleTask } from '../../src/core/domain/reschedule';
import { planSuccessorShift, type ShiftTask } from '../../src/core/domain/successor-shift';
import { plural } from '../../src/core/domain/text';
import { createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';
import { distributeLoadDetailed } from '../../src/core/finance/workload';
import { chanceOfEnd } from '../../src/core/whatif/chance';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
/** Mercredi travaillé le matin seulement. */
const shortWednesday = createWorkCalendar({ weeks: [[1, 2, { day: 3, part: 'am' }, 4, 5]] });
const afternoons = createWorkCalendar({ weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'pm' as const }))] });
const mornings = createWorkCalendar({ weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'am' as const }))] });
/** Lundi matin, mardi après-midi, mercredi entier, jeudi matin, vendredi après-midi. */
const mixed = createWorkCalendar({ weeks: [[{ day: 1, part: 'am' }, { day: 2, part: 'pm' }, 3, { day: 4, part: 'am' }, { day: 5, part: 'pm' }]] });
const PM: DayHalves = { start: true, end: false };
const NOON: DayHalves = { start: false, end: true };

const task = (id: string, start: string, end = start, more: Partial<RescheduleTask> = {}): RescheduleTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...more });
function recalc(tasks: RescheduleTask[], links: RescheduleLink[] = [], more: Partial<Parameters<typeof reschedule>[0]> = {}) {
  const r = reschedule({ tasks, links, calendar: week, ...more });
  if (r.status !== 'ok') throw new Error(r.status);
  return r;
}
/** Place d'une tâche après le recalcul : « 2027-01-04 pm / 2027-01-05 midi ». */
function placeOf(r: ReturnType<typeof recalc>, tasks: RescheduleTask[], id: string): string {
  const m = r.moves.find((x) => x.id === id);
  const t = tasks.find((x) => x.id === id)!;
  const [s, e, h] = m ? [m.start, m.end, m.halves] : [t.start, t.end, t.halves];
  return `${s}${h?.start ? ' pm' : ''} / ${e}${h?.end ? ' midi' : ''}`;
}

describe('durée tapée', () => {
  it.each([
    ['3', 6],
    ['1,5', 3],
    ['1.5 j', 3],
    ['0,5', 1],
    ['une demi-journée', 1],
    ['3 demi-journées', 3],
    ['4 h', 1],
    ['4h', 1],
    ['5 heures', 2],
    ['1 h 30', 1],
    ['8h', 2],
    ['12 h', 3],
    // Le reste s'arrondit à la demi-journée supérieure.
    ['1,2 jours', 3],
    ['0', 0],
  ])('« %s » : %i demi-journées', (text, halves) => expect(parseDuration(text)).toBe(halves));
  it.each(['', 'trois', '-1', '1,5,5', '4 x', '4 h 75', '1e3'])('« %s » n’est pas une durée', (text) => expect(parseDuration(text)).toBeNull());
  it('le nombre s’écrit avec sa virgule et s’accorde à partir de deux', () => {
    expect([0.5, 1, 1.5, 2, -3].map((n) => plural(n, 'jour', 'jours'))).toEqual(['0,5 jour', '1 jour', '1,5 jour', '2 jours', '-3 jours']);
  });
});

describe('ce qu’une marque compte', () => {
  const day = (halves: DayHalves | undefined, start = '2027-01-04', end = '2027-01-04', cal: WorkCalendar = week) => workDuration(cal, { start, end, halves });
  it('une demi-journée, un jour et demi', () => {
    expect([day(undefined), day(PM), day(NOON), day(PM, '2027-01-04', '2027-01-05'), day({ start: true, end: true }, '2027-01-04', '2027-01-06')]).toEqual([1, 0.5, 0.5, 1.5, 2]);
  });
  it('les deux sur un même jour ne laisseraient rien : elles ne comptent pas', () => expect(day({ start: true, end: true })).toBe(1));
  it('un jour travaillé à moitié ou chômé reste ce qu’il est', () => {
    expect(day(PM, '2027-01-06', '2027-01-06', shortWednesday)).toBe(1);
    expect(countedHalves(week, { start: '2027-01-09', end: '2027-01-11', halves: { start: true, end: false } })).toEqual({ start: false, end: false });
  });
  it('un parent ne commence l’après-midi que si rien n’y commence le matin', () => {
    const bar = { start: '2027-01-04', end: '2027-01-06' };
    const a = { start: '2027-01-04', end: '2027-01-05', halves: PM };
    expect(halvesOver([a, { start: '2027-01-05', end: '2027-01-06', halves: NOON }], bar)).toEqual({ start: true, end: true });
    expect(halvesOver([a, { start: '2027-01-04', end: '2027-01-06' }], bar)).toBeUndefined();
  });
  it('poser ou ôter les marques d’un élément', () => {
    const item = { id: 'a', startHalf: true as const };
    expect(withHalves(item, NOON)).toEqual({ id: 'a', endHalf: true });
    expect(withHalves(item, { start: false, end: false })).toEqual({ id: 'a' });
    expect(withHalves(item, undefined)).toBe(item);
  });
});

describe('recalcul du planning', () => {
  it('la suivante commence l’après-midi où la première finit à midi', () => {
    const tasks = [task('a', '2027-01-04', '2027-01-04', { halves: NOON }), task('b', '2027-01-06', '2027-01-06', { halves: NOON }), task('c', '2027-01-04', '2027-01-05')];
    const r = recalc(tasks, [{ pred: 'a', succ: 'b' }, { pred: 'b', succ: 'c' }], { projectStart: '2027-01-04' });
    // Le recalcul ne rapproche pas une tâche placée plus tard sans contrainte : seule la troisième, trop tôt, bouge.
    expect(tasks.map((t) => placeOf(r, tasks, t.id))).toEqual(['2027-01-04 / 2027-01-04 midi', expect.any(String), expect.any(String)]);
    const again = r.moves.reduce((l, m) => l.map((t) => (t.id === m.id ? { ...t, start: m.start, end: m.end, halves: m.halves } : t)), tasks);
    expect(recalc(again, [{ pred: 'a', succ: 'b' }, { pred: 'b', succ: 'c' }]).moves).toEqual([]);
  });
  it('trois demi-journées à la suite tiennent en un jour et demi, puis une tâche de deux jours entiers', () => {
    const tasks = [task('a', '2027-01-04', '2027-01-04', { halves: NOON }), task('b', '2027-01-04', '2027-01-04', { halves: NOON }), task('c', '2027-01-04', '2027-01-04', { halves: NOON }), task('d', '2027-01-04', '2027-01-05')];
    const r = recalc(tasks, [{ pred: 'a', succ: 'b' }, { pred: 'b', succ: 'c' }, { pred: 'c', succ: 'd' }]);
    expect(tasks.map((t) => placeOf(r, tasks, t.id))).toEqual(['2027-01-04 / 2027-01-04 midi', '2027-01-04 pm / 2027-01-04', '2027-01-05 / 2027-01-05 midi', '2027-01-05 pm / 2027-01-07 midi']);
    expect(r.moves.find((m) => m.id === 'b')!.days).toBe(0.5);
  });
  it('un jalon à midi laisse commencer la suite l’après-midi', () => {
    const tasks = [task('m', '2027-01-05', '2027-01-05', { milestone: true, halves: NOON }), task('b', '2027-01-04', '2027-01-04')];
    const r = recalc(tasks, [{ pred: 'm', succ: 'b' }]);
    expect(placeOf(r, tasks, 'b')).toBe('2027-01-05 pm / 2027-01-06 midi');
  });
  it('un décalage d’un jour reste un jour', () => {
    const tasks = [task('a', '2027-01-04', '2027-01-04', { halves: NOON }), task('b', '2027-01-04')];
    expect(placeOf(recalc(tasks, [{ pred: 'a', succ: 'b', lag: 1 }]), tasks, 'b')).toBe('2027-01-05 pm / 2027-01-06 midi');
  });
  it('une personne absente l’après-midi commence le jour de travail suivant', () => {
    const tasks = [task('a', '2027-01-06', '2027-01-06', { halves: NOON }), task('b', '2027-01-04', '2027-01-04', { calendar: shortWednesday })];
    const r = recalc(tasks, [{ pred: 'a', succ: 'b' }]);
    expect(placeOf(r, tasks, 'b')).toBe('2027-01-07 / 2027-01-07');
  });
  it('une contrainte de date garde la demi-journée de la tâche', () => {
    const tasks = [task('a', '2027-01-04', '2027-01-04', { halves: PM, constraint: { type: 'mso', date: '2027-01-04' } })];
    expect(recalc(tasks).moves).toEqual([]);
  });
});

describe('marges et chemin critique', () => {
  const cpm = (tasks: CriticalPathTask[], links: Parameters<typeof criticalPath>[0]['links']) => criticalPath({ tasks, links, calendar: week });
  it('durée, marge et retard d’un lien se comptent en demi-journées', () => {
    const r = cpm(
      [
        { id: 'a', start: '2027-01-04', end: '2027-01-04', halves: NOON },
        { id: 'b', start: '2027-01-05', end: '2027-01-05' },
        { id: 'z', start: '2027-01-04', end: '2027-01-05' },
      ],
      [{ pred: 'a', succ: 'b' }],
    );
    expect(r.tasks.map((t) => [t.id, t.duration, t.totalFloat])).toEqual([['a', 0.5, 0.5], ['b', 1, 0], ['z', 2, 0]]);
    expect([r.finish, r.lateLinks]).toEqual(['2027-01-05', []]);
    expect(cpm([{ id: 'a', start: '2027-01-04', end: '2027-01-04' }, { id: 'b', start: '2027-01-04', end: '2027-01-04', halves: PM }], [{ pred: 'a', succ: 'b' }]).lateLinks).toMatchObject([{ pred: 'a', succ: 'b', days: 0.5 }]);
  });
  it('l’écart d’un lien suit les marques', () => {
    const a: TimedTask = { start: '2027-01-04', end: '2027-01-04', milestone: false, halves: NOON };
    const b: TimedTask = { start: '2027-01-04', end: '2027-01-04', milestone: false, halves: PM };
    expect(dependencyGap({}, a, week, b, week)).toBe(0);
    expect(dependencyGap({}, a, week, { ...b, halves: undefined }, week)).toBe(-0.5);
    expect(dependencyGap({}, { ...a, halves: undefined }, week, { ...b, halves: undefined }, week)).toBe(-1);
  });
});

describe('suivantes repoussées', () => {
  const t = (id: string, start: string, end = start, halves?: DayHalves): ShiftTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...(halves ? { halves } : {}) });
  it('repousse d’une demi-journée quand cela suffit', () => {
    const plan = planSuccessorShift({ moved: { id: 'a', start: '2027-01-04', end: '2027-01-05', halves: NOON }, tasks: [t('a', '2027-01-04'), t('b', '2027-01-05')], links: [{ pred: 'a', succ: 'b' }], calendar: week });
    expect(plan).toEqual({ status: 'ok', kept: [], shifts: [expect.objectContaining({ id: 'b', days: 0.5, start: '2027-01-05', end: '2027-01-06', halves: { start: true, end: true } })] });
  });
  it('un déplacement en jours entiers garde les demi-journées', () => {
    expect(shifted(week, { start: '2027-01-08', end: '2027-01-08', milestone: false, halves: PM }, 1)).toEqual({ start: '2027-01-11', end: '2027-01-11', milestone: false, halves: PM });
  });
});

describe('une personne qui ne travaille que le matin ou que l’après-midi', () => {
  const apply = (tasks: RescheduleTask[], links: RescheduleLink[] = []) => recalc(tasks, links).moves.reduce((l, m) => l.map((t) => (t.id === m.id ? { ...t, start: m.start, end: m.end, halves: m.halves } : t)), tasks);
  const shown = (t: RescheduleTask) => [t.start, t.end, t.halves?.start ?? false, t.halves?.end ?? false];

  it('l’après-midi : une tâche d’un jour ne finit jamais à midi, et ne s’allonge pas à chaque recalcul', () => {
    let tasks = [task('a', '2027-01-11', '2027-01-12', { halves: NOON }), task('b', '2027-01-11', '2027-01-11', { calendar: afternoons })];
    const links: RescheduleLink[] = [{ pred: 'a', succ: 'b', type: 'ff' }];
    for (let n = 0; n < 8; n += 1) {
      tasks = apply(tasks, links);
      expect(shown(tasks[1]!), `passage ${n}`).toEqual(['2027-01-12', '2027-01-12', false, false]);
    }
  });
  it('le matin : « finir au plus tard le » et « finir exactement le » gardent une demi-journée', () => {
    for (const type of ['fnlt', 'mfo'] as const) {
      const at = [task('a', '2027-01-07', '2027-01-07', { calendar: mornings, halves: NOON, constraint: { type, date: '2027-01-06' } })];
      expect(shown(apply(at)[0]!), type).toEqual(['2027-01-06', '2027-01-06', false, true]);
    }
  });
  it('une date exacte où la demi-journée ne tient pas compte plus qu’elle : la tâche prend la journée, une fois', () => {
    // Lundi matin, puis mardi après-midi : un jour et demi à partir du lundi finirait mardi à midi.
    const at = [task('a', '2027-01-06', '2027-01-07', { calendar: mixed, halves: NOON, constraint: { type: 'mso', date: '2027-01-04' } })];
    const once = apply(at);
    expect(shown(once[0]!)).toEqual(['2027-01-04', '2027-01-05', false, false]);
    expect(apply(once)).toEqual(once);
  });
  it('une suivante repoussée par un geste garde sa durée', () => {
    const p = planSuccessorShift({
      moved: { id: 'a', start: '2027-01-11', end: '2027-01-12', halves: NOON },
      tasks: [{ ...task('a', '2027-01-08'), category: 'todo' }, { ...task('b', '2027-01-08'), category: 'todo', calendar: afternoons }] as ShiftTask[],
      links: [{ pred: 'a', succ: 'b', type: 'ff' }],
      calendar: week,
    });
    expect(p.status === 'ok' && p.shifts.map((s) => [s.start, s.end, s.halves, s.days])).toEqual([['2027-01-12', '2027-01-12', { start: false, end: false }, 2]]);
  });
});

describe('contraintes et parents en demi-journées', () => {
  it('commencer l’après-midi, c’est encore « au plus tard » ce jour-là', () => {
    const tasks = [task('a', '2027-01-06', '2027-01-06', { halves: NOON }), task('b', '2027-01-06', '2027-01-06', { constraint: { type: 'snlt', date: '2027-01-06' } })];
    const r = recalc(tasks, [{ pred: 'a', succ: 'b' }]);
    expect(placeOf(r, tasks, 'b')).toBe('2027-01-06 pm / 2027-01-07 midi');
    expect(r.fixed).toEqual([]);
  });
  it('« ne pas finir avant le » un jour chômé : une tâche qui y finit déjà ne bouge pas', () => {
    const tasks = [task('x', '2027-01-04', '2027-01-04', { halves: PM }), task('b', '2027-01-07', '2027-01-09', { constraint: { type: 'fnet', date: '2027-01-09' } })];
    expect(recalc(tasks).moves).toEqual([]);
  });
  it('un parent dont le premier sous-élément est un jalon commence ce matin-là, comme en jours entiers', () => {
    const tasks = [task('p', '2027-01-04', '2027-01-08', { hasChildren: true }), task('j', '2027-01-04', '2027-01-04', { parentId: 'p', milestone: true }), task('t', '2027-01-06', '2027-01-08', { parentId: 'p' }), task('s', '2027-01-04', '2027-01-05'), task('x', '2027-01-11', '2027-01-11', { halves: PM })];
    expect(recalc(tasks, [{ pred: 'p', succ: 's', type: 'ss' }]).moves).toEqual([]);
    expect(halvesOver([{ start: '2027-01-04', end: '2027-01-04', milestone: true }, { start: '2027-01-04', end: '2027-01-05', halves: PM }], { start: '2027-01-04', end: '2027-01-05' })).toBeUndefined();
  });
  it('un lien ajouté depuis un parent suit les demi-journées de sa barre', () => {
    const at = (halves: DayHalves | undefined) => planSuccessorShift({ moved: { id: 'p', start: '2027-01-04', end: '2027-01-05', halves }, tasks: [{ ...task('p', '2027-01-04', '2027-01-05'), category: 'todo' }, { ...task('s', '2027-01-04'), category: 'todo' }] as ShiftTask[], links: [{ pred: 'p', succ: 's' }], calendar: week });
    const first = (p: ReturnType<typeof at>) => p.status === 'ok' && p.shifts.map((s) => [s.start, s.end]);
    expect([first(at(NOON)), first(at(undefined))]).toEqual([[['2027-01-05', '2027-01-06']], [['2027-01-06', '2027-01-06']]]);
  });
});

describe('charge et chance de tenir la date', () => {
  it('la charge d’une demi-journée compte pour moitié à ses bornes', () => {
    // Du vendredi au lundi, vendredi l'après-midi seulement : un tiers, deux tiers.
    const s = distributeLoadDetailed('week', 12, '2027-01-08', '2027-01-11', week, PM).shares;
    expect([...s.values()].map((v) => Math.round(v * 100) / 100)).toEqual([4, 8]);
  });
  it('sans incertitude, la fin simulée est celle du planning', () => {
    const one = (id: string, start: string, end: string, halves?: DayHalves) => ({ id, start, end, milestone: false, calendar: null, state: 'todo' as const, progress: 0, spread: 'sure' as const, halves });
    const r = chanceOfEnd({
      tasks: [one('a', '2027-01-04', '2027-01-04', NOON), one('b', '2027-01-04', '2027-01-04', PM), one('c', '2027-01-05', '2027-01-05', NOON), one('d', '2027-01-05', '2027-01-05', PM)],
      links: [{ pred: 'a', succ: 'b' }, { pred: 'b', succ: 'c' }, { pred: 'c', succ: 'd' }],
      risks: [],
      calendar: week,
      today: '2027-01-04',
    })!;
    expect([r.ends[0], r.ends.at(-1)]).toEqual(['2027-01-05', '2027-01-05']);
  });
});

describe('chance de tenir la date, jours chômés', () => {
  it('une tâche posée sur une fin de semaine dure un jour, avec ou sans demi-journée ailleurs', () => {
    const one = (id: string, start: string, end: string, halves?: DayHalves) => ({ id, start, end, milestone: false, calendar: null, state: 'todo' as const, progress: 0, spread: 'sure' as const, halves });
    const run = (halves?: DayHalves) => chanceOfEnd({ tasks: [one('a', '2027-01-09', '2027-01-10'), one('b', '2027-01-09', '2027-01-10'), one('d', '2027-01-11', '2027-01-11'), one('c', '2027-01-04', '2027-01-05', halves)], links: [{ pred: 'a', succ: 'b' }, { pred: 'b', succ: 'd' }], risks: [], calendar: week, today: '2027-01-04' })!;
    expect([run().ends.at(-1), run(NOON).ends.at(-1)]).toEqual(['2027-01-13', '2027-01-13']);
  });
});

describe('une demi-journée ailleurs ne change rien aux tâches en jours entiers', () => {
  const RUNS = Number(process.env['D1368_RUNS'] ?? 400);
  /** « mulberry32 » : une suite longue, la même à chaque passage. */
  let seed = Number(process.env['D1368_SEED'] ?? 20270104);
  const rnd = (n: number): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
  const dayOf = (n: number): string => new Date(Date.UTC(2027, 0, 4 + n)).toISOString().slice(0, 10);
  const TYPES: DependencyType[] = ['fs', 'ss', 'ff', 'sf'];
  const cals = [null, null, shortWednesday, createWorkCalendar({ weekdays: [2, 3, 4, 5, 6] }), afternoons, mornings, mixed];
  /** Au plus un lien par paire de tâches, comme dans un projet. */
  const randomLinks = (count: number, least: number) => {
    const all = Array.from({ length: count }, () => {
      const a = rnd(5);
      return { pred: `t${a}`, succ: `t${a + 1 + rnd(5 - a)}`, type: TYPES[rnd(4)]!, lag: rnd(3) + least };
    });
    return [...new Map(all.map((l) => [`${l.pred} ${l.succ}`, l])).values()];
  };
  /** Une fois sur deux, la première tâche est le parent des deux suivantes. */
  const withParent = <T extends { id: string }>(tasks: T[]): (T & { parentId?: string; hasChildren?: boolean })[] =>
    rnd(2) ? tasks.map((t, i) => (i === 0 ? { ...t, milestone: false, hasChildren: true } : i < 3 ? { ...t, parentId: 't0' } : t)) : tasks;
  /** Tâche marquée, sans lien : elle fait seulement passer le calcul en demi-journées. */
  const stray = { start: '2027-01-04', end: '2027-01-05', milestone: false, halves: PM };

  it(`${RUNS} plannings au hasard : mêmes marges, mêmes dates, mêmes suivantes`, () => {
    for (let run = 0; run < RUNS; run += 1) {
      const tasks = withParent(Array.from({ length: 6 }, (_, i): RescheduleTask => {
        const start = rnd(25);
        const milestone = rnd(6) === 0;
        const type = (['snet', 'fnlt', 'fnet', 'mso', 'mfo', 'snlt', 'alap'] as const)[rnd(7)]!;
        const started = rnd(6) === 0;
        return {
          ...task(`t${i}`, dayOf(start), dayOf(milestone ? start : start + rnd(6))),
          milestone,
          calendar: cals[rnd(cals.length)]!,
          ...(rnd(4) === 0 ? { constraint: { type, date: type === 'alap' ? null : dayOf(rnd(30)) } } : {}),
          ...(rnd(6) === 0 ? { deadline: dayOf(rnd(35)) } : {}),
          ...(started && !milestone ? { actualStart: dayOf(start), percentComplete: 50, category: 'active' as const } : {}),
        };
      }));
      const links = randomLinks(7, -1);
      const more = rnd(2) ? { statusDate: dayOf(8) } : {};
      const whole = recalc(tasks, links, more);
      const half = recalc([...tasks, { ...task('x', stray.start, stray.end, { halves: PM }), actualStart: null }], links, more);
      const plain = (r: typeof whole) => r.moves.filter((m) => m.id !== 'x').map(({ halves, ...m }) => (expect(halves ?? { start: false, end: false }).toEqual({ start: false, end: false }), m)).sort((a, b) => a.id.localeCompare(b.id));
      expect(plain(half), `recalcul ${run}`).toEqual(plain(whole));
      const cpm = (list: CriticalPathTask[]) => criticalPath({ tasks: list, links, calendar: week }).tasks.filter((t) => t.id !== 'x').map((t) => [t.id, t.duration, t.freeFloat, t.totalFloat, t.earlyStart, t.earlyFinish, t.lateStart, t.lateFinish]);
      const list = tasks.map((t) => ({ id: t.id, start: t.start, end: t.end, milestone: t.milestone, calendar: t.calendar, deadline: t.deadline ?? null, constraint: t.constraint ?? null }));
      expect(cpm([...list, { id: 'x', ...stray }]), `marges ${run}`).toEqual(cpm(list));
      const moved = { id: 't0', start: dayOf(rnd(30)), end: '' };
      moved.end = tasks[0]!.milestone ? moved.start : dayOf(40);
      const shift = (more2: ShiftTask[]) => planSuccessorShift({ moved, tasks: [...tasks.map((t) => ({ ...t, started: !!t.actualStart })), ...more2], links, calendar: week });
      const bare = (p: ReturnType<typeof shift>) => (p.status === 'ok' ? { ...p, shifts: p.shifts.map(({ halves: _h, ...s }) => s) } : p);
      expect(bare(shift([{ id: 'x', ...stray, category: 'todo', calendar: null }])), `suivantes ${run}`).toEqual(bare(shift([])));
    }
  });

  it(`${RUNS} plannings en demi-journées : après un recalcul, chaque lien tient et rien ne bouge plus`, () => {
    for (let run = 0; run < RUNS; run += 1) {
      const tasks = Array.from({ length: 6 }, (_, i): RescheduleTask => {
        const start = rnd(20);
        const milestone = rnd(7) === 0;
        return { ...task(`t${i}`, dayOf(start), dayOf(milestone ? start : start + rnd(5))), milestone, calendar: cals[rnd(cals.length)]!, halves: { start: rnd(2) === 0, end: rnd(2) === 0 } };
      });
      const links = randomLinks(6, 0);
      const before = new Map(tasks.map((t) => [t.id, t]));
      const after = recalc(tasks, links).moves.reduce((l, m) => l.map((t) => (t.id === m.id ? { ...t, start: m.start, end: m.end, halves: m.halves } : t)), tasks);
      expect(recalc(after, links).moves, `stable ${run}`).toEqual([]);
      for (const l of links) {
        const [p, s] = [l.pred, l.succ].map((id) => after.find((t) => t.id === id)!);
        const gap = dependencyGap(l, p as TimedTask, p!.calendar ?? week, s as TimedTask, s!.calendar ?? week);
        expect(gap, `lien ${run} ${JSON.stringify(l)}`).toBeGreaterThanOrEqual(0);
      }
      for (const t of after) {
        const was = workDuration(before.get(t.id)!.calendar ?? week, before.get(t.id) as TimedTask);
        // Une tâche écrite sur des jours chômés n'a pas de durée à garder.
        if (!t.milestone && was > 0) expect(workDuration(t.calendar ?? week, t as TimedTask), `durée ${run} ${t.id}`).toBe(was);
      }
    }
  });

  it(`${RUNS} plannings en demi-journées avec parents, contraintes et dates limites : un second recalcul ne bouge rien, chaque durée est gardée`, () => {
    for (let run = 0; run < RUNS; run += 1) {
      const tasks = withParent(Array.from({ length: 6 }, (_, i): RescheduleTask => {
        const start = rnd(20);
        const milestone = rnd(7) === 0;
        const type = (['snet', 'fnlt', 'fnet', 'mso', 'mfo', 'snlt', 'alap'] as const)[rnd(7)]!;
        return {
          ...task(`t${i}`, dayOf(start), dayOf(milestone ? start : start + rnd(5))),
          milestone,
          calendar: cals[rnd(cals.length)]!,
          halves: { start: rnd(2) === 0, end: rnd(2) === 0 },
          ...(rnd(3) === 0 ? { constraint: { type, date: type === 'alap' ? null : dayOf(rnd(30)) } } : {}),
          ...(rnd(6) === 0 ? { deadline: dayOf(rnd(35)) } : {}),
          ...(rnd(6) === 0 && !milestone ? { actualStart: dayOf(start), percentComplete: 50, category: 'active' as const } : {}),
        };
      }));
      const links = randomLinks(6, 0);
      const settle = (list: typeof tasks) => recalc(list, links).moves.reduce((l, m) => l.map((t) => (t.id === m.id ? { ...t, start: m.start, end: m.end, halves: m.halves } : t)), list);
      const once = settle(tasks);
      // « Le plus tard possible » se place en dernier : ce qui la suit peut alors se rapprocher d'une demi-journée, une seule fois.
      const after = tasks.some((t) => t.constraint?.type === 'alap') ? settle(once) : once;
      expect(recalc(after, links).moves, `stable ${run}`).toEqual([]);
      for (const [i, t] of after.entries()) {
        const was = workDuration(t.calendar ?? week, tasks[i] as TimedTask);
        const now = workDuration(t.calendar ?? week, t as TimedTask);
        // Une date exacte où la demi-journée ne tient pas (l'autre bout serait hors des heures de la personne) prend une demi-journée de plus, une fois.
        const exact = t.constraint?.type === 'mso' || t.constraint?.type === 'mfo';
        if (!t.milestone && was > 0 && !t.actualStart) expect(exact && now === was + 0.5 ? was : now, `durée ${run} ${t.id}`).toBe(was);
      }
    }
  });

  it(`${RUNS} gestes en demi-journées : chaque suivante est repoussée assez, et garde sa durée`, () => {
    for (let run = 0; run < RUNS; run += 1) {
      const tasks = Array.from({ length: 6 }, (_, i): ShiftTask => {
        const start = rnd(15);
        const milestone = rnd(7) === 0;
        return { id: `t${i}`, start: dayOf(start), end: dayOf(milestone ? start : start + rnd(5)), milestone, category: 'todo', calendar: cals[rnd(cals.length)]!, halves: { start: rnd(2) === 0, end: rnd(2) === 0 } };
      });
      const links = randomLinks(6, 0);
      const from = rnd(25);
      const moved = { id: 't0', start: dayOf(from), end: dayOf(tasks[0]!.milestone ? from : from + rnd(6)), halves: { start: rnd(2) === 0, end: rnd(2) === 0 } };
      const plan = planSuccessorShift({ moved, tasks, links, calendar: week });
      if (plan.status !== 'ok') throw new Error(plan.status);
      expect(plan.kept).toEqual([]);
      const changed = new Map<string, Partial<TimedTask>>([[moved.id, moved], ...plan.shifts.map((s): [string, Partial<TimedTask>] => [s.id, s])]);
      const at = (id: string): TimedTask => ({ ...tasks.find((t) => t.id === id)!, ...changed.get(id) }) as TimedTask;
      const calOf = (id: string) => tasks.find((t) => t.id === id)!.calendar ?? week;
      for (const l of links) if (changed.has(l.pred)) expect(dependencyGap(l, at(l.pred), calOf(l.pred), at(l.succ), calOf(l.succ)), `lien ${run}`).toBeGreaterThanOrEqual(0);
      for (const s of plan.shifts) {
        const was = tasks.find((t) => t.id === s.id)!;
        const days = workDuration(calOf(s.id), was as TimedTask);
        if (!was.milestone && days > 0) expect(workDuration(calOf(s.id), at(s.id)), `durée ${run} ${s.id}`).toBe(days);
      }
    }
  });
});

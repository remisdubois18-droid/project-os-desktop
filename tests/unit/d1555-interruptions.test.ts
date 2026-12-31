/** FN-11 (D-1555 à D-1557) : une tâche interrompue puis reprise, calcul du planning (UC-16, UC-18). Janvier 2027, lundi 4 ; lundi à vendredi. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { criticalPath } from '../../src/core/domain/critical-path';
import { workDuration, type DayHalves } from '../../src/core/domain/day-halves';
import { dependencyGap, shifted, type DependencyType, type TimedTask } from '../../src/core/domain/link-timing';
import { reschedule, type RescheduleLink, type RescheduleTask } from '../../src/core/domain/reschedule';
import { planSuccessorShift, type ShiftTask } from '../../src/core/domain/successor-shift';
import { checkPauses, leafPauses, normalizePauses, pauseFrom, pausePlan, pausesCode, pausesFromCode, pausesIn, pausesText, PAUSES_MAX, readPauses, unpaused, withPauses, writtenPauses, type TaskPause } from '../../src/core/domain/task-pauses';
import { teamPlan } from '../../src/core/domain/team-plan';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { countWorkdays, createWorkCalendar, isWorkday, type WorkCalendar } from '../../src/core/domain/workdays';
import { computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { distributeLoadDetailed } from '../../src/core/finance/workload';
import { planMerge, type MergeSide } from '../../src/core/merge/item-merge';
import { phasesMethod, simpleMethod as mergeMethod, simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { checkProjectTemplate, planFromTemplate, templateFromProject } from '../../src/core/project-templates';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const MID: TaskPause = { from: '2027-01-06', to: '2027-01-07' };
const NOON: DayHalves = { start: false, end: true };
const PM: DayHalves = { start: true, end: false };
const five = { start: '2027-01-04', end: '2027-01-08' };
const planned = (after: TaskPause[], more: { before?: TaskPause[]; t?: { start: string; end: string; halves?: DayHalves }; cal?: WorkCalendar; added?: TaskPause } = {}) => pausePlan(more.cal ?? week, more.t ?? five, more.before, after, more.added);
const endOf = (p: ReturnType<typeof planned>) => (p.ok ? p.end : p.message);

describe('ce qui se saisit et s’enregistre', () => {
  it('un arrêt et une reprise : le travail s’arrête du premier à la veille du second', () => {
    expect(pauseFrom('2027-01-06', '2027-01-08')).toEqual({ ok: true, pause: MID });
    expect([pauseFrom('', '2027-01-08'), pauseFrom('2027-01-08', '2027-01-08'), pauseFrom('2027-02-30', '2027-03-08'), pauseFrom('1999-01-01', '2027-01-08')].map((p) => p.ok)).toEqual([false, false, false, false]);
  });
  it('dans l’ordre, réunis quand ils se touchent, au plus dix ; une valeur illisible vaut aucun arrêt', () => {
    expect(normalizePauses([{ from: '2027-01-08', to: '2027-01-08' }, MID, { from: '2027-02-01', to: '2027-02-02' }])).toEqual([{ from: '2027-01-06', to: '2027-01-08' }, { from: '2027-02-01', to: '2027-02-02' }]);
    const many = Array.from({ length: PAUSES_MAX + 1 }, (_, i) => ({ from: `2027-0${1 + Math.floor(i / 5)}-${10 + (i % 5) * 3}`, to: `2027-0${1 + Math.floor(i / 5)}-${10 + (i % 5) * 3}` }));
    expect([checkPauses(many) !== null, checkPauses(many.slice(1))]).toEqual([true, null]);
    expect(pausesCode(many.slice(1)).length).toBeLessThanOrEqual(255);
    expect([readPauses(writtenPauses([MID])), readPauses('[]'), readPauses('{'), readPauses('[1]'), readPauses('[{"from":"2027-01-07","to":"2027-01-06"}]')]).toEqual([[MID], undefined, undefined, undefined, undefined]);
    expect([pausesFromCode(pausesCode(many.slice(1))), pausesFromCode('x/y'), pausesFromCode('')]).toEqual([normalizePauses(many.slice(1)), undefined, undefined]);
  });
  it('les mots', () => expect(pausesText([MID, { from: '2027-02-01', to: '2027-02-01' }])).toBe('interrompue du 06/01/2027 au 07/01/2027, interrompue le 01/02/2027'));
});

describe('la fin suit, la quantité de travail reste', () => {
  it('cinq jours coupés de deux finissent deux jours de travail plus tard ; retiré, la fin revient', () => {
    expect(planned([MID], { added: MID })).toEqual({ ok: true, end: '2027-01-12', halves: { start: false, end: false }, pauses: [MID] });
    expect(endOf(planned([], { before: [MID], t: { start: '2027-01-04', end: '2027-01-12' } }))).toBe('2027-01-08');
    expect(endOf(planned([{ from: '2027-01-06', to: '2027-01-14' }], { before: [MID], t: { start: '2027-01-04', end: '2027-01-12' } }))).toBe('2027-01-19');
  });
  it('seuls les jours travaillés de l’arrêt comptent ; la fin à midi et le début l’après-midi restent', () => {
    expect(endOf(planned([{ from: '2027-01-08', to: '2027-01-11' }]))).toBe('2027-01-12');
    expect(planned([MID], { t: { ...five, halves: NOON } })).toMatchObject({ end: '2027-01-12', halves: NOON });
    expect(planned([MID], { t: { ...five, halves: PM } })).toMatchObject({ end: '2027-01-12', halves: PM });
  });
  it.each([
    ['le jour du début', { from: '2027-01-04', to: '2027-01-05' }, /après le début/],
    ['après la fin', { from: '2027-01-11', to: '2027-01-12' }, /avant la fin/],
    ['une fin de semaine seule', { from: '2027-01-09', to: '2027-01-10' }, /avant la fin/],
  ])('%s : refusé et dit', (_n, added, why) => expect(endOf(planned([added], { added }))).toMatch(why));
  it('un arrêt sans jour travaillé, ou sans travail avant lui, est refusé', () => {
    const t = { start: '2027-01-04', end: '2027-01-15' };
    const weekend = { from: '2027-01-09', to: '2027-01-10' };
    expect(endOf(planned([weekend], { t, added: weekend }))).toMatch(/ne changerait rien/);
    const early = { from: '2027-01-11', to: '2027-01-11' };
    expect(endOf(planned([early], { t: { start: '2027-01-09', end: '2027-01-15' }, added: early }))).toMatch(/Aucun jour de travail avant/);
  });
  it('des dates sans fin possible ne se calculent pas', () => expect(planned([{ from: '2027-01-06', to: '2999-12-31' }]).ok).toBe(false));
});

describe('les jours de la tâche', () => {
  it('fermés pour elle seule ; mêmes arrêts, même calendrier ; toujours posés sur le calendrier d’origine', () => {
    const cal = withPauses(week, [MID]);
    expect([isWorkday(cal, '2027-01-05'), isWorkday(cal, '2027-01-06'), isWorkday(cal, '2027-01-07'), isWorkday(cal, '2027-01-08'), isWorkday(week, '2027-01-06')]).toEqual([true, false, false, true, true]);
    expect(withPauses(week, [{ ...MID }])).toBe(cal);
    expect([unpaused(cal), withPauses(cal, undefined), withPauses(cal, [])]).toEqual([week, week, week]);
    const other = { from: '2027-01-05', to: '2027-01-05' };
    expect(countWorkdays(withPauses(cal, [other]), '2027-01-04', '2027-01-08')).toBe(4);
  });
  it('les arrêts d’un parent n’agissent plus ; ceux qui ne coupent rien ne se montrent pas', () => {
    const at = leafPauses([{ id: 'p', pauses: [MID] }, { id: 'a', parentId: 'p', pauses: [MID] }, { id: 'q', pauses: [MID] }, { id: 'x', parentId: 'q', deletedAt: '2027-01-01' }]);
    expect([at('p'), at('a'), at('q')]).toEqual([undefined, [MID], [MID]]);
    expect([pausesIn(five, [MID]), pausesIn({ start: '2027-01-06', end: '2027-01-08' }, [MID]), pausesIn({ start: '2027-01-04', end: '2027-01-07' }, [MID])]).toEqual([[MID], [], []]);
  });
});

const task = (id: string, start: string, end = start, more: Partial<RescheduleTask> = {}): RescheduleTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...more });
const cut = withPauses(week, [MID]);
const recalc = (tasks: RescheduleTask[], links: RescheduleLink[] = []) => {
  const r = reschedule({ tasks, links, calendar: week });
  if (r.status !== 'ok') throw new Error(r.status);
  return r.moves;
};

describe('chemin critique, recalcul, suivantes', () => {
  it('durée sans les jours d’arrêt ; la suivante part après la nouvelle fin', () => {
    const r = criticalPath({ tasks: [{ id: 'a', start: '2027-01-04', end: '2027-01-12', calendar: cut }, { id: 'b', start: '2027-01-13', end: '2027-01-13' }], links: [{ pred: 'a', succ: 'b' }], calendar: week });
    expect(r.tasks.map((t) => [t.duration, t.totalFloat])).toEqual([[5, 0], [1, 0]]);
    expect(r.lateLinks).toEqual([]);
  });
  it('une tâche repoussée au-delà de son arrêt retrouve ses jours d’affilée, repoussée dedans elle l’attend', () => {
    const at = (end: string) => recalc([task('p', '2027-01-04', end), task('a', '2027-01-04', '2027-01-12', { calendar: cut })], [{ pred: 'p', succ: 'a' }]).map((m) => [m.start, m.end]);
    expect(at('2027-01-08')).toEqual([['2027-01-11', '2027-01-15']]);
    expect(at('2027-01-05')).toEqual([['2027-01-08', '2027-01-14']]);
    expect(shifted(cut, { start: '2027-01-04', end: '2027-01-12', milestone: false }, 1)).toMatchObject({ start: '2027-01-05', end: '2027-01-13' });
  });
  it('un délai de lien se compte en jours de l’équipe, même pendant l’arrêt', () => {
    const a: TimedTask = { start: '2027-01-05', end: '2027-01-05', milestone: false };
    const b: TimedTask = { start: '2027-01-08', end: '2027-01-13', milestone: false };
    for (const type of ['fs', 'ss', 'ff', 'sf'] as DependencyType[]) expect(dependencyGap({ type, lag: 0 }, a, week, b, cut), type).toBe(dependencyGap({ type, lag: 0 }, a, week, b, week));
  });
  it('la fin qui recule repousse les suivantes', () => {
    const t = (id: string, start: string, end = start): ShiftTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null });
    const p = planSuccessorShift({ moved: { id: 'a', start: '2027-01-04', end: '2027-01-12' }, tasks: [{ ...t('a', '2027-01-04', '2027-01-08'), calendar: cut }, t('b', '2027-01-11', '2027-01-12')], links: [{ pred: 'a', succ: 'b' }], calendar: week });
    expect(p.status === 'ok' && p.shifts.map((s) => [s.id, s.start, s.end])).toEqual([['b', '2027-01-13', '2027-01-14']]);
  });
  it('300 plannings au hasard : après un recalcul chaque lien tient, chaque durée est gardée, un second ne bouge rien', () => {
    let seed = 20270104;
    const rnd = (n: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    };
    const dayOf = (n: number): string => new Date(Date.UTC(2027, 0, 4 + n)).toISOString().slice(0, 10);
    for (let run = 0; run < 300; run += 1) {
      const cals = new Map<string, WorkCalendar>();
      const tasks = Array.from({ length: 6 }, (_, i): RescheduleTask => {
        const [start, stop] = [rnd(20), rnd(30)];
        const cal = rnd(3) === 0 ? week : withPauses(week, [{ from: dayOf(stop), to: dayOf(stop + rnd(6)) }]);
        cals.set(`t${i}`, cal);
        return task(`t${i}`, dayOf(start), dayOf(start + rnd(9)), { calendar: cal, ...(rnd(3) ? {} : { halves: { start: rnd(2) === 0, end: rnd(2) === 0 } }) });
      });
      const links = [...new Map(Array.from({ length: 6 }, () => {
        const a = rnd(5);
        const l: RescheduleLink = { pred: `t${a}`, succ: `t${a + 1 + rnd(5 - a)}`, type: (['fs', 'fs', 'ss', 'ff', 'sf'] as const)[rnd(5)]!, lag: rnd(3) };
        return [`${l.pred} ${l.succ}`, l] as const;
      })).values()];
      const after = recalc(tasks, links).reduce((l, m) => l.map((t) => (t.id === m.id ? { ...t, start: m.start, end: m.end, halves: m.halves } : t)), tasks);
      expect(recalc(after, links), `stable ${run}`).toEqual([]);
      for (const l of links) {
        const [p, s] = [l.pred, l.succ].map((id) => after.find((t) => t.id === id)!) as [RescheduleTask, RescheduleTask];
        expect(dependencyGap(l, p as TimedTask, cals.get(p.id)!, s as TimedTask, cals.get(s.id)!), `lien ${run} ${JSON.stringify(l)}`).toBeGreaterThanOrEqual(0);
      }
      for (const t of after) {
        const was = workDuration(cals.get(t.id)!, tasks.find((x) => x.id === t.id) as TimedTask);
        if (was > 0) expect(workDuration(cals.get(t.id)!, t as TimedTask), `durée ${run} ${t.id}`).toBe(was);
      }
    }
  });
});

describe('charge et plan de l’équipe', () => {
  const item = (over: Partial<Item> = {}): Item =>
    ({ id: 'a', projectId: 'p', typeKey: 'action', ref: 'A', title: 'a', state: 'a_faire', fields: { responsable: 'Claire', charge: 10, debut: '2027-01-04', echeance: '2027-01-22' }, provenance: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null, ...over }) as unknown as Item;
  const shares = (...items: Item[]) => {
    const def = withRecommendedFinance({ ...simpleMethod, key: 'test.d1555', version: '1.0.0' });
    const s = computeWorkloadDetailed(def, resolveFinanceConfig(def), items, {}, { calendars: { team: null, people: [], project: null } }).summary;
    return JSON.stringify(s);
  };
  it('la semaine d’arrêt ne porte rien, la charge entière tient dans les autres', () => {
    const off = { from: '2027-01-11', to: '2027-01-17' };
    const by = distributeLoadDetailed('week', 10, '2027-01-04', '2027-01-22', withPauses(calendarFor(null, { team: null, people: [], project: null }).calendar, [off])).shares;
    expect([...by.values()].map((v) => Math.round(v * 100) / 100)).toEqual([5, 0, 5]);
    expect(shares(item({ pauses: [off] }))).not.toBe(shares(item()));
    // Un parent ne porte pas l'arrêt posé avant qu'il ait des sous-éléments.
    const child = item({ id: 'b', parentId: 'a' });
    expect(shares(item({ pauses: [off] }), child)).toBe(shares(item(), child));
  });
  it('la personne n’est pas prise pendant l’arrêt', () => {
    const isos = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'];
    const [row] = teamPlan(isos, [{ id: 'a', person: 'Claire', start: '2027-01-04', end: '2027-01-08', closed: false, pauses: [MID] }], ['Claire'], null);
    expect(row!.days.map((d) => d.count)).toEqual([1, 1, 0, 0, 1]);
  });
});

describe('modèle de projet', () => {
  it('l’interruption suit le début du projet, comptée en jours de travail', () => {
    const def = structuredClone(phasesMethod);
    const cal = calendarFor(null, { team: null, people: [], project: null }).calendar;
    const r = templateFromProject({
      source: {
        description: '', projectFields: def.projectFields, projectValues: { date_debut: '2027-01-04' }, types: def.objectTypes, phases: [{ key: 'cadrage', plannedEnd: null }],
        items: [{ id: 'a', typeKey: 'action', title: 'A', fields: { debut: '2027-01-04', echeance: '2027-01-12' }, phase: 'cadrage', ref: 'A-1', deletedAt: null, rank: '1V', scheduling: { constraint: null, deadline: null, pauses: [MID] } }],
        labels: [], assignments: [], archivedItemIds: new Set(), listsOf: new Map(), links: [],
      } as never,
      method: { key: def.key, version: def.version, name: def.name }, methodRoles: [], calendar: cal, typeKeys: ['action'], withSheet: false,
    });
    if (!r.ok) throw new Error(r.message);
    const p = planFromTemplate({ content: checkProjectTemplate(structuredClone(r.content)) as never, def, startsOn: '2027-02-02', calendar: cal, people: new Map() });
    expect(JSON.stringify(p)).toContain(JSON.stringify([{ from: '2027-02-04', to: '2027-02-07' }]));
  });
});

describe('fusion de deux éléments', () => {
  const side = (id: string, echeance: string, pauses?: TaskPause[]): MergeSide =>
    ({ item: { id, projectId: 'p', typeKey: 'action', ref: id.toUpperCase(), title: 'T', state: null, fields: { debut: '2027-01-04', echeance }, phase: null, createdAt: '2027-01-01T00:00:00Z', rev: 1, deletedAt: null, ...(pauses ? { pauses } : {}) } as unknown as Item, labelIds: [], lists: [], comments: [], files: [], parts: [], hasTime: false, runsheetIds: [], bookings: [] });
  const merged = (keep: MergeSide, drop: MergeSide, picks: Record<string, 'keep' | 'drop'> = {}, items: Item[] = []) => {
    const r = planMerge({ def: mergeMethod, items: [keep.item, drop.item, ...items], links: [], keep, drop, picks, canPilot: true, dayOf: (at) => at.slice(0, 10) });
    if (!r.ok) throw new Error(r.message);
    return r.plan;
  };
  const [whole, cutOne] = [side('a', '2027-01-08'), side('b', '2027-01-12', [MID])];
  it('l’interruption suit la fin retenue, et ce qui se perd est dit', () => {
    expect(merged(whole, cutOne).scheduling).toBeNull();
    expect(JSON.stringify(merged(whole, cutOne).left)).toContain('interruptions de la tâche');
    expect(merged(whole, cutOne, { echeance: 'drop' }).scheduling).toMatchObject({ pauses: [MID] });
    expect(merged(cutOne, whole, { echeance: 'drop' }).scheduling).toMatchObject({ pauses: [] });
    expect(merged(cutOne, whole).scheduling).toBeNull();
  });
  it('un parent n’en reçoit pas', () => {
    const child = { ...whole.item, id: 'c', parentId: 'a' } as Item;
    expect(merged(whole, cutOne, { echeance: 'drop' }, [child]).scheduling?.pauses).toBeUndefined();
  });
});

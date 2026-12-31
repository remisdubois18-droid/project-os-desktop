/**
 * Demi-journées à l'écran (D-1368 ; UC-16, UC-18, UC-19) : ce que disent la fiche, le recalcul, le lissage et le report d'une demande, et ce que le lissage
 * écrit. Dates écrites à la main : mars 2027, lundi à vendredi, aucun jour férié.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { planChangeReport, type ReportInput } from '../../src/core/changes/report-plan';
import { halvesAfterDates, type DayHalves } from '../../src/core/domain/day-halves';
import type { ShiftLink, ShiftTask } from '../../src/core/domain/successor-shift';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance, workloadDaysResolver } from '../../src/core/finance';
import { levelTasksOf, proposeLeveling } from '../../src/core/leveling/leveling';
import { simpleMethod_1_3_0 as simple } from '../../src/core/methods/builtin';
import { followersText, span, workdays } from '../../src/renderer/features/complements/leveling-messages';
import { levelingWrites } from '../../src/renderer/features/complements/leveling-writes';
import { days as reportDays } from '../../src/renderer/features/changes/format';
import { rescheduleSpan } from '../../src/renderer/features/projects/gantt/gantt-messages';
import { schedulingSummary } from '../../src/renderer/features/projects/ItemSchedulingSection';

const def = withRecommendedFinance({ ...simple, key: 'test.d1368', version: '1.0.0' });
const calendars = { team: null, people: [], project: null };
const team = calendarFor(null, calendars).calendar;
const AFTERNOON: DayHalves = { start: true, end: false };
const NOON: DayHalves = { start: false, end: true };
const item = (id: string, who: string, charge: number, debut: string, echeance: string, over: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'action', ref: id.toUpperCase(), title: id, state: 'a_faire', fields: { responsable: who, charge, debut, echeance }, rev: 1, parentId: null, deletedAt: null, ...over }) as unknown as Item;

describe('phrases', () => {
  it('deux dates, un seul jour, et rien quand les deux marques d’un jour ne comptent pas', () => {
    const two = { start: '2027-03-01', end: '2027-03-03' };
    const one = { start: '2027-03-01', end: '2027-03-01' };
    expect(rescheduleSpan(two, { start: true, end: true })).toBe('01/03/2027 (après-midi) → 03/03/2027 (midi)');
    expect(rescheduleSpan(one, NOON)).toBe('01/03/2027 (matin)');
    expect(span({ ...two, halves: NOON })).toBe('du 01/03/2027 au 03/03/2027 (midi)');
    expect(span({ ...one, halves: AFTERNOON })).toBe('le 01/03/2027 (après-midi)');
    expect(halvesAfterDates(one, { start: true, end: true })).toEqual(['', '']);
    expect([workdays(1.5), workdays(2.5), reportDays(1), reportDays(0.5), reportDays(3)]).toEqual(['1,5 jour de travail', '2,5 jours de travail', '1 jour de travail', '0,5 jour de travail', '3 jours de travail']);
  });
  it('la fiche les dit après la contrainte et la date limite', () => {
    expect(schedulingSummary({ constraint: null, deadline: '2027-03-05', halves: { start: true, end: true } })).toBe('Date limite : 05/03/2027. Commence l’après-midi, finit à midi.');
  });
});

describe('lissage', () => {
  // « livrer » et « relire » la même semaine pour Claire ; « former » suit « relire » dès le mercredi après-midi ; « livrer » n'a pas de marge.
  const items = [
    item('livrer', 'Claire', 5, '2027-03-01', '2027-03-05'),
    item('relire', 'Claire', 2.5, '2027-03-01', '2027-03-03', { endHalf: true }),
    item('former', 'Dan', 1.5, '2027-03-03', '2027-03-04', { startHalf: true }),
    item('cloturer', 'Dan', 1, '2027-03-08', '2027-03-12'),
  ];
  const links: ShiftLink[] = [
    { pred: 'relire', succ: 'former' },
    { pred: 'livrer', succ: 'cloturer' },
  ];
  const propose = () => {
    const config = resolveFinanceConfig(def);
    const workload = computeWorkloadDetailed(def, config, items, { Claire: 5, Dan: 5 }, { calendars }).summary;
    const r = proposeLeveling({ workload, tasks: levelTasksOf(def, items, config.config?.workload, () => false, () => null), links, calendar: team, days: workloadDaysResolver({ calendars }), today: '2027-01-04' });
    if (r.status !== 'ok') throw new Error(r.status);
    return r;
  };

  it('repousse la tâche et sa suivante, demi-journées gardées ; l’écriture et le texte le disent', () => {
    const p = propose().proposals.find((x) => x.id === 'relire')!;
    expect(p.after).toMatchObject({ start: '2027-03-08', end: '2027-03-10', halves: NOON });
    expect(p.followers.map((f) => f.after)).toEqual([{ start: '2027-03-10', end: '2027-03-11', halves: AFTERNOON }]);
    expect(followersText(p.followers)).toBe('Repousse aussi : FORMER (du 10/03/2027 (après-midi) au 11/03/2027).');
    const w = levelingWrites(def, [p], new Set(['relire']), (id) => items.find((i) => i.id === id), () => team);
    expect(w.ok && w.writes.map((x) => [x.ref, x.fields, x.halves])).toEqual([
      ['RELIRE', { debut: '2027-03-08', echeance: '2027-03-10' }, undefined],
      ['FORMER', { debut: '2027-03-10', echeance: '2027-03-11' }, undefined],
    ]);
  });
  it('une demi-journée changée depuis la proposition : rien n’est écrit', () => {
    const p = propose().proposals.find((x) => x.id === 'relire')!;
    const now = (id: string) => (id === 'former' ? item('former', 'Dan', 1.5, '2027-03-03', '2027-03-04') : items.find((i) => i.id === id));
    expect(levelingWrites(def, [p], new Set(['relire']), now, () => team)).toMatchObject({ ok: false, why: expect.stringContaining('FORMER a changé') });
  });
});

describe('report d’une demande', () => {
  it('un jour de plus : l’élément et sa suivante gardent leurs demi-journées', () => {
    const task = (id: string, start: string, end: string, halves?: DayHalves): ShiftTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null, ...(halves ? { halves } : {}) });
    const plan = planChangeReport({
      approved: true,
      delay: { kind: 'value', value: 1 } as ReportInput['delay'],
      affected: ['A'],
      tasks: [task('A', '2027-03-01', '2027-03-03', NOON), task('B', '2027-03-03', '2027-03-04', AFTERNOON), task('C', '2027-03-05', '2027-03-05')],
      links: [
        { pred: 'A', succ: 'B' },
        { pred: 'B', succ: 'C' },
      ],
      calendar: team,
    });
    if (plan.status !== 'ok') throw new Error(plan.status);
    expect(plan.steps.map((s) => [s.id, s.start, s.end, s.halves])).toEqual([
      ['A', '2027-03-02', '2027-03-04', NOON],
      ['B', '2027-03-04', '2027-03-05', AFTERNOON],
      ['C', '2027-03-08', '2027-03-08', { start: false, end: false }],
    ]);
  });
});

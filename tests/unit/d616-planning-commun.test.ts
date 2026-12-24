/** D-616 — planning commun : rangement des lignes, période d'un projet, fenêtre et échelle, repli au départ, sur les méthodes fournies. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { CommonColumn } from '../../src/core/domain/all-tasks';
import { FAR_DAYS, FOLD_ABOVE, foldedAtStart, placeOf, planFrame, planProject } from '../../src/core/domain/all-tasks-timeline';
import { addDays, dayNumber } from '../../src/core/domain/dates';
import { MAX_TOTAL_WIDTH, monthSegments } from '../../src/core/domain/timeline-scale';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

const TODAY = '2026-12-24';
const task = (ref: string, fields: Record<string, unknown>, column: CommonColumn = 'todo', typeKey = 'action') => ({ column, item: { id: ref, ref, typeKey, fields } as unknown as Item });
const refsOf = (plan: ReturnType<typeof planProject>) => plan.rows.map((r) => r.task.item.ref);

describe('Lignes d’un projet', () => {
  it('range par début, puis par fin, puis par référence', () => {
    const plan = planProject(phasesMethod, [
      task('A-10', { debut: '2027-01-04', echeance: '2027-01-08' }),
      task('A-3', { debut: '2027-01-04', echeance: '2027-01-20' }),
      task('A-2', { debut: '2027-01-04', echeance: '2027-01-08' }),
      task('L-1', { echeance: '2026-12-01' }, 'todo', 'livrable'),
    ], TODAY, false);
    expect(refsOf(plan)).toEqual(['L-1', 'A-2', 'A-10', 'A-3']);
    expect(plan.rows[0]).toMatchObject({ start: '2026-12-01', end: '2026-12-01' });
    expect(plan.period).toEqual({ start: '2026-12-01', end: '2027-01-20' });
  });
  it('la période va jusqu’à la dernière fin, même si elle n’est pas sur la dernière ligne', () => {
    const plan = planProject(phasesMethod, [task('A-1', { debut: '2026-11-02', echeance: '2027-06-30' }), task('A-2', { debut: '2026-12-01', echeance: '2026-12-02' })], TODAY, false);
    expect(plan.period).toEqual({ start: '2026-11-02', end: '2027-06-30' });
  });
  it('compte à part les éléments sans date et les terminés cachés', () => {
    const tasks = [task('A-1', {}), task('A-2', { echeance: '2026-12-20' }, 'done'), task('A-3', {}, 'done'), task('A-4', { debut: '2026-12-20' })];
    expect(planProject(phasesMethod, tasks, TODAY, false)).toMatchObject({ undated: 1, doneHidden: 1, far: 0, rows: [{ start: '2026-12-20', end: '2026-12-20' }] });
    const all = planProject(phasesMethod, tasks, TODAY, true);
    expect(refsOf(all)).toEqual(['A-2', 'A-4']);
    expect(all).toMatchObject({ undated: 2, doneHidden: 0 });
  });
  it('un projet sans élément daté n’a ni ligne ni période', () => {
    expect(planProject(phasesMethod, [task('A-1', {})], TODAY, false)).toEqual({ rows: [], undated: 1, far: 0, doneHidden: 0, period: null });
  });
  it('compte sans la dessiner une date à plus de dix ans', () => {
    // Une seule des deux dates suffit : l'année de la fin mal tapée étirait la frise de tous les projets.
    const plan = planProject(phasesMethod, [task('A-1', { echeance: '0226-12-01' }), task('A-2', { debut: '2026-12-01', echeance: '2062-12-30' }), task('A-3', { echeance: '2027-01-01' })], TODAY, false);
    expect(refsOf(plan)).toEqual(['A-3']);
    expect(plan.far).toBe(2);
    expect(plan.period).toEqual({ start: '2027-01-01', end: '2027-01-01' });
  });
});

describe('Repli au départ', () => {
  it('replie au-delà de 200 lignes, sauf un projet seul', () => {
    expect(foldedAtStart(12, FOLD_ABOVE)).toBe(false);
    expect(foldedAtStart(12, FOLD_ABOVE + 1)).toBe(true);
    expect(foldedAtStart(1, 500)).toBe(false);
  });
});

describe('Fenêtre de la frise', () => {
  const now = dayNumber(TODAY);
  it('garde une semaine avant aujourd’hui et les marges de la frise d’un projet', () => {
    expect(planFrame([], TODAY, 'auto', 0)).toMatchObject({ from: now - 7, days: 35 });
    const frame = planFrame([{ start: '2026-12-01', end: '2027-02-10' }, null, { start: '2027-01-01', end: '2027-03-01' }], TODAY, 'auto', 0);
    expect(frame.from).toBe(dayNumber('2026-12-01') - 3);
    expect(frame.from + frame.days - 1).toBe(dayNumber('2027-03-01') + 7);
  });
  it('remplit la largeur offerte, sans la dépasser ni changer d’échelle', () => {
    const near = [{ start: TODAY, end: '2026-12-30' }];
    expect(planFrame(near, TODAY, 'auto', 0).plan).toMatchObject({ level: 'day', width: 35 * 26 });
    for (const scale of ['auto', 'day', 'week', 'month'] as const) {
      const bare = planFrame(near, TODAY, scale, 0);
      const wide = planFrame(near, TODAY, scale, 1500);
      expect(wide.plan.width).toBeLessThanOrEqual(1500);
      expect(wide.plan.width).toBeGreaterThan(1500 - wide.plan.dayWidth);
      expect(wide).toMatchObject({ from: bare.from, days: bare.days, scale, plan: { level: bare.plan.level, dayWidth: bare.plan.dayWidth } });
    }
  });
  it('revient à « Automatique » quand l’échelle choisie est trop fine, et tient toujours', () => {
    const wide = [{ start: '0226-01-01', end: TODAY }, { start: TODAY, end: '2999-01-01' }];
    const frame = planFrame(wide, TODAY, 'day', 1200);
    expect(frame).toMatchObject({ from: now - FAR_DAYS, days: 2 * FAR_DAYS + 1, scale: 'auto', plan: { level: 'month', truncated: false } });
    expect(frame.plan.width).toBeLessThanOrEqual(MAX_TOTAL_WIDTH);
    expect(monthSegments(frame.from, frame.plan.drawnDays, frame.plan.dayWidth).length).toBeLessThan(250);
  });
  it('place une période, coupée au bord de la fenêtre', () => {
    const frame = planFrame([], TODAY, 'day', 0);
    expect(placeOf({ start: TODAY, end: addDays(TODAY, 2) }, frame)).toEqual({ left: 7 * 26, width: 3 * 26 });
    expect(placeOf({ start: '0226-01-01', end: TODAY }, frame)).toEqual({ left: 0, width: 8 * 26 });
    expect(placeOf({ start: TODAY, end: '2999-01-01' }, frame)).toEqual({ left: 7 * 26, width: 28 * 26 });
  });
});

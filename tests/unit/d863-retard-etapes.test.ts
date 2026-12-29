/** D-863 : une ligne suivie par étapes est due à sa plus proche étape restante, partout ; et les autres nombres de la carte d'un projet. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { taskDue } from '../../src/core/domain/all-tasks';
import { openDue } from '../../src/core/domain/cockpit';
import { dueDate, postponed, stepDues } from '../../src/core/domain/work-due';
import { computeReminders } from '../../src/core/reminders/compute';
import { simpleMethod } from '../../src/core/methods/builtin';
import { resolveRolloutConfig, rolloutRow, withRecommendedRollout } from '../../src/core/rollout';
import { workCountsLine } from '../../src/renderer/features/projects/progress-counts';

const def = withRecommendedRollout(simpleMethod as MethodDefinition);
const grid = resolveRolloutConfig(def).config!.grids[0]!;
const steps = grid.steps;
const TODAY = '2031-03-20';
const initial = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === grid.typeKey)!.workflow)!.initial;
const row = (fields: FieldValues): Item => ({ id: 'i', projectId: 'p', typeKey: grid.typeKey, ref: 'S-1', title: 'Site', state: initial, fields, phase: null, createdAt: '', rev: 1, deletedAt: null }) as unknown as Item;
/** Prévu des étapes, dans l'ordre : `null` = rien. */
const plan = (days: (string | null)[], done: number[] = [], more: FieldValues = {}): Item =>
  row({ ...Object.fromEntries(days.flatMap((d, i) => (d === null ? [] : [[steps[i]!.plannedField, d]]))), ...Object.fromEntries(done.map((i) => [steps[i]!.doneField, '2031-03-01'])), ...more });
const all = (day: string) => steps.map(() => day);
/** Le même retard pour la grille, le tableau de bord, les listes et « Toutes les tâches ». */
const late = (i: Item) => [rolloutRow(def, grid, i, TODAY).late, openDue(def, [i]).some((e) => e.date < TODAY), (dueDate(def, i) ?? '9999') < TODAY, (taskDue(def, i) ?? '9999') < TODAY];

describe('une seule règle de retard', () => {
  it('toutes les étapes faites : plus en retard, même si le statut n’est pas terminé et la fin prévue passée', () => {
    const i = plan(all('2031-03-05'), steps.map((_, n) => n));
    expect(stepDues(def, i)).toEqual([]);
    expect(late(i)).toEqual([false, false, false, false]);
  });
  it('une première étape en retard compte partout, même si la dernière est encore loin', () => {
    const i = plan(['2031-03-10', ...steps.slice(1).map(() => '2031-04-30')]);
    expect(dueDate(def, i)).toBe('2031-03-10');
    expect(late(i)).toEqual([true, true, true, true]);
  });
  it('faite, elle laisse la place à la suivante ; sans objet, elle ne compte pas', () => {
    const days = ['2031-03-10', '2031-03-12', ...steps.slice(2).map(() => '2031-04-30')];
    expect(dueDate(def, plan(days, [0]))).toBe('2031-03-12');
    expect(grid.skippedField).toBeDefined();
    expect(dueDate(def, plan(days, [0], { [grid.skippedField!]: [steps[1]!.key] }))).toBe('2031-04-30');
  });
  it('un type sans grille garde son échéance', () => {
    const action = { ...row({ echeance: '2031-03-10' }), typeKey: 'action' };
    expect([stepDues(def, action), dueDate(def, action)]).toEqual([null, '2031-03-10']);
    expect(postponed(def, action, '2031-03-25')).toEqual({ echeance: '2031-03-25' });
  });
  it('reporter écrit l’étape due et celles prévues avant le nouveau jour, jamais une étape faite', () => {
    const i = plan(['2031-03-01', '2031-03-10', '2031-03-12', ...steps.slice(3).map(() => '2031-04-30')], [0]);
    expect(postponed(def, i, '2031-03-25')).toEqual({ [steps[1]!.plannedField]: '2031-03-25', [steps[2]!.plannedField]: '2031-03-25' });
    expect(postponed(def, plan(all('2031-03-05'), steps.map((_, n) => n)), '2031-03-25')).toBeNull();
  });
});

it('carte d’un projet : des retards plus nombreux que le travail ouvert font dire les autres éléments ouverts', () => {
  const p = { counts: { total: 6, todo: 3, active: 1, done: 2, cancelled: 0, none: 0 }, work: { open: 0, done: 1, cancelled: 0 } } as Parameters<typeof workCountsLine>[0];
  expect(workCountsLine(p, 3).text).toBe('0 en cours ou à faire · 1 terminé · 4 autres éléments ouverts');
  expect(workCountsLine(p).text).toBe('0 en cours ou à faire · 1 terminé');
});

describe('rappels « échéances proches »', () => {
  const proches = (i: Item) => computeReminders([{ id: 'p', name: 'Projet', definition: def, items: [i] }], TODAY).groups.find((g) => g.key === 'soon')?.lines.map((l) => l.date) ?? [];
  it('une étape prévue demain s’annonce, même si la dernière est loin ; toutes faites, plus rien', () => {
    expect(proches(plan(['2031-03-21', ...steps.slice(1).map(() => '2031-05-09')]))).toEqual(['2031-03-21']);
    expect(proches(plan(all('2031-03-21'), steps.map((_, n) => n)))).toEqual([]);
  });
});

/**
 * D-1366 (UC-16) — une tâche du début d'un grand planning se déplace : 260 tâches qui se suivent sont toutes repoussées, au lieu d'un refus au-delà de
 * 200 ; le geste se confirme avant d'être écrit, et la phrase nomme les premières puis compte les autres.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { planSuccessorShift, SHIFT_MAX } from '../../src/core/domain/successor-shift';
import { createWorkCalendar, addWorkdays } from '../../src/core/domain/workdays';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { planGroup } from '../../src/renderer/features/projects/gantt/gantt-group';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { successorWrites, type ShiftContext } from '../../src/renderer/features/projects/gantt/gantt-shift';
import { isBigMove } from '../../src/renderer/features/projects/views/plan-big-move';

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' }],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }] }],
  phases: [],
} as unknown as MethodDefinition;
const N = 260;
const dayAt = (n: number) => (n === 0 ? '2031-10-13' : addWorkdays(team, '2031-10-13', n));
const items = Array.from({ length: N }, (_, n) => ({ id: `T${n}`, projectId: 'p', typeKey: 'carte', ref: `T-${n}`, title: `Tâche ${n}`, state: 'afaire', fields: { debut: dayAt(n), echeance: dayAt(n) }, phase: null, rev: 1, deletedAt: null }) as unknown as Item);
const links = items.slice(1).map((it, n) => ({ id: `L${n}`, projectId: 'p', fromId: it.id, toId: items[n]!.id, kind: 'depends_on', createdAt: '', createdBy: '' }) as Link);
const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null });
const byId = new Map(items.map((i) => [i.id, i]));
const ctx: ShiftContext = { def, model, rowDays: new Map(), team, projectItemIds: new Set(byId.keys()), currentItem: (id) => byId.get(id), refOf: (id) => byId.get(id)!.ref };

describe('D-1366 — grand déplacement', () => {
  it('la première de 260 tâches qui se suivent repousse les 259 autres, chacune d’un jour', () => {
    const w = successorWrites(ctx, { id: 'T0', start: dayAt(1), end: dayAt(1) });
    if (!w.ok) throw new Error(w.why);
    expect(w.writes).toHaveLength(N - 1);
    expect(w.writes.every((x) => x.days === 1)).toBe(true);
    expect(w.writes.at(-1)!.fields).toEqual({ debut: dayAt(N), echeance: dayAt(N) });
    expect(isBigMove(1 + w.writes.length)).toBe(true);
    // Le noyau garde sa borne pour les autres appelants (report d'une demande, glissement simulé).
    expect(planSuccessorShift({ moved: { id: 'T0', start: dayAt(1), end: dayAt(1) }, tasks: model.planTasks.map((t) => ({ ...t, calendar: null })), links: model.cpmLinks, calendar: team })).toEqual({ status: 'too_many', max: SHIFT_MAX });
  });

  it('un geste sur plus de 200 tâches choisies n’est plus refusé', () => {
    const plan = planGroup({ ...ctx, parentIds: new Set() }, items.slice(0, 210).map((i) => i.id), 1, () => null);
    if (!plan.ok) throw new Error(plan.why);
    expect(plan.moved).toBe(210);
    expect(plan.after.writes).toHaveLength(50);
  });

  it('200 tâches : aucune question ; la question dit le nombre ; la phrase nomme les vingt premières', () => {
    expect(isBigMove(SHIFT_MAX)).toBe(false);
    expect(M.bigMoveQuestion(260)).toMatchObject({ title: 'Déplacer 260 tâches ?', confirmLabel: 'Déplacer les 260 tâches', cancelLabel: 'Ne rien changer' });
    const text = M.shiftedSentence(items.slice(1).map((i) => ({ ref: i.ref, days: 1 })));
    expect(text).toMatch(/^259 éléments repoussés : T-1 \(\+ 1 j\), .*T-20 \(\+ 1 j\) et 239 autres\.$/);
  });
});

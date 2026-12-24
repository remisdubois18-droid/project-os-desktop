/**
 * Défaut coherence-3 : un élément « Terminé » était montré à 0 % dans la fiche et le Gantt, alors que l'arbre, l'avancement du projet et le portefeuille
 * le comptent comme terminé. Calendrier lundi à vendredi ; octobre 2031 : lundi 13, 20, 27.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeWbsRollups } from '../../src/core/domain/wbs-rollup';
import { buildWbsTree } from '../../src/core/domain/wbs-tree';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { progressByItem } from '../../src/renderer/features/projects/gantt/gantt-progress';
import { ganttTasks } from '../../src/renderer/features/projects/gantt/gantt-tasks';
import { progressSummary, PROGRESS_SECTION_NONE } from '../../src/renderer/features/projects/ItemProgressSection';

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' }],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'fini', category: 'done' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, debut: string, echeance: string, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: `R-${id}`, title: `Titre ${id}`, state: 'afaire', fields: { debut, echeance }, phase: null, rev: 2, deletedAt: null, ...extra }) as unknown as Item;

const shown = (items: Item[]) => {
  const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links: [], phases: null });
  const progress = progressByItem(def, items, model.parentIds, () => team);
  return { progress, tasks: new Map(ganttTasks(model, new Map(), null, progress).map((t) => [String(t.id), t])) };
};

describe('coherence-3 : Gantt', () => {
  it('un élément terminé vaut 100 %, même si l’avancement saisi en était resté à 80 % ; aucune date réelle n’est inventée', () => {
    const { progress, tasks } = shown([
      item('A', '2031-10-13', '2031-10-17', { state: 'fini' }),
      item('B', '2031-10-13', '2031-10-17', { state: 'fini', percentComplete: 80, actualStart: '2031-10-14' }),
      item('C', '2031-10-13', '2031-10-17', { percentComplete: 80, actualStart: '2031-10-14' }),
      item('D', '2031-10-13', '2031-10-17', { state: 'annule' }),
    ]);
    expect(progress.get('A')).toEqual({ percent: 100, actualStart: null, actualEnd: null, computed: false });
    expect(progress.get('B')).toEqual({ percent: 100, actualStart: '2031-10-14', actualEnd: null, computed: false });
    expect(progress.get('C')!.percent).toBe(80);
    expect(progress.get('D')!.percent).toBe(0);
    // Part achevée dessinée dans la barre (écran et impression).
    expect(tasks.get('A')!.posPercent).toBe(100);
  });

  it('un parent suit : un sous-élément terminé sur deux de même durée fait 50 %, comme l’arbre ; tout fini fait 100 %', () => {
    const half = [item('P', '2031-10-13', '2031-10-24'), item('P1', '2031-10-13', '2031-10-17', { parentId: 'P', state: 'fini' }), item('P2', '2031-10-20', '2031-10-24', { parentId: 'P' })];
    const all = [item('P', '2031-10-13', '2031-10-24'), item('P1', '2031-10-13', '2031-10-17', { parentId: 'P', state: 'fini' }), item('P2', '2031-10-20', '2031-10-24', { parentId: 'P', state: 'annule' })];
    const tree = (items: Item[]) => computeWbsRollups(def, buildWbsTree(items).roots).byId.get('P')!.progress.ratio;
    expect([shown(half).progress.get('P')!.percent, tree(half)]).toEqual([50, 0.5]);
    expect([shown(all).progress.get('P')!.percent, tree(all)]).toEqual([100, 1]);
  });
});

describe('coherence-3 : fiche', () => {
  it('dit l’élément terminé, ce qui manque, et garde visible ce qui avait été saisi', () => {
    const none = { percentComplete: 0, actualStart: null, actualEnd: null };
    expect(progressSummary(none, false)).toBe(PROGRESS_SECTION_NONE);
    expect(progressSummary(none, true)).toBe('Élément terminé : 100 %. Début et fin réels non saisis.');
    expect(progressSummary({ ...none, percentComplete: 80, actualStart: '2031-10-14' }, true)).toBe('Élément terminé : 100 %, commencé le 14/10/2031. Fin réelle non saisie. Dernier avancement saisi : 80 %.');
    expect(progressSummary({ percentComplete: 100, actualStart: '2031-10-14', actualEnd: '2031-10-17' }, true)).toBe('Élément terminé : 100 %, commencé le 14/10/2031, fini le 17/10/2031.');
    expect(progressSummary({ ...none, percentComplete: 80, actualStart: '2031-10-14' }, false)).toBe('80 %, commencée le 14/10/2031.');
  });
});

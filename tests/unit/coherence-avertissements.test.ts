/**
 * Un avertissement ne dit que ce qui arrivera, avec des mots de tous les jours : dépendances après une mise à la corbeille
 * (coherence-13), ce qui reste après la clôture (cycle-13, cycle-14), rubriques que la méthode ne suit pas (cycle-14).
 */
import { describe, expect, it } from 'vitest';
import type { DependencyEdge, DependencyEnd } from '../../src/core/contracts/api/portfolio';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { closureRemaining, closureRemainingLines, closureReminderLines } from '../../src/core/domain/closure-remaining';
import { computeBudget, computeWorkload, resolveFinanceConfig } from '../../src/core/finance';
import { blankMethod, simpleMethod } from '../../src/core/methods/builtin';
import { iterationsCourtes_2_4_0 } from '../../src/core/methods/library/iterations-courtes-2.4.0';
import { conflictsAfterRemoval, dependencyConflicts } from '../../src/core/portfolio';
import { resolveProcurementConfig } from '../../src/core/procurement/config';
import { computeProcurement } from '../../src/core/procurement/compute';
import { computeRaidOverview, resolveRaidConfig } from '../../src/core/raid';
import { computeRiskRegister, resolveRisksConfig } from '../../src/core/risks';

const item = (id: string, typeKey: string, state: string): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: id, state, fields: {}, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;

describe('mise à la corbeille : dépendances qui seront signalées en conflit', () => {
  const end = (itemId: string, category: DependencyEnd['category'], deleted = false): DependencyEnd =>
    ({ itemId, ref: itemId, title: itemId, deleted, typeLabel: '', stateLabel: null, category, start: null, due: null, projectId: 'p', projectName: 'Site', projectStatus: 'active', nature: 'real' }) as DependencyEnd;
  const edge = (downstream: DependencyEnd, upstream: DependencyEnd): DependencyEdge => ({ linkId: `${downstream.itemId}-${upstream.itemId}`, linkProjectId: 'p', downstream, upstream, crossProject: false, conflicts: [], createdAt: '', createdBy: '' });
  const a1 = end('A-1', 'todo');
  const edges = [edge(end('A-7', 'cancelled'), a1), edge(end('A-8', 'done'), a1), edge(end('A-9', 'todo', true), a1), edge(end('A-4', 'active'), a1), edge(end('A-5', 'todo'), a1), edge(a1, end('A-0', 'todo'))];

  it('un élément terminé, annulé ou supprimé n’attend plus rien', () => {
    expect(conflictsAfterRemoval(edges.slice(0, 3), new Set(['A-1']))).toBe(0);
    expect(conflictsAfterRemoval(edges, new Set(['A-1']))).toBe(2);
    // Supprimé avec lui : il n'attend plus non plus.
    expect(conflictsAfterRemoval(edges, new Set(['A-1', 'A-4']))).toBe(1);
  });

  it('un élément d’un projet clôturé ou archivé n’attend plus rien (même règle que le portefeuille)', () => {
    const inProject = (projectStatus: DependencyEnd['projectStatus']) => edge({ ...end('B-1', 'todo'), projectId: 'q', projectStatus }, a1);
    expect(conflictsAfterRemoval([inProject('closed'), inProject('archived')], new Set(['A-1']))).toBe(0);
    expect(conflictsAfterRemoval([inProject('active')], new Set(['A-1']))).toBe(1);
  });

  it('même nombre que les conflits montrés après le geste', () => {
    const after = edges.filter((e) => e.upstream.itemId === 'A-1').filter((e) => dependencyConflicts(e.downstream, { ...e.upstream, deleted: true }, '2026-12-23').length > 0);
    expect(conflictsAfterRemoval(edges, new Set(['A-1']))).toBe(after.length);
  });
});

describe('clôture', () => {
  it('le nom d’une liste n’est jamais écrit après un nombre (« 3 carnet de produit »)', () => {
    const def = iterationsCourtes_2_4_0;
    const backlog = def.objectTypes.find((t) => t.pluralLabel === 'Carnet de produit')!;
    const open = def.workflows.find((w) => w.key === backlog.workflow)!.initial;
    const [line] = closureRemainingLines(closureRemaining(def, ['h-1', 'h-2', 'h-3'].map((id) => item(id, backlog.key, open)), '2026-12-23'));
    expect(line).toBe('Éléments encore ouverts : Carnet de produit (3).');
  });

  it('dit quels rappels s’arrêtent, et combien des vôtres restent', () => {
    const lines = closureRemainingLines(closureRemaining(simpleMethod, [item('a-1', 'action', 'a_faire')], '2026-12-23'));
    expect(lines.join(' ')).toContain('ni parmi les retards et les échéances de « Rappels »');
    expect(lines.join(' ')).not.toContain('ni dans les rappels.');
    expect(closureReminderLines(0)).toEqual([]);
    expect(closureReminderLines(1)).toEqual(['Votre rappel à date fixe dans ce projet reste dans « Rappels » jusqu’à « Fait ».']);
    expect(closureReminderLines(2)).toEqual(['Vos 2 rappels à date fixe dans ce projet restent dans « Rappels » jusqu’à « Fait ».']);
  });
});

describe('ce que la méthode ne suit pas', () => {
  /** Phrases montrées dans un projet, réglage absent puis invalide. */
  const said = (def: MethodDefinition): string[] => [
    ...computeRaidOverview(def, resolveRaidConfig(def), []).sections.flatMap((s) => (s.note ? [s.note] : [])),
    ...computeRiskRegister(def, resolveRisksConfig(def), []).explanations,
    ...computeBudget(def, resolveFinanceConfig(def), []).explanations.map((e) => e.text),
    ...computeWorkload(def, resolveFinanceConfig(def), []).explanations,
    ...computeProcurement(def, resolveProcurementConfig(def), [], '2026-12-23').explanations.map((e) => e.text),
  ];

  it('phrases sans clé de réglage', () => {
    const none = said(blankMethod);
    const wrong = said({ ...blankMethod, modules: { raid: 'x', risks: 'x', finance: 'x', procurement: 'x' } } as never);
    expect(none).toContain('La méthode de ce projet ne suit pas d’hypothèses.');
    expect(none).toContain('La méthode de ce projet ne suit pas de problèmes.');
    for (const text of [...none, ...wrong]) expect(text).not.toMatch(/modules\.|bloc «|workload|« budget »/);
  });
});

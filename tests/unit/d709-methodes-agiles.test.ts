/** D-709 — Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 : la version d'avant, plus le suivi des sprints et deux demandes au passage. Rien d'autre. */
import { describe, expect, it } from 'vitest';
import { resolveAgileConfig } from '../../src/core/agile/config';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const of = (key: string, version: string) => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version)!;

describe.each([
  ['pret.iterations_courtes', '2.4.0', '2.5.0', 'sprint', 'objectif_sprint'],
  ['pret.agile', '1.4.0', '1.5.0', 'iteration', 'objectif'],
  ['pret.hybride', '1.4.0', '1.5.0', 'iteration', 'objectif'],
])('%s %s → %s', (key, before, after, sprintType, goal) => {
  const [a, b] = [of(key, before), of(key, after)];
  it('suivi des sprints valide, sans passer par le Studio', () => {
    expect(resolveAgileConfig(a.definition).source).toBe('none');
    expect(resolveAgileConfig(b.definition)).toMatchObject({ source: 'method', issues: [], config: { sprintType, items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: sprintType }] } });
  });
  it('l’objectif est demandé au démarrage, le bilan à la fin', () => {
    const flow = b.definition.workflows.find((w) => w.key === sprintType)!;
    expect((flow.transitions ?? []).filter((t) => t.ask).map((t) => [t.label, t.ask])).toEqual([
      ['Démarrer', [{ field: goal, required: true }]],
      ['Terminer', [{ field: 'bilan', required: true }]],
    ]);
  });
  it('rien d’autre ne change', () => {
    const { agile: _agile, ...modules } = b.definition.modules as Record<string, unknown>;
    const back: MethodDefinition = {
      ...b.definition,
      version: before,
      description: b.definition.description.replace('un projet par étapes', 'un projet par phases'),
      modules,
      workflows: b.definition.workflows.map((w) => (w.key === sprintType ? { ...w, transitions: (w.transitions ?? []).map(({ ask: _ask, ...t }) => t) } : w)),
    };
    const { description, ...rest } = back;
    const { description: old, ...oldRest } = a.definition;
    expect(rest).toEqual(oldRest);
    expect([old, old.replace('un projet par phases', 'un projet par étapes')]).toContain(description);
    expect(b.idea).toBe(a.idea);
  });
});

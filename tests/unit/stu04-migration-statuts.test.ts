/**
 * STU-04 puis V-06 (audit du 21/12/2026) : statut proposé pour un statut qui disparaît au changement de version. Un statut de même
 * nom et de même catégorie, sinon aucun : la personne choisit. Parcouru sur toutes les listes de statuts des méthodes fournies.
 */
import { describe, expect, it } from 'vitest';
import type { WorkflowDef } from '../../src/core/contracts/method';
import { planMethodMigration, suggestState } from '../../src/core/domain/migration';
import { BUILTIN_METHODS, simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { Item } from '../../src/core/contracts/entities';

const wf = (states: [string, string, string][]): WorkflowDef =>
  ({ key: 'action', initial: states[0]![0], states: states.map(([key, label, category]) => ({ key, label, category })), transitions: [] }) as unknown as WorkflowDef;

const OLD = wf([
  ['a_faire', 'À faire', 'todo'],
  ['en_cours', 'En cours', 'in_progress'],
  ['bloquee', 'Bloquée', 'in_progress'],
  ['faite', 'Faite', 'done'],
]);

describe('STU-04 — statut proposé', () => {
  it('« En cours » disparaît, « Bloquée » et « En réalisation » restent dans la catégorie : rien n’est présélectionné', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['bloquee', 'Bloquée', 'in_progress'],
      ['en_realisation', 'En réalisation', 'in_progress'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'en_cours')).toBe('');
  });
  it('un statut de même nom (clé changée) est proposé, même parmi plusieurs de la catégorie', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['bloquee', 'Bloquée', 'in_progress'],
      ['encours', ' en cours ', 'in_progress'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'en_cours')).toBe('encours');
  });
  it('V-06 : le seul statut restant de la catégorie n’est plus proposé (« Bloquée » n’est pas « En cours »)', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['en_cours', 'En cours', 'in_progress'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'bloquee')).toBe('');
  });
  it('même nom mais autre catégorie : le sens a changé, rien n’est proposé', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['encours', 'En cours', 'done'],
    ]);
    expect(suggestState(OLD, next, 'en_cours')).toBe('');
  });
  it('statut inconnu de l’ancienne version : rien n’est proposé', () => {
    expect(suggestState(OLD, OLD, 'disparu')).toBe('');
  });
  it('aucun statut de même catégorie : aucun, jamais l’état initial par défaut', () => {
    const next = wf([
      ['a_faire', 'À faire', 'todo'],
      ['faite', 'Faite', 'done'],
    ]);
    expect(suggestState(OLD, next, 'bloquee')).toBe('');
  });
});

describe('V-06 — toutes les listes de statuts fournies', () => {
  const lists = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].flatMap((m) => m.workflows.map((w) => ({ method: `${m.key} ${m.version}`, w })));
  it('un statut retiré n’est jamais remplacé d’office par un autre', () => {
    expect(lists.length).toBeGreaterThan(100);
    const proposed = lists.flatMap(({ method, w }) =>
      w.states.map((s) => ({ method, list: w.key, removed: s.label, suggested: suggestState(w, { ...w, states: w.states.filter((x) => x.key !== s.key) }, s.key) })).filter((r) => r.suggested !== ''),
    );
    expect(proposed).toEqual([]);
  });
  it('un statut dont seule la clé a changé est retrouvé', () => {
    for (const { w } of lists) for (const s of w.states) expect(suggestState(w, { ...w, states: w.states.map((x) => ({ ...x, key: `${x.key}_v2` })) }, s.key)).toBe(`${s.key}_v2`);
  });
  it('le plan garde la proposition de chaque statut disparu d’un même type (pas seulement du dernier)', () => {
    const type = simpleMethod.objectTypes.find((t) => t.key === 'action')!;
    const wfKey = type.workflow;
    // Contrôle bloquant : une action en cours a un responsable. Les deux statuts changent de clé dans la nouvelle version.
    const rename = (k: string) => `${k}_v2`;
    const to = {
      ...simpleMethod,
      version: '99.0.0',
      workflows: simpleMethod.workflows.map((w) => (w.key === wfKey ? { ...w, initial: rename(w.initial), states: w.states.map((s) => ({ ...s, key: rename(s.key) })), transitions: [] } : w)),
    };
    const item = (id: string, state: string) => ({ id, ref: id, title: id, typeKey: 'action', state, fields: {}, deletedAt: null, phase: null }) as unknown as Item;
    const states = simpleMethod.workflows.find((w) => w.key === wfKey)!.states;
    const plan = planMethodMigration({ projectId: 'p', from: simpleMethod, to, projectName: 'P', projectFields: {}, items: states.map((s, i) => item(`A-${i}`, s.key)) });
    expect(plan.stateMappings.map((m) => m.suggested)).toEqual(states.map((s) => rename(s.key)));
  });
});

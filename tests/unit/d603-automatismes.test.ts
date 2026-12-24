/** D-603 : règles pures des automatismes et saisie de l'écran, sur les méthodes fournies. */
import { describe, expect, it } from 'vitest';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { BY_HAND, conditionHolds, decidedByPeople, dueReached, dueText, fillText, flowProblem, flowRecipes, flowSentence, inDaysText } from '../../src/core/domain/flows';
import { actionChoices, checkSpec, newAction, newSpec, startValue, TO_COMPLETE, triggerChoices, withType } from '../../src/renderer/features/flows/flow-draft';

const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
const action = def.objectTypes.find((t) => t.key === 'action')!;
const decision = def.objectTypes.find((t) => t.traits.includes('decision'))!;
const base: FlowSpec = newSpec('action');

describe('échéance', () => {
  it.each([
    // jours, échéance, aujourd'hui, réglé le, attendu
    [-3, '2026-05-10', '2026-05-06', '2026-05-01', false],
    [-3, '2026-05-10', '2026-05-07', '2026-05-01', true],
    [-3, '2026-05-10', '2026-05-09', '2026-05-09', true], // réglé après le seuil, échéance encore à venir
    [-3, '2026-05-10', '2026-05-11', '2026-05-01', false], // échéance passée : « avant » n'a plus de sens
    [0, '2026-05-10', '2026-05-12', '2026-05-01', true], // application fermée ce jour-là
    [0, '2026-05-10', '2026-05-10', '2026-05-10', true],
    [1, '2026-05-10', '2026-05-15', '2026-05-01', true], // application fermée ce jour-là
    [1, '2026-05-10', '2026-05-15', '2026-05-15', false],
  ])('%i jour(s), échéance %s, le %s, réglé le %s : %s', (days, due, today, since, expected) => {
    expect(dueReached(days, due, today, since)).toBe(expected);
  });
});

describe('phrases', () => {
  it('se lisent en français', () => {
    expect([dueText(-1), dueText(0), dueText(3)]).toEqual(['1 jour avant l’échéance', 'le jour de l’échéance', '3 jours après l’échéance']);
    expect([inDaysText(0), inDaysText(1), inDaysText(7)]).toEqual(['à aujourd’hui', 'à demain', 'dans 7 jours']);
    expect(flowSentence(base, def)).toEqual({ when: `un élément « ${action.label} » est créé`, only: '', then: ['me prévenir : « {titre} »'] });
  });
  it('les repères sont remplacés, même avec un « $ » dans le titre', () => {
    expect(fillText('{référence} : {titre}', { title: 'Coût $& total', ref: 'A-1' })).toBe('A-1 : Coût $& total');
  });
});

describe('ce qu’un automatisme peut citer', () => {
  it('statut ou champ inconnu : refusé avec sa raison', () => {
    expect(flowProblem({ ...base, when: { kind: 'state', to: 'nulle-part' } }, def)).toContain('statut');
    expect(flowProblem({ ...base, only: [{ kind: 'filled', is: true, field: 'inconnu' }] }, def)).toContain('champ');
    expect(flowProblem({ ...base, typeKey: 'inconnu' }, def)).toContain('type d’élément');
  });
  it('une décision ne change jamais de statut toute seule', () => {
    const spec: FlowSpec = { ...newSpec(decision.key), then: [{ kind: 'state', to: 'x' }] };
    expect(decidedByPeople(decision)).toBe(true);
    expect(flowProblem(spec, def)).toBe(BY_HAND);
    expect(actionChoices(def, decision).map((c) => c.kind)).toEqual(['remind', 'comment', 'create']);
  });
  it('un texte long, enregistré pendant la frappe, ne déclenche rien', () => {
    const long = action.fields.find((f) => f.type === 'longtext')!;
    expect(flowProblem({ ...base, when: { kind: 'field', field: long.key } }, def)).not.toBeNull();
  });
  it('une condition se vérifie dans les deux sens', () => {
    const item = { state: 'a', fields: { responsable: 'Nadia', vide: null } };
    expect(conditionHolds({ kind: 'state', is: false, state: 'b' }, item)).toBe(true);
    expect(conditionHolds({ kind: 'person', is: true, field: 'responsable', name: 'Nadia' }, item)).toBe(true);
    expect(conditionHolds({ kind: 'filled', is: false, field: 'vide' }, item)).toBe(true);
  });
  it('chaque méthode fournie qui suit des échéances a des modèles, tous acceptés tels quels', () => {
    for (const m of BUILTIN_METHODS) {
      const recipes = flowRecipes(m);
      // Le premier Kanban fourni (1.0.0) n'a ni statut ni échéance : rien à proposer.
      if (m.objectTypes.some((t) => t.traits.includes('action') && t.roles?.due)) expect(recipes.length, m.key).toBeGreaterThan(0);
      for (const r of recipes) expect(checkSpec(r.spec, m), `${m.key} ${r.key}`).toMatchObject({ ok: true });
    }
  });
});

describe('saisie', () => {
  it('une ligne incomplète est dite avant tout envoi', () => {
    expect(checkSpec({ ...base, then: [newAction('state', def, action)] }, def)).toEqual({ ok: false, message: TO_COMPLETE });
    expect(checkSpec({ ...base, when: { kind: 'due', days: Number.NaN } }, def)).toEqual({ ok: false, message: TO_COMPLETE });
    expect(checkSpec(base, def)).toMatchObject({ ok: true });
  });
  it('changer de type garde ce qui convient et retire le reste', () => {
    const states = def.workflows.find((w) => w.key === action.workflow)?.states ?? [];
    const spec: FlowSpec = { ...base, when: { kind: 'state', to: states[0]!.key }, then: [{ kind: 'state', to: states[0]!.key }, { kind: 'comment', text: 'Vu' }] };
    expect(withType(spec, 'action', def)).toEqual(spec);
    expect(withType(spec, decision.key, def).then).toEqual([{ kind: 'comment', text: 'Vu' }]);
  });
  it('les choix dépendent du type, une case part de « non »', () => {
    expect(triggerChoices(def, action).map((c) => c.kind)).toEqual(['created', 'state', 'field', 'due', 'children']);
    expect(startValue({ key: 'x', label: 'X', type: 'boolean' })).toBe(false);
    expect(startValue(undefined)).toBe(null);
  });
});

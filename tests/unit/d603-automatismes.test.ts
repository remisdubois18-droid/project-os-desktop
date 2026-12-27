/** D-603 : règles pures des automatismes et saisie de l'écran, sur les méthodes fournies. */
import { describe, expect, it } from 'vitest';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { BY_HAND, conditionHolds, creatableTypes, decidedByPeople, dueReached, dueText, fillText, flowProblem, flowRecipes, flowSentence, inDaysText } from '../../src/core/domain/flows';
import { actionChoices, checkSpec, newAction, newSpec, refit, startValue, TO_COMPLETE, triggerChoices } from '../../src/renderer/features/flows/flow-draft';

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
    expect(flowSentence(base, def)).toEqual({ when: `Quand un élément « ${action.label} » est créé`, only: '', then: ['alors me prévenir : « {titre} »'], otherwise: [] });
  });
  it('les repères sont remplacés, même avec un « $ » dans le titre', () => {
    expect(fillText('{référence} : {titre}', { title: 'Coût $& total', ref: 'A-1' }, null)).toBe('A-1 : Coût $& total');
    expect(fillText('Échéance le {échéance} : {titre}', { title: 'Lire {référence}', ref: 'A-1' }, '2026-12-27')).toBe('Échéance le 27/12/2026 : Lire {référence}');
    expect(fillText('{échéance}', { title: 'x', ref: 'A-1' }, null)).toBe('sans date');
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
    expect(actionChoices(def, decision).map((c) => c.kind)).toEqual(['remind', 'comment', 'message', 'create']);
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

describe('créer un élément', () => {
  it('un type qui demande d’autres champs n’est pas proposé, et l’enregistrement dit lequel manque', () => {
    const phases = BUILTIN_METHODS.find((m) => m.key === 'builtin.phases')!;
    const offered = new Set(creatableTypes(phases).map((t) => t.key));
    const refused = phases.objectTypes.filter((t) => !offered.has(t.key) && !t.traits.includes('meeting') && !t.traits.includes('document'));
    expect(refused.length).toBeGreaterThan(0);
    for (const t of refused) {
      const why = flowProblem({ ...newSpec('action'), then: [{ kind: 'create', typeKey: t.key, title: 'x', days: null, samePerson: true, child: false }] }, phases);
      expect(why, t.label).toMatch(new RegExp(`^Un élément « ${t.label.replace(/[()]/g, '.')} » ne peut pas être créé ainsi\\. .+ obligatoire`));
    }
    expect(offered.has('action')).toBe(true);
  });
  it('une échéance obligatoire doit être donnée', () => {
    const strict = structuredClone(def);
    const due = strict.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'echeance')!;
    due.required = true;
    const make = (days: number | null): FlowSpec => ({ ...base, then: [{ kind: 'create', typeKey: 'action', title: 'x', days, samePerson: false, child: false }] });
    expect(flowProblem(make(null), strict)).toContain(due.label);
    expect(flowProblem(make(3), strict)).toBeNull();
  });
  it('une règle de la méthode sur l’échéance se juge avec la date que l’élément aura', () => {
    const dated = structuredClone(def);
    const type = dated.objectTypes.find((t) => t.key === 'action')!;
    type.rules = [...(type.rules ?? []), { key: 'annee', severity: 'error', message: 'Pas avant 2027.', condition: { op: 'gte', field: 'echeance', value: '2027-01-01' } }];
    const make = (days: number): FlowSpec => ({ ...base, then: [{ kind: 'create', typeKey: 'action', title: 'x', days, samePerson: false, child: false }] });
    expect(flowProblem(make(3), dated, '2026-12-24')).toContain('Pas avant 2027.');
    expect(flowProblem(make(20), dated, '2026-12-24')).toBeNull();
    expect(creatableTypes(dated, '2027-06-01').map((t) => t.key)).toContain('action');
  });
});

describe('phrase montrée', () => {
  it('une échéance ouvre la phrase ; ailleurs « Quand…, alors… »', () => {
    const say = (when: FlowSpec['when']) => {
      const p = flowSentence({ ...base, when, then: [{ kind: 'remind', text: 'x' }] }, def);
      return `${p.when}, ${p.then.join(', puis ')}`;
    };
    expect(say({ kind: 'due', days: -3 })).toBe('3 jours avant l’échéance d’un élément « Action », me prévenir : « x »');
    expect(say({ kind: 'due', days: 0 })).toBe('Le jour de l’échéance d’un élément « Action », me prévenir : « x »');
    expect(say({ kind: 'created' })).toBe('Quand un élément « Action » est créé, alors me prévenir : « x »');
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
    expect(refit(spec, def)).toEqual(spec);
    expect(refit({ ...spec, typeKey: decision.key }, def).then).toEqual([{ kind: 'comment', text: 'Vu' }]);
  });
  it('les choix dépendent du type, une case part de « non »', () => {
    expect(triggerChoices(def, action).map((c) => c.kind)).toEqual(['created', 'state', 'field', 'due', 'children']);
    expect(startValue({ key: 'x', label: 'X', type: 'boolean' })).toBe(false);
    expect(startValue(undefined)).toBe(null);
  });
});

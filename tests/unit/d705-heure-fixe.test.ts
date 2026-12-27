/** D-705 à D-707 : moments d'un automatisme à heure fixe, « sinon », message préparé ; règles et phrases, sans base. */
import { describe, expect, it } from 'vitest';
import { FlowSpecSchema, type FlowRhythm, type FlowSpec } from '../../src/core/contracts/api/flows';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { lastTime, localMinute, nextTime, rhythmText } from '../../src/core/domain/flow-times';
import { conditionHolds, fillText, flowProblem, flowRecipes, NO_ITEM } from '../../src/core/domain/flows';
import { flowText } from '../../src/core/domain/method-flows';
import { actionChoices, checkSpec, newAction, newTrigger, refit, refitter } from '../../src/renderer/features/flows/flow-draft';

const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
const lundi: FlowRhythm = { unit: 'week', days: [0] };
const mois = (day: number): FlowRhythm => ({ unit: 'month', day });
const once: FlowSpec = { typeKey: 'action', when: { kind: 'schedule', every: lundi, at: '09:00', each: false }, only: [], then: [{ kind: 'remind', text: 'Point' }] };
const each: FlowSpec = { ...once, when: { kind: 'schedule', every: lundi, at: '09:00', each: true } };

describe('moments', () => {
  // Le 4 janvier 2027 est un lundi.
  it.each([
    [lundi, '09:00', '2027-01-04T08:59', '2026-12-28T09:00', '2027-01-04T09:00'],
    [lundi, '09:00', '2027-01-04T09:00', '2027-01-04T09:00', '2027-01-11T09:00'],
    [{ unit: 'week', days: [0, 4] }, '14:30', '2027-01-06T10:00', '2027-01-04T14:30', '2027-01-08T14:30'],
    [mois(1), '08:00', '2027-01-04T08:00', '2027-01-01T08:00', '2027-02-01T08:00'],
    [mois(31), '08:00', '2027-02-10T08:00', '2027-01-31T08:00', '2027-02-28T08:00'], // mois court : son dernier jour
    [mois(30), '08:00', '2028-02-29T07:00', '2028-01-30T08:00', '2028-02-29T08:00'], // année bissextile
    [mois(28), '08:00', '2028-02-29T07:00', '2028-02-28T08:00', '2028-03-28T08:00'],
    [mois(1), '00:00', '2027-01-31T23:59', '2027-01-01T00:00', '2027-02-01T00:00'],
  ] as [FlowRhythm, string, string, string, string][])('%o à %s, le %s', (every, at, now, last, next) => {
    expect(lastTime(every, at, now)).toBe(last);
    expect(nextTime(every, at, now)).toBe(next);
  });
  it('à l’heure du poste', () => {
    expect(localMinute(new Date(2027, 0, 4, 9, 5, 59))).toBe('2027-01-04T09:05');
  });
  it('se disent en français', () => {
    expect([rhythmText(lundi, '09:00'), rhythmText({ unit: 'week', days: [0, 2, 4] }, '08:30'), rhythmText({ unit: 'week', days: [0, 1, 2, 3, 4] }, '18:05')]).toEqual(['chaque lundi à 9 h', 'chaque lundi, mercredi et vendredi à 8 h 30', 'du lundi au vendredi à 18 h 05']);
    expect([rhythmText(mois(1), '00:00'), rhythmText(mois(15), '12:00'), rhythmText(mois(31), '09:00')]).toEqual(['le 1er de chaque mois à 0 h', 'le 15 de chaque mois à 12 h', 'le dernier jour de chaque mois à 9 h']);
  });
});

describe('forme et règles', () => {
  it('un rythme sans jour, en double ou dans le désordre, une heure fausse : refusés', () => {
    const forme = (every: unknown, at = '09:00') => FlowSpecSchema.safeParse({ ...once, when: { kind: 'schedule', every, at, each: false } }).success;
    expect(forme(lundi)).toBe(true);
    for (const days of [[], [1, 1], [3, 0], [7]]) expect(forme({ unit: 'week', days }), String(days)).toBe(false);
    expect(forme(mois(0))).toBe(false);
    for (const at of ['', '24:00', '9:00']) expect(forme(lundi, at), at).toBe(false);
  });
  it('sans élément : ni condition, ni geste sur un élément, ni repère d’élément', () => {
    expect(flowProblem(once, def)).toBeNull();
    expect(flowProblem({ ...once, typeKey: 'disparu' }, def)).toBeNull();
    expect(flowProblem({ ...once, only: [{ kind: 'late', is: true }] }, def)).toContain('condition');
    expect(flowProblem({ ...once, then: [{ kind: 'comment', text: 'x' }] }, def)).toBe(NO_ITEM);
    expect(flowProblem({ ...once, then: [{ kind: 'create', typeKey: 'action', title: 'x', days: null, samePerson: false, child: true }] }, def)).toBe(NO_ITEM);
    expect(flowProblem({ ...once, then: [{ kind: 'message', subject: 'Point du {date}', body: 'Voir {titre}' }] }, def)).toContain('{date}');
    expect(flowProblem({ ...once, then: [{ kind: 'message', subject: 'Point du {date}', body: '{{retards}}' }] }, def)).toBeNull();
  });
  it('« sinon » demande une condition, et ses gestes sont contrôlés', () => {
    const sinon: FlowSpec['otherwise'] = [{ kind: 'comment', text: 'x' }];
    expect(flowProblem({ ...each, otherwise: sinon }, def)).toContain('Sinon');
    expect(flowProblem({ ...each, only: [{ kind: 'late', is: true }], otherwise: sinon }, def)).toBeNull();
    expect(flowProblem({ ...each, only: [{ kind: 'late', is: true }], otherwise: [{ kind: 'state', to: 'inconnu' }] }, def)).toContain('statut');
  });
  it('phrase entière', () => {
    const label = def.objectTypes.find((t) => t.key === 'action')!.label;
    expect(flowText({ ...each, only: [{ kind: 'late', is: true }], then: [{ kind: 'message', subject: 'Relance', body: 'x' }], otherwise: [{ kind: 'comment', text: 'Tout va bien' }] }, def)).toBe(
      `Chaque lundi à 9 h, pour chaque élément « ${label} » encore ouvert, si son échéance est dépassée, préparer le message « Relance » ; sinon, écrire « Tout va bien ».`.replace('écrire « Tout va bien »', flowText({ ...each, then: [{ kind: 'comment', text: 'Tout va bien' }] }, def).split('encore ouvert, ')[1]!.slice(0, -1)),
    );
  });
  it('retard : la condition se lit à la demande', () => {
    const item = { state: null, fields: {} };
    expect(conditionHolds({ kind: 'late', is: true }, item, () => true)).toBe(true);
    expect(conditionHolds({ kind: 'late', is: false }, item, () => true)).toBe(false);
  });
  it('{date} est remplacé, {{date}} reste au message', () => {
    expect(fillText('Point du {date}, {{date}}, {titre}', null, null, '2027-01-04')).toBe('Point du 04/01/2027, {{date}}, {titre}');
    expect(fillText('{titre} : {{titre}}', { title: 'Un', ref: 'A-1' }, null)).toBe('Un : {{titre}}');
  });
  it('les modèles prêts de chaque méthode sont permis', () => {
    for (const m of BUILTIN_METHODS) for (const r of flowRecipes(m)) expect(checkSpec(r.spec, m), `${m.key} ${r.key}`).toMatchObject({ ok: true });
    expect(flowRecipes(def).map((r) => r.key)).toEqual(expect.arrayContaining(['weekly-late', 'weekly-report']));
  });
});

describe('saisie', () => {
  it('passer à une heure fixe garde ce qui reste permis', () => {
    const start: FlowSpec = { ...each, only: [{ kind: 'late', is: true }], then: [{ kind: 'comment', text: 'x' }, { kind: 'message', subject: 's', body: 'b' }], otherwise: [{ kind: 'comment', text: 'y' }] };
    expect(refit(start, def)).toEqual(start);
    expect(refit({ ...start, when: newTrigger('schedule') }, def)).toEqual({ typeKey: 'action', when: newTrigger('schedule'), only: [], then: [{ kind: 'message', subject: 's', body: 'b' }] });
    expect(refit({ ...start, only: [], then: [{ kind: 'comment', text: 'x' }], when: newTrigger('schedule') }, def).then).toEqual([{ kind: 'remind', text: '' }]);
    // Aucun jour coché : le reste de la saisie n'est pas perdu pour autant.
    expect(refit({ ...once, when: { kind: 'schedule', every: { unit: 'week', days: [] }, at: '09:00', each: false } }, def).then).toEqual(once.then);
  });
  it('essayer une heure fixe puis revenir ne perd rien, sauf si la suite a été retouchée', () => {
    const start: FlowSpec = { ...each, when: { kind: 'due', days: 1 }, only: [{ kind: 'late', is: true }], then: [{ kind: 'comment', text: 'x' }], otherwise: [{ kind: 'comment', text: 'y' }] };
    const change = refitter(def);
    const fixe = change(start, { when: once.when });
    expect(fixe.only).toEqual([]);
    expect(change(fixe, { when: start.when })).toEqual(start);
    const retouche: FlowSpec = { ...change(start, { when: once.when }), then: [{ kind: 'remind', text: 'À moi' }] };
    expect(change(retouche, { when: start.when })).toEqual({ ...start, only: [], then: retouche.then, otherwise: undefined });
  });
  it('une fois pour le projet : un type retiré de la méthode n’empêche pas d’enregistrer', () => {
    expect(checkSpec({ ...once, typeKey: 'disparu' }, def)).toMatchObject({ ok: true });
  });
  it('gestes proposés sans élément', () => {
    expect(actionChoices(def, null).map((c) => c.kind)).toEqual(['remind', 'message', 'create']);
    expect(newAction('create', def, null)).toMatchObject({ samePerson: false, child: false });
  });
});

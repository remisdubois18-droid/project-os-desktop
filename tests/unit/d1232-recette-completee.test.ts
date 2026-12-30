/** D-1232 (MC-05) : une recette sans campagnes les reçoit d'un geste, reliées à ses propres exigences et cas de test. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareSemver } from '../../src/core/domain/semver';
import { simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { caseFollow } from '../../src/core/quality/case-follow';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { addSpace, addSpaces, spaceAdditions } from '../../src/core/spaces/add';
import { PROJECT_SPACES } from '../../src/core/spaces/catalog';
import { newerSettings } from '../../src/core/studio/newer-settings';
import { item } from '../fixtures/bao14/items';

const space = (id: string) => PROJECT_SPACES.find((s) => s.id === id)!;
const campaigns = space('campaigns');
const version = (key: string, v?: string): MethodDefinition => {
  const all = METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === key).sort((a, b) => compareSemver(a.version, b.version));
  return v ? all.find((d) => d.version === v)! : all.at(-1)!;
};
const reference = (def: MethodDefinition, type: string, field: string) => def.objectTypes.find((t) => t.key === type)!.fields.find((f) => f.key === field)?.refType;

describe('D-1232 — « Recette : campagnes et résultats »', () => {
  it('Cycle en V : la 2.7.0 les a d’office, la 2.6.0 les reçoit, avec ses cas de test et ses anomalies gardés', () => {
    expect(campaigns.isPresent(version('pret.cycle_v'), 'pret.cycle_v')).toBe(true);
    const before = version('pret.cycle_v', '2.6.0');
    expect(campaigns.isPresent(before, before.key)).toBe(false);
    expect(space('quality').isPresent(before, before.key)).toBe(true);
    const { definition, refusal } = addSpace(before, before.key, campaigns);
    expect(refusal).toBeNull();
    expect(spaceAdditions(before, definition!)).toEqual({ types: ['Campagnes de recette', 'Exécutions'], fields: [] });
    expect(reference(definition!, 'execution', 'cas_de_test')).toBe('cas_test');
    expect(resolveQualityConfig(definition!)).toMatchObject({
      issues: [],
      config: { tests: { typeKey: 'cas_test', requirementField: 'exigence' }, anomalies: { linkField: 'cas_test' }, campaigns: { typeKey: 'campagne' }, executions: { typeKey: 'execution', testField: 'cas_de_test' } },
    });
    expect(newerSettings('quality', before, version('pret.cycle_v'))).toEqual(['les campagnes']);
  });

  it('une méthode qui n’a que des exigences reçoit aussi des cas de test, reliés à elles', () => {
    const before = version('pret.agilepm');
    const { definition } = addSpace(before, before.key, campaigns);
    expect(resolveQualityConfig(definition!)).toMatchObject({ issues: [], config: { requirements: { typeKey: 'exigence' }, tests: { typeKey: 'cas_de_test', requirementField: 'exigence' } } });
    expect(reference(definition!, 'cas_de_test', 'exigence')).toBe('exigence');
  });

  it('sans recette, c’est « Recette » qu’il faut ajouter, et elle les comprend', () => {
    expect(addSpace(simpleMethod, simpleMethod.key, campaigns).refusal).toBe('Ajoutez « Recette » : cette rubrique les comprend déjà.');
    const { definition, refusal } = addSpaces(simpleMethod, simpleMethod.key, ['quality', 'campaigns']);
    expect(refusal).toBeNull();
    expect(campaigns.isPresent(definition!, simpleMethod.key)).toBe(true);
  });

  it('un type « Cas de test » que la recette ne désigne pas : refusé plutôt que doublé', () => {
    const before = version('pret.cycle_v', '2.5.0');
    expect(addSpace(before, before.key, campaigns).refusal).toBe('La méthode a déjà un type « Cas de test », réglé autrement : ajoutez cette rubrique dans Méthodes.');
  });
});

describe('D-1232 — un cas de test suit son dernier résultat', () => {
  const def = version('pret.cycle_v');
  const config = resolveQualityConfig(def).config!;
  const test = (state: string, fields = {}) => item('T', 'cas_test', state, { niveau: 'unitaire', ...fields });
  const run = (state: string, resultat_obtenu: string | null = 'Vu') => item('X', 'execution', state, { cas_test: 'T', campagne: 'C', resultat_obtenu });
  const follow = (d: MethodDefinition, e: ReturnType<typeof run>, t: ReturnType<typeof test>) => caseFollow(d, resolveQualityConfig(d).config!, [t, item('C', 'campagne', 'en_cours')], e, t, '2027-03-01');

  it('réussi ou en échec, en un ou deux passages ; à rejouer ou abandonné, rien ne bouge', () => {
    expect(follow(def, run('reussie'), test('a_executer'))).toMatchObject({ move: { fields: { resultat_obtenu: 'Vu' }, path: ['reussi'] } });
    expect(follow(def, run('en_echec'), test('reussi', { resultat_obtenu: 'Bon' }))).toMatchObject({ move: { path: ['a_executer', 'en_echec'] } });
    expect(follow(def, run('reussie'), test('reussi', { resultat_obtenu: 'Vu' }))).toBeNull();
    expect(follow(def, run('a_executer'), test('reussi'))).toBeNull();
    expect(follow(def, run('reussie'), test('abandonne'))).toBeNull();
    expect(config.tests!.failedStates).toEqual(['en_echec']);
  });

  it('un passage réservé, ou une condition que l’exécution ne remplit pas : le cas de test reste, avec la raison', () => {
    const reserved = structuredClone(def) as MethodDefinition;
    for (const t of reserved.workflows.find((w) => w.key === 'cas_test')!.transitions!) t.otherPerson = true;
    expect(follow(reserved, run('reussie'), test('a_executer'))).toMatchObject({ kept: { id: 'T' }, why: '' });
    expect(follow(def, run('reussie', null), test('a_executer'))).toMatchObject({ kept: { id: 'T' }, why: 'Notez le résultat obtenu.' });
  });

  it('une campagne plus récente ne compte que si ce test y est noté, et si elle n’est pas abandonnée', () => {
    const after = (state: string, recent: string) => {
      const [t, e] = [test('a_executer'), run('reussie')];
      const items = [t, item('C', 'campagne', 'en_cours', { fin: '2027-02-01' }), item('C2', 'campagne', recent, { fin: '2027-03-01' }), item('X2', 'execution', state, { cas_test: 'T', campagne: 'C2', resultat_obtenu: 'Non' })];
      return caseFollow(def, config, items, e, t, '2027-03-01');
    };
    expect(def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'campagne')!.workflow)!.states.map((s) => s.key)).toEqual(expect.arrayContaining(['preparee', 'en_cours', 'abandonnee']));
    expect(after('a_executer', 'preparee')).toMatchObject({ move: { path: ['reussi'] } });
    expect(after('en_echec', 'abandonnee')).toMatchObject({ move: { path: ['reussi'] } });
    expect(after('en_echec', 'en_cours')).toMatchObject({ kept: { id: 'T' }, why: 'il suit une campagne plus récente.' });
  });

  it('deux façons de réussir : celle qui a été notée, sinon la première de la méthode ; jamais une autre', () => {
    const two = structuredClone(def) as MethodDefinition;
    const flow = (key: string) => two.workflows.find((w) => w.key === two.objectTypes.find((t) => t.key === key)!.workflow)!;
    const add = (type: string, from: string, key: string, first: boolean) => {
      const w = flow(type);
      const state = { ...w.states.find((s) => s.key === from)!, key, label: 'Réussi avec réserve' };
      if (first) w.states.unshift(state);
      else w.states.push(state);
      const copies = w.transitions!.filter((t) => t.to === from).map((t) => ({ ...t, to: key }));
      w.transitions = first ? [...copies, ...w.transitions!] : [...w.transitions!, ...copies];
    };
    // Le statut « avec réserve » vient d'abord dans la liste des statuts, mais la recette le nomme en second.
    add('cas_test', 'reussi', 'reussi_reserve', true);
    add('execution', 'reussie', 'avec_reserve', false);
    const quality = (two.modules as Record<string, { tests: { passedStates: string[] }; executions: { passedStates: string[] } }>).quality!;
    quality.tests.passedStates = ['reussi', 'reussi_reserve'];
    quality.executions.passedStates = ['reussie', 'avec_reserve'];
    expect(follow(two, run('reussie'), test('a_executer'))).toMatchObject({ move: { path: ['reussi'] } });
    expect(follow(two, run('avec_reserve'), test('a_executer'))).toMatchObject({ move: { path: ['reussi_reserve'] } });
    // Fermé : le cas de test reste, il ne prend pas l'autre.
    for (const t of flow('cas_test').transitions!) if (t.to === 'reussi_reserve') t.otherPerson = true;
    expect(follow(two, run('avec_reserve'), test('a_executer'))).toMatchObject({ kept: { id: 'T' } });
  });
});

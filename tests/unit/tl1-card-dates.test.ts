/** TL1, étape 2 : « échéance dépassée » d'une carte sans étapes (fonction pure du noyau, D-66 : indication du tableau, jamais un retard du projet). */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { cardDatePassedIds } from '../../src/core/domain/card-dates';
import { boardMethod_1_2_0, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';

const TODAY = '2026-10-30';
const card = (id: string, fields: Record<string, unknown>, extra: Partial<Item> = {}, typeKey = 'carte'): Item =>
  ({ id, typeKey, state: '', deletedAt: null, fields, ...extra }) as unknown as Item;
const none = new Set<string>();
const ids = (items: Item[], opts: { done?: string[]; readable?: boolean; late?: string[]; today?: string; def?: typeof boardMethod_1_2_0 } = {}) =>
  [...cardDatePassedIds(opts.def ?? boardMethod_1_2_0, items, opts.today ?? TODAY, new Set(opts.done ?? []), opts.readable ?? true, new Set(opts.late ?? []))].sort();

describe('cardDatePassedIds', () => {
  it('retient une carte sans étapes dont l’échéance est strictement avant aujourd’hui (le jour même : non)', () => {
    const items = [card('a', { echeance: '2026-10-29' }), card('b', { echeance: '2026-10-30' }), card('c', { echeance: '2026-11-01' }), card('d', {})];
    expect(ids(items)).toEqual(['a']);
  });
  it('lit « due » puis « date » (comme le filtre et la carte)', () => {
    const def = structuredClone(boardMethod_1_2_0);
    def.objectTypes[0]!.roles = { ...def.objectTypes[0]!.roles, due: 'debut' };
    expect(ids([card('a', { debut: '2026-10-01', echeance: '2026-12-01' })], { def })).toEqual(['a']);
  });
  it('ignore une date mal formée ou absente', () => {
    expect(ids([card('a', { echeance: '2026-02-31' }), card('b', { echeance: 'demain' }), card('c', { echeance: 42 })])).toEqual([]);
  });
  it('exclut la carte cochée « Terminé » et la carte supprimée', () => {
    const items = [card('a', { echeance: '2026-10-01' }), card('b', { echeance: '2026-10-01' }), card('c', { echeance: '2026-10-01' }, { deletedAt: '2026-10-02T00:00:00Z' })];
    expect(ids(items, { done: ['b'] })).toEqual(['a']);
  });
  it('marque « Terminé » non lisible ou non chargée : ensemble vide', () => {
    expect(ids([card('a', { echeance: '2026-10-01' })], { readable: false })).toEqual([]);
  });
  it('aucune double marque : une carte déjà en retard pour le cockpit est exclue', () => {
    expect(ids([card('a', { echeance: '2026-10-01' }), card('b', { echeance: '2026-10-01' })], { late: ['a'] })).toEqual(['b']);
  });
  it('un type à étapes n’est jamais concerné', () => {
    const items = [card('a', { echeance: '2026-10-01' }, {}, 'action')];
    expect(ids(items, { def: simpleMethod_1_6_0 as never })).toEqual([]);
  });
  it('est pure : « aujourd’hui » est un paramètre, l’appel répété rend le même résultat', () => {
    const items = [card('a', { echeance: '2026-10-29' })];
    expect(ids(items, { today: '2026-10-29' })).toEqual([]);
    expect(ids(items, { today: '2026-10-30' })).toEqual(['a']);
    expect(ids(items)).toEqual(ids(items));
    void none;
  });
});

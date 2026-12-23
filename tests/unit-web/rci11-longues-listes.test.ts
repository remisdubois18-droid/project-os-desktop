/** RCI-11 : place d'un dépôt dans une colonne affichée en partie, et lignes redessinées seulement quand leur contenu change. */
import { describe, expect, it } from 'vitest';
import { sameProps } from '../../src/renderer/components/stable-callbacks';
import { indexInColumn } from '../../src/renderer/features/projects/views/kanban-order';

const cards = (...ids: string[]) => ids.map((id) => ({ id }));

describe('indexInColumn', () => {
  const shown = cards('a', 'b', 'c', 'd', 'e');
  it.each([
    ['colonne entière affichée', 1, shown, null, 1],
    ['après la dernière carte affichée : juste après elle, pas en fin de colonne', 2, cards('a', 'b'), null, 2],
    ['carte glissée exclue des deux comptes', 2, cards('a', 'b', 'c'), 'a', 2],
    ['carte épinglée au loin, affichée après la tranche', 2, cards('a', 'b', 'e'), null, 4],
    ['après la carte épinglée', 3, cards('a', 'b', 'e'), null, 5],
    ['colonne d’arrivée vide', 0, [], 'z', 0],
  ] as const)('%s', (_label, index, boxes, dragged, expected) => {
    expect(indexInColumn(index, boxes, shown, dragged)).toBe(expected);
  });
});

describe('sameProps', () => {
  const card = (over: object = {}) => ({ item: { id: '1', title: 'Un', fields: { charge: 3, tags: ['a'] } }, limit: undefined, ...over });
  it('même contenu relu dans un objet neuf : rien à redessiner', () => {
    expect(sameProps(card(), card())).toBe(true);
  });
  it.each([
    ['valeur profonde', { item: { id: '1', title: 'Un', fields: { charge: 4, tags: ['a'] } } }],
    ['liste plus longue', { item: { id: '1', title: 'Un', fields: { charge: 3, tags: ['a', 'b'] } } }],
    ['champ en plus', { extra: 1 }],
    ['champ vidé', { item: null }],
    ['liste au lieu d’un objet', { item: ['1'] }],
  ])('%s : la ligne est redessinée', (_label, over) => {
    expect(sameProps<object>(card(), card(over))).toBe(false);
    expect(sameProps<object>(card(over), card())).toBe(false);
  });
  it('versions successives d’une même donnée : une fois reconnues égales, elles ne sont plus parcourues', () => {
    let reads = 0;
    const version = () => ({ def: Object.defineProperty({ b: 2 }, 'a', { enumerable: true, get: () => (reads++, 1) }) });
    const [v1, v2, v3] = [version(), version(), version()];
    expect([sameProps(v1, v2), sameProps(v2, v3)]).toEqual([true, true]);
    reads = 0;
    expect([sameProps({ def: v1.def }, { def: v3.def }), sameProps({ def: v3.def }, { def: v2.def })]).toEqual([true, true]);
    expect(reads).toBe(0);
  });
  it('champ absent et champ indéfini ne se confondent pas', () => {
    expect(sameProps<object>({ a: undefined }, { b: undefined })).toBe(false);
  });
  it('ensemble, table, fonction : comparés par identité', () => {
    const shared = new Set(['a']);
    expect(sameProps({ s: shared }, { s: shared })).toBe(true);
    expect(sameProps({ s: new Set(['a']) }, { s: new Set(['b']) })).toBe(false);
    expect(sameProps({ f: () => 1 }, { f: () => 1 })).toBe(false);
  });
});

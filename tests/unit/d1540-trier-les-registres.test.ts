/** Tri d'un registre par ses titres (D-1540) : ordre français, vides à la fin, retour à l'ordre de départ, tris ajoutés. */
import { describe, expect, it } from 'vitest';
import { nextSorts, sortRows, type SortColumns } from '../../src/core/domain/table-sort';

interface Row {
  ref: string;
  amount: number | null;
  cost?: readonly [string, number];
}
const rows: Row[] = [
  { ref: 'BUD-10', amount: 5 },
  { ref: 'BUD-2', amount: null },
  { ref: 'bud-1', amount: 5 },
  { ref: 'BUD-3', amount: 40 },
];
const columns: SortColumns<Row> = { ref: { value: (r) => r.ref }, amount: { value: (r) => r.amount, first: -1 }, cost: { value: (r) => r.cost } };
const refs = (list: readonly Row[]) => list.map((r) => r.ref);

describe('sortRows', () => {
  it('range les références par leur nombre, sans tenir compte des majuscules', () => {
    expect(refs(sortRows(rows, [{ key: 'ref', dir: 1 }], columns))).toEqual(['bud-1', 'BUD-2', 'BUD-3', 'BUD-10']);
  });
  it('laisse les lignes sans valeur à la fin dans les deux sens, et garde l’ordre reçu à égalité', () => {
    expect(refs(sortRows(rows, [{ key: 'amount', dir: -1 }], columns))).toEqual(['BUD-3', 'BUD-10', 'bud-1', 'BUD-2']);
    expect(refs(sortRows(rows, [{ key: 'amount', dir: 1 }], columns))).toEqual(['BUD-10', 'bud-1', 'BUD-3', 'BUD-2']);
  });
  it('un second tri départage le premier', () => {
    expect(refs(sortRows(rows, [{ key: 'amount', dir: -1 }, { key: 'ref', dir: 1 }], columns))).toEqual(['BUD-3', 'bud-1', 'BUD-10', 'BUD-2']);
  });
  it('ne mêle pas deux devises', () => {
    const list: Row[] = [{ ref: 'a', amount: 0, cost: ['USD', 1] }, { ref: 'b', amount: 0, cost: ['EUR', 900] }, { ref: 'c', amount: 0, cost: ['EUR', 20] }];
    expect(refs(sortRows(list, [{ key: 'cost', dir: 1 }], columns))).toEqual(['c', 'b', 'a']);
  });
  it('ignore une colonne absente et ne modifie pas la liste reçue', () => {
    expect(sortRows(rows, [{ key: 'partie', dir: 1 }], columns)).toBe(rows);
    const before = refs(rows);
    sortRows(rows, [{ key: 'ref', dir: 1 }], columns);
    expect(refs(rows)).toEqual(before);
  });
});

describe('nextSorts', () => {
  it('un clic, puis l’autre sens, puis l’ordre de départ', () => {
    const one = nextSorts([], 'amount', false, -1);
    expect(one).toEqual([{ key: 'amount', dir: -1 }]);
    const two = nextSorts(one, 'amount', false, -1);
    expect(two).toEqual([{ key: 'amount', dir: 1 }]);
    expect(nextSorts(two, 'amount', false, -1)).toEqual([]);
  });
  it('un clic sur une autre colonne remplace ; avec Maj, il s’ajoute, trois au plus', () => {
    const a = nextSorts([], 'a', false);
    expect(nextSorts(a, 'b', false)).toEqual([{ key: 'b', dir: 1 }]);
    const three = nextSorts(nextSorts(a, 'b', true), 'c', true);
    expect(three.map((s) => s.key)).toEqual(['a', 'b', 'c']);
    expect(nextSorts(three, 'd', true).map((s) => s.key)).toEqual(['a', 'b', 'd']);
    expect(nextSorts(nextSorts(three, 'b', true), 'b', true).map((s) => s.key)).toEqual(['a', 'c']);
  });
});

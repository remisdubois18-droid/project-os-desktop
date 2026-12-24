/** Versions d'un document faites en même temps (D-538) : lesquelles la version en cours ne reprend pas. */
import { describe, expect, it } from 'vitest';
import { apartVersions, isStraight, NO_BASE, type LineageVersion } from '../../src/core/documents/lineage';

const v = (id: string, base: string | null, sha256 = id): LineageVersion => ({ id, version: 0, base, sha256 });
const suite = (...rows: LineageVersion[]) => rows.map((r, i) => ({ ...r, version: i + 1 }));
const aPart = (rows: LineageVersion[], ...liens: [string, string][]) => apartVersions(rows, liens.map(([version, seen]) => ({ version, seen }))).map((a) => [a.id, a.common]);

describe('Versions faites en même temps', () => {
  it('une suite simple, ou d’avant ce suivi, n’a rien à part', () => {
    for (const rows of [suite(v('a', NO_BASE), v('b', 'a'), v('c', 'b')), suite(v('a', null), v('b', null), v('c', 'b')), []]) {
      expect(isStraight(rows)).toBe(true);
      expect(aPart(rows)).toEqual([]);
    }
  });
  it('deux versions parties de la même : celle qui n’est pas en cours est à part', () => {
    expect(aPart(suite(v('a', NO_BASE), v('b', 'a'), v('c', 'a')))).toEqual([['b', 'a']]);
  });
  it('une branche à part se montre par sa dernière version', () => {
    expect(aPart(suite(v('a', NO_BASE), v('b', 'a'), v('c', 'b'), v('d', 'a')))).toEqual([['c', 'a']]);
  });
  it('deux premières versions n’ont rien en commun', () => {
    expect(aPart(suite(v('a', NO_BASE), v('b', NO_BASE)))).toEqual([['a', null]]);
  });
  it('un même contenu n’est pas montré', () => {
    expect(aPart(suite(v('a', NO_BASE), v('b', 'a', 'x'), v('c', 'a', 'x')))).toEqual([]);
  });
  it('une fusion, ou « vu », règle la question ; une suite de la branche à part la rouvre', () => {
    const rows = suite(v('a', NO_BASE), v('b', 'a'), v('c', 'a'));
    expect(aPart(rows, ['c', 'b'])).toEqual([]);
    expect(aPart([...rows, { ...v('d', 'c'), version: 4 }], ['c', 'b'])).toEqual([]);
    expect(aPart([...rows, { ...v('d', 'b'), version: 4 }], ['c', 'b'])).toEqual([['c', 'b']]);
    // Dit dans les deux sens par deux personnes : réglé, sans tourner en rond.
    expect(aPart(rows, ['c', 'b'], ['b', 'c'])).toEqual([]);
  });
  it('une version de départ effacée laisse voir les deux branches, sans inventer d’écart dans une suite', () => {
    expect(aPart(suite(v('a', NO_BASE), v('c', 'b'), v('d', 'c')))).toEqual([]);
    expect(aPart(suite(v('a', NO_BASE), v('c', 'b'), v('d', 'b')))).toEqual([['c', 'a']]);
  });
});

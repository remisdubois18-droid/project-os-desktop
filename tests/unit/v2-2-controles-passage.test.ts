/**
 * V2-2 (D-216) — le texte d’un contrôle de passage d’étape s’accorde au nombre (jamais « (s) ») ; les formes enregistrées avant
 * (avec « (s) ») restent reconnues comme textes de contrôle d’éléments (décisions de jalon déjà écrites).
 */
import { describe, expect, it } from 'vitest';
import { isItemCheckDetail, partialCheckDetail, type CheckCoverage } from '../../src/core/domain/phases';

const all = (ids: string[], matchingIds: string[]): CheckCoverage => ({ kind: 'all_items', ids, matchingIds, min: 0 });
const min = (ids: string[], matchingIds: string[], n: number): CheckCoverage => ({ kind: 'min_items', ids, matchingIds, min: n });
const INCOMPLETE = ' Vérification incomplète : votre compte ne lit pas tous les éléments concernés.';

describe('V2-2 : accord des contrôles de passage', () => {
  it('« conforme » : 1 puis plusieurs', () => {
    expect(partialCheckDetail(all(['a'], ['a']), new Set(['a']))).toBe(`1 élément sur 1 remplit la condition.${INCOMPLETE}`);
    expect(partialCheckDetail(all(['a', 'b'], ['a']), new Set(['a', 'b']))).toBe(`1 élément sur 2 remplit la condition.${INCOMPLETE}`);
  });
  it('« attendu » et « élément » : 1 puis plusieurs', () => {
    expect(partialCheckDetail(min(['a'], ['a'], 1), new Set(['a']))).toBe(`1 élément pour 1 attendu.${INCOMPLETE}`);
    expect(partialCheckDetail(min(['a', 'b'], ['a', 'b'], 2), new Set(['a', 'b']))).toBe(`2 éléments pour 2 attendus.${INCOMPLETE}`);
  });
  it('les formes nouvelles et anciennes sont reconnues', () => {
    for (const d of ['1 sur 1 conforme.', '2 sur 3 conformes.', '1 élément pour 1 attendu.', '2 éléments pour 3 attendus.', '1 sur 1 conforme(s).', '2 élément(s) pour 1 attendu(s).', 'Aucun élément concerné.', '1 élément sur 3 remplit la condition.', '2 éléments sur 3 remplissent la condition.', 'Aucun élément sur 2 ne remplit la condition.']) {
      expect(isItemCheckDetail(d), d).toBe(true);
    }
    expect(isItemCheckDetail('2 sur 3 conformes de trop.')).toBe(false);
  });
});

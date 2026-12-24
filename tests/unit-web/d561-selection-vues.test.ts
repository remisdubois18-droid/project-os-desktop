/** D-561 — choix de lignes (Majuscule) et vues enregistrées d'une liste. */
import { describe, expect, it } from 'vitest';
import { selectionAfter } from '../../src/renderer/features/projects/tasks/list-edit';
import { withSaved } from '../../src/renderer/features/projects/tasks/use-list-display';

describe('sélection et vues enregistrées', () => {
  it('Majuscule prend la plage', () => {
    const shown = ['a', 'b', 'c', 'd'];
    expect([...selectionAfter(new Set(['a']), shown, 'c', true, 'a', true)]).toEqual(['a', 'b', 'c']);
    expect([...selectionAfter(new Set(shown), shown, 'c', false, 'b', true)]).toEqual(['a', 'd']);
    expect([...selectionAfter(new Set(), shown, 'c', true, 'a', false)]).toEqual(['c']);
  });
  it('un nom déjà pris est remplacé ; vingt vues au plus', () => {
    const d = { columns: null, groupBy: 'none', sort: { key: 'ref', dir: 1 as const }, hideClosed: false };
    expect(withSaved([{ name: 'Retards', display: d }], ' retards ', { ...d, groupBy: 'due' })).toEqual([{ name: 'retards', display: { ...d, groupBy: 'due' } }]);
    expect(withSaved(Array.from({ length: 20 }, (_, i) => ({ name: `v${i}`, display: d })), 'de trop', d)).toBeNull();
  });
});

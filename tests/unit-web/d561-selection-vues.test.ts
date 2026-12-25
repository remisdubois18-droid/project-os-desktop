/** D-561 — choix de lignes (Majuscule) dans une liste. */
import { describe, expect, it } from 'vitest';
import { selectionAfter } from '../../src/renderer/features/projects/tasks/list-edit';

describe('sélection', () => {
  it('Majuscule prend la plage', () => {
    const shown = ['a', 'b', 'c', 'd'];
    expect([...selectionAfter(new Set(['a']), shown, 'c', true, 'a', true)]).toEqual(['a', 'b', 'c']);
    expect([...selectionAfter(new Set(shown), shown, 'c', false, 'b', true)]).toEqual(['a', 'd']);
    expect([...selectionAfter(new Set(), shown, 'c', true, 'a', false)]).toEqual(['c']);
  });
});

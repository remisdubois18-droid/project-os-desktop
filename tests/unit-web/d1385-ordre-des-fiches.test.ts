/** D-1385 : l'ordre des fiches est celui de ce que l'écran montre. */
import { expect, it } from 'vitest';
import { orderAround } from '../../src/renderer/features/projects/sheet-order';

const screen = (...marks: { itemId?: string; itemRef?: string }[]) => ({ querySelectorAll: () => marks.map((dataset) => ({ dataset })) }) as unknown as ParentNode;
const byRef = (ref: string) => ({ 'A-1': 'un', 'A-2': 'deux' })[ref];

it('lignes par référence et cartes par identifiant ; un élément montré deux fois ne compte qu’une fois', () => {
  expect(orderAround('un', screen({ itemRef: 'A-2' }, { itemId: 'trois' }, { itemRef: 'A-1' }, { itemId: 'trois' }), byRef)).toEqual(['deux', 'trois', 'un']);
});

it('un écran qui ne montre pas l’élément ne donne pas d’ordre', () => {
  expect(orderAround('quatre', screen({ itemRef: 'A-1' }, { itemRef: 'Z-9' }), byRef)).toEqual([]);
  expect(orderAround('un', null, byRef)).toEqual([]);
});

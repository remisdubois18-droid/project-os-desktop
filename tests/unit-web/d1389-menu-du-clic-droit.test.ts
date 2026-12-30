/** D-1389 : retrouver l'élément sous le clic droit, quel que soit l'affichage. */
import { expect, test } from 'vitest';
import { carrierOf } from '../../src/renderer/features/projects/item-menu/ItemMenu';

test('chaque affichage écrit l’élément à sa façon, le menu le retrouve', () => {
  expect(carrierOf({ itemId: 'i1', itemRef: 'A-1' })).toEqual({ id: 'i1', ref: 'A-1' });
  expect(carrierOf({ itemRef: 'A-1' })).toEqual({ id: undefined, ref: 'A-1' });
  expect(carrierOf({ planRow: 'i2' }).id).toBe('i2');
  expect(carrierOf({ spanOf: 'i3' }).id).toBe('i3');
  // La barre du Gantt (SVAR) écrit « : » devant l'identifiant.
  expect(carrierOf({ taskId: ':i4' }).id).toBe('i4');
  expect(carrierOf({})).toEqual({ id: undefined, ref: undefined });
});

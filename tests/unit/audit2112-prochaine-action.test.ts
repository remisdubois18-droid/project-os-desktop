/**
 * Audit du 21/12/2026 (ERG-11) : « Prochaine action » ne répète pas une action déjà « En retard » quand cet encart est montré ;
 * sans l'encart « En retard », la première action ouverte reste montrée. Même règle à l'écran et à l'export.
 */
import { describe, expect, it } from 'vitest';
import { shownNextAction } from '../../src/core/domain/cockpit';

const late = { id: 'a1', ref: 'A-1', title: 'En retard', date: '2020-01-15' } as never;
const next = { id: 'a2', ref: 'A-2', title: 'À venir', date: '2099-02-15' } as never;

describe('prochaine action montrée', () => {
  it('« En retard » montré : la première qui n’y est pas', () => {
    expect(shownNextAction({ nextAction: late, nextActionOnTime: next }, true)).toBe(next);
  });
  it('« En retard » absent (méthode ou disposition) : la première ouverte, même en retard', () => {
    expect(shownNextAction({ nextAction: late, nextActionOnTime: next }, false)).toBe(late);
    expect(shownNextAction({ nextAction: late, nextActionOnTime: null }, false)).toBe(late);
  });
  it('toutes en retard, « En retard » montré : aucune (l’écran renvoie à « En retard »)', () => {
    expect(shownNextAction({ nextAction: late, nextActionOnTime: null }, true)).toBeNull();
  });
});

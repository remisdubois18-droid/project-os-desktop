/** D-564 — « Annuler » d'un geste porte l'action suivante ; un geste qui n'a rien créé ne la vole pas au suivant. */
import { describe, expect, it } from 'vitest';
import { keepAdvance, linkAdvance, takeAdvance } from '../../src/renderer/features/projects/status-repeat/status-events';

describe('action suivante portée par un geste', () => {
  const info = { nextId: 'n', nextRev: 1 } as never;
  it('rangée pendant la publication, reprise une seule fois', async () => {
    const unlink = linkAdvance('a');
    expect(keepAdvance('a', Promise.resolve(info))).toBe(true);
    unlink();
    expect(await takeAdvance('a')).toBe(info);
    expect(await takeAdvance('a')).toBeNull();
  });
  it('rien de créé : le passage suivant, fait ailleurs, garde son propre « Annuler »', () => {
    linkAdvance('b')();
    expect(keepAdvance('b', Promise.resolve(info))).toBe(false);
  });
});

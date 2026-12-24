/** D-564 — « Annuler » d'un geste défait l'action suivante que ce geste-là a fait créer, jamais celle d'un autre. */
import { describe, expect, it } from 'vitest';
import { keepAdvance, publishStatusReached, publishUndoable, subscribeStatusReached } from '../../src/renderer/features/projects/status-repeat/status-events';

const event = (itemId: string) => ({ projectId: 'p', itemId, state: 'fait' });
/** L'écran qui crée l'action suivante, pour les seules actions `repeated`. */
const watch = (repeated: string[], kept: boolean[] = []) =>
  subscribeStatusReached(({ itemId, state }) => void (state === 'fait' && repeated.includes(itemId) && kept.push(keepAdvance(itemId, Promise.resolve({ nextId: `suite de ${itemId}` } as never)))));

describe('action suivante portée par un geste', () => {
  it('chaque geste reçoit la sienne ; sans répétition, rien', async () => {
    const off = watch(['a', 'b']);
    const made = [publishUndoable(event('a')), publishUndoable(event('b')), publishUndoable(event('c'))];
    off();
    expect(await Promise.all(made)).toEqual([{ nextId: 'suite de a' }, { nextId: 'suite de b' }, null]);
  });
  it('décocher la même action, puis annuler : l’avance du geste d’avant n’est pas touchée', async () => {
    const off = watch(['a']);
    await publishUndoable(event('a'));
    expect(await publishUndoable({ ...event('a'), state: 'a_faire' })).toBeNull();
    off();
  });
  it('un statut changé dans la fiche garde son propre « Annuler »', () => {
    const kept: boolean[] = [];
    const off = watch(['a'], kept);
    publishStatusReached(event('a'));
    off();
    expect(kept).toEqual([false]);
  });
});

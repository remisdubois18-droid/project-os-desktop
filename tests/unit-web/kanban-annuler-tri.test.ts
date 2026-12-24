/** « Annuler » un tri quand ses cartes ne sont plus dans la colonne (D-605) : une phrase le dit, et le message s'en va au lieu de rester sans effet. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const S = vi.hoisted(() => ({ sent: [] as string[], items: [] as Record<string, unknown>[] }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (m: string) => {
    if (m === 'board.get') return { columns: [{ id: 'c1', label: 'À faire', rank: 'a' }], placements: [] };
    if (m === 'items.list') return S.items;
    S.sent.push(m);
    return {};
  },
}));
const { columnGestures } = await import('../../src/renderer/features/projects/views/kanban-column-gestures');

const undo = { columnId: 'c1', label: 'À faire', criterion: 'title' as const, before: [{ itemId: 'a', rank: 'k' }, { itemId: 'b', rank: 'm' }] };
const dropped = vi.fn();
function restore() {
  const sort = { undo, restore: { current: null as null | ((u: typeof undo) => Promise<unknown>) }, dropUndo: dropped };
  const scope = { projectId: 'p', view: { key: 'kanban' }, def: { objectTypes: [] }, inBoard: () => true, archive: { archivedColumns: new Set(), archivedCards: new Set(), intakeId: null }, columns: [] };
  columnGestures(scope as never, { open: {}, work: {}, sort, focus: {} } as never);
  return sort.restore.current!(undo);
}

beforeEach(() => {
  S.sent = [];
  dropped.mockClear();
});

describe('annuler un tri', () => {
  it('plus aucune carte dans la colonne : rien n’est écrit, la phrase dit pourquoi', async () => {
    S.items = [];
    expect(await restore()).toEqual({ done: false, text: 'Rien n’a été annulé : aucune des cartes triées n’est encore dans la colonne « À faire ».' });
    expect(S.sent).toEqual([]);
    expect(dropped).toHaveBeenCalledWith(undo);
  });
  it('une carte partie : l’ordre d’avant revient pour l’autre, et la phrase la compte', async () => {
    S.items = [{ id: 'a', ref: 'A-1', typeKey: 'action', title: 'A', state: null, rank: 'z', fields: {}, createdAt: '', deletedAt: null }];
    expect(await restore()).toEqual({ done: true, text: 'Ordre d’avant rétabli dans la colonne « À faire ». 1 carte n’est plus dans la colonne : elle n’a pas été remise.' });
    expect(S.sent).toEqual(['board.sortColumn']);
  });
});

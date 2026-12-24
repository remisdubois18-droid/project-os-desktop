/** Encart « Cartes » du tableau de bord d'un tableau libre : il lit la case « Terminé » et l'archive, et le dit s'il n'a pas pu les lire. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boardMethod_1_2_0 as board } from '../../src/core/methods/builtin/board-1.2.0';
import { simpleMethod } from '../../src/core/methods/builtin';

type Query = { data?: unknown; error: { message: string } | null };
let answer: Query = { error: null };
let fetchers: (() => Promise<unknown>)[] = [];
vi.mock('../../src/renderer/api/hooks', async (original) => ({
  ...(await original<typeof import('../../src/renderer/api/hooks')>()),
  useQuery: (fetcher: () => Promise<unknown>) => {
    fetchers.push(fetcher);
    return { data: undefined, ...answer, loading: false, status: 'ready', reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<typeof import('../../src/renderer/api/client')>()),
  call: async (method: string) =>
    method === 'board.getDone' ? { projectId: 'p', done: [{ itemId: 'C-2', doneAt: '' }] } : { projectId: 'p', cards: [{ itemId: 'C-3' }], columns: [{ columnId: 'k', cardIds: ['C-4'] }] },
}));
const { ViewListCard } = await import('../../src/renderer/features/projects/CockpitView');

const cards = ['C-1', 'C-2', 'C-3', 'C-4'].map((id) => ({ id, ref: id, projectId: 'p', typeKey: 'carte', title: id, state: null, fields: {}, deletedAt: null }));
const html = (def = board, view = 'kanban', project: object = {}) =>
  renderToStaticMarkup(createElement(ViewListCard, { card: { kind: 'view', view, label: 'Cartes', limit: 10 }, index: 0, ctx: { project: { id: 'p', status: 'active', ...project }, method: { definition: def }, items: cards } as never }));
beforeEach(() => {
  answer = { error: null };
  fetchers = [];
});

describe('encart « Cartes »', () => {
  it('ne liste ni ne compte les cartes cochées ou archivées, seules ou avec leur colonne', async () => {
    html();
    answer = { data: await fetchers[0]!(), error: null };
    const h = html();
    expect([...h.matchAll(/data-item-ref="([^"]+)"/g)].map((m) => m[1])).toEqual(['C-1']);
    expect(h).toMatch(/cockpit-count">1</);
  });
  it('pendant la lecture ou après un échec : aucun nombre faux', () => {
    expect(html()).toContain('Chargement…');
    answer = { error: { message: 'panne' } };
    const h = html();
    expect(h).toContain('Impossible de lire les cartes terminées et archivées.');
    expect(h).not.toMatch(/data-item-ref|cockpit-count/);
  });
  it('une méthode à statuts ou une copie rendue ne lit rien du tableau', async () => {
    html(simpleMethod as never, simpleMethod.views[0]!.key);
    html(board, 'kanban', { copy: true });
    expect(await Promise.all(fetchers.map((f) => f()))).toEqual([null, null]);
  });
});

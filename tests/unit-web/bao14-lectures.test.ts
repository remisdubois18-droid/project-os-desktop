/**
 * BAO-14 relance 1 — l'onglet « Recette » lit `links.list` et `phases.overview` par le client (`call`). Les lectures de `useQuery` sont exécutées au rendu par un double de `useQuery` ; le rendu ne
 * lève pas (garde de la déclaration tardive d'un `call` local, corrigée au lot 2).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../../src/core/contracts/entities';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';

const spies = vi.hoisted(() => ({
  call: vi.fn(async (method: string) => (method === 'methods.list' ? [] : null)),
}));

vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fetcher: () => Promise<unknown>) => {
    void fetcher();
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: spies.call }));

const { RecetteTab } = await import('../../src/renderer/features/quality/RecetteTab');

const def = methodeRecette();
const render = (project: Partial<Project> = {}) =>
  renderToStaticMarkup(
    createElement(RecetteTab, {
      ctx: { method: { definition: def }, project: { id: 'p1', status: 'active', methodKey: 'test.recette', methodVersion: '1.0.0', ...project } as Project, items: [item('t1', 'cas_test', 'a_executer')], openItem: () => undefined } as never,
    }),
  );

describe('lectures de l’onglet', () => {
  beforeEach(() => {
    for (const s of Object.values(spies)) s.mockClear();
  });

  it('liens et décisions de jalon lus par `call`', () => {
    render();
    const read = spies.call.mock.calls.map((c) => (c as unknown[])[0]);
    expect(read).toContain('links.list');
    if ((def.phases?.length ?? 0) > 0) expect(read).toContain('phases.overview');
  });

  it('projet en lecture : le rendu ne lève pas, aucune écriture', () => {
    render({ status: 'archived' } as Partial<Project>);
    const methods = spies.call.mock.calls.map((c) => (c as unknown[])[0] as string);
    expect(methods.filter((m) => !m.endsWith('.list') && !m.endsWith('.overview'))).toEqual([]);
  });
});

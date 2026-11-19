/**
 * BAO-14 relance 1 — l'onglet « Recette » lit `links.list` et `phases.overview` par `callIfAllowed` et le droit d'écrire par
 * `decisionFor` (`items.create`, `items.delete`) : jamais un appel direct « pour voir », qui inscrirait un refus au Journal en
 * équipe. Les lectures de `useQuery` sont exécutées au rendu par un double de `useQuery`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../../src/core/contracts/entities';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';

const spies = vi.hoisted(() => ({
  callIfAllowed: vi.fn(async () => null),
  decisionFor: vi.fn(async () => ({ permission: 'yes' as const, account: undefined })),
  callFor: vi.fn(async () => null),
  call: vi.fn(async () => null),
}));

vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fetcher: () => Promise<unknown>) => {
    void fetcher();
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/permissions', async (orig) => ({ ...(await orig<object>()), callIfAllowed: spies.callIfAllowed, decisionFor: spies.decisionFor }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), callFor: spies.callFor, call: spies.call }));

const { RecetteTab } = await import('../../src/renderer/features/quality/RecetteTab');

const def = methodeRecette();
const render = (project: Partial<Project> = {}) =>
  renderToStaticMarkup(
    createElement(RecetteTab, {
      ctx: { method: { definition: def }, project: { id: 'p1', status: 'active', ...project } as Project, items: [item('t1', 'cas_test', 'a_executer')], openItem: () => undefined } as never,
    }),
  );

describe('lectures de l’onglet', () => {
  beforeEach(() => {
    for (const s of Object.values(spies)) s.mockClear();
  });

  it('liens et décisions de jalon lus par `callIfAllowed` ; droits par `decisionFor` ; aucun appel direct', () => {
    render();
    const read = spies.callIfAllowed.mock.calls.map((c) => (c as unknown[])[0]);
    expect(read).toContain('links.list');
    if ((def.phases?.length ?? 0) > 0) expect(read).toContain('phases.overview');
    expect(spies.decisionFor.mock.calls.map((c) => (c as unknown[])[0]).sort()).toEqual(['items.create', 'items.delete']);
    expect(spies.callFor).not.toHaveBeenCalled();
    expect(spies.call).not.toHaveBeenCalled();
  });

  it('projet en lecture : aucun droit d’écrire demandé', () => {
    render({ status: 'archived' } as Partial<Project>);
    expect(spies.decisionFor).not.toHaveBeenCalled();
    expect(spies.callFor).not.toHaveBeenCalled();
  });
});

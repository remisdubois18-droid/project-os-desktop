/** D-1386 : la galerie range ses fiches une seule fois tant que rien ne change ; un regroupement sur une grande liste ne se refait pas à chaque rendu. */
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import * as listDisplay from '../../src/core/domain/list-display';
import { simpleMethod } from '../../src/core/methods/builtin';
import { installPetitDocument, settle } from '../helpers/petit-dom';

vi.mock('../../src/core/domain/list-display', async (load) => {
  const real = await load<typeof listDisplay>();
  return { ...real, groupLevels: vi.fn(real.groupLevels) };
});
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));

const doc = installPetitDocument();
Object.assign(globalThis, { projectOs: { invoke: async (method: string) => ({ ok: false, error: { code: 'UNSUPPORTED', message: method } }), on: () => () => undefined }, addEventListener: () => undefined, removeEventListener: () => undefined });
const { createRoot } = await import('react-dom/client');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { GalleryView } = await import('../../src/renderer/features/projects/gallery/GalleryView');

const definition = simpleMethod as MethodDefinition;
const view = { ...definition.views.find((v) => v.kind === 'list' && v.typeKeys.includes('action'))!, groupBy: 'state' };
const item = (n: number, state = 'a_faire') => ({ id: `i${n}`, projectId: 'p', typeKey: 'action', ref: `A-${n}`, title: `T${n}`, state, phase: null, fields: {}, deletedAt: null, rev: 1 }) as unknown as Item;

const host = doc.createElement('div');
doc.body.appendChild(host);
const root = createRoot(host as unknown as Element);
afterEach(() => root.unmount());

it('rendue de nouveau sans changement : aucun calcul ; un élément changé : un calcul', async () => {
  const project = { id: 'p', name: 'Atelier', status: 'active', fields: {} };
  const method = { definition };
  const draw = async (items: Item[]) => {
    root.render(createElement(ToastProvider, null, createElement(GalleryView, { view, ctx: { project, method, items, moduleData: {}, openItem: () => undefined } } as never)));
    for (let i = 0; i < 12; i += 1) await settle();
  };
  const groups = () => host.querySelectorAll('.gallery-group').map((h) => h.textContent);
  const calls = vi.mocked(listDisplay.groupLevels).mock.calls;
  const items = [item(1), item(2), item(3, 'en_cours')];
  await draw(items);
  expect(groups()).toEqual(['À faire 2', 'En cours 1']);
  const first = calls.length;
  for (let i = 0; i < 5; i += 1) await draw(items);
  expect(calls.length - first).toBe(0);
  await draw([items[0]!, item(2, 'en_cours'), items[2]!]);
  expect([calls.length - first, groups()]).toEqual([1, ['À faire 1', 'En cours 2']]);
});

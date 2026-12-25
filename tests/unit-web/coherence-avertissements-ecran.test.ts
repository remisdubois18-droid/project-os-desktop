/**
 * Avertissements à l'écran : la fenêtre « Mettre à la corbeille » n'annonce que les dépendances qui seront vraiment signalées
 * (coherence-13) ; celle de la clôture dit que vos rappels à date fixe restent (cycle-13).
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elements, renderWith, type FakeHooks } from '../fixtures/tableau-blanc/crochets';

const { fake, read } = await vi.hoisted(async () => ({
  fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks,
  read: { data: {} as Record<string, unknown> },
}));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  return { ...real, useState: ((init: unknown) => (fake.on ? fake.useState(init) : real.useState(init))) as never };
});
/** Une lecture donne la réponse de l'aide ou du service qu'elle appelle. */
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: read.data[Object.keys(read.data).find((k) => String(fn).includes(k)) ?? ''], loading: false, error: null, failed: false, reload: () => undefined }),
}));
const asked: unknown[] = [];
const { answers } = vi.hoisted(() => ({ answers: {} as Record<string, unknown> }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async (method: string, params: unknown) => (asked.push([method, params]), answers[method]) }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ListBulkBar } = await import('../../src/renderer/features/projects/tasks/ListBulkBar');
const { ClosureDialog } = await import('../../src/renderer/features/projects/ClosurePanel');
const { conflictsAfterDeletion } = await import('../../src/renderer/features/projects/removal-conflicts');
const { simpleMethod } = await import('../../src/core/methods/builtin');

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, el)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const item = (id: string) => ({ id, projectId: 'p1', typeKey: 'action', ref: id, title: id, state: 'a_faire', fields: {}, phase: null, deletedAt: null });

beforeEach(() => {
  read.data = {};
  asked.length = 0;
});

describe('mettre des lignes à la corbeille', () => {
  /** Fenêtre ouverte par le geste « Mettre à la corbeille… » de la barre. */
  const dialog = () => {
    fake.reset();
    const props = { def: simpleMethod, items: [item('A-1')], all: [item('A-1')], labels: [], canDelete: true, gestures: { busy: false }, onClear: () => undefined };
    const more = elements(renderWith(fake, ListBulkBar as never, props)).find((e) => Array.isArray(e.props.entries))!.props.entries as { key: string; onSelect(): void }[];
    more.find((e) => e.key === 'delete')!.onSelect();
    const open = elements(renderWith(fake, ListBulkBar as never, props)).find((e) => e.props.kind === 'delete')!;
    return render(createElement(open.type as ComponentType<object>, open.props));
  };

  it('avertit du nombre de conflits à venir, et se tait s’il n’y en a pas', () => {
    // Un lien entrant existe toujours ; seul le nombre de conflits à venir compte.
    read.data = { 'links.list': [{ fromId: 'A-7', toId: 'A-1' }], conflictsAfterDeletion: 0 };
    expect(dialog()).not.toContain('en conflit');
    read.data = { 'links.list': [{ fromId: 'A-7', toId: 'A-1' }], conflictsAfterDeletion: 2 };
    expect(dialog()).toContain('Attention : 2 dépendances seront signalées en conflit');
  });

  it('le nombre vient des dépendances du projet, lues par le service du portefeuille', async () => {
    const end = (itemId: string, category: string) => ({ itemId, category, deleted: false, ref: itemId, title: itemId, projectId: 'p1' });
    answers['portfolio.dependencies'] = { edges: [{ upstream: end('A-1', 'todo'), downstream: end('A-7', 'cancelled') }, { upstream: end('A-1', 'todo'), downstream: end('A-4', 'todo') }] };
    expect(await conflictsAfterDeletion('p1', ['A-1'])).toBe(1);
    expect(asked).toMatchObject([['portfolio.dependencies', { projectId: 'p1' }]]);
  });
});

describe('clôturer le projet', () => {
  const at = (id: string, projectId: string | null, kind: 'at' | 'due') => ({ id, projectId, when: kind === 'at' ? { kind, at: '2027-01-04T08:00:00.000Z' } : { kind, daysBefore: 1, time: '09:00' } });

  it('compte vos rappels à date fixe de ce projet, même si rien n’est ouvert', () => {
    const page = () => render(createElement(ClosureDialog, { project: { id: 'p1', rev: 1 } as never, kinds: ['approved'], remaining: [], onClose: () => undefined }));
    read.data = { 'reminder.list': [at('r1', 'p1', 'at'), at('r2', 'p1', 'at'), at('r3', 'p1', 'due'), at('r4', 'p2', 'at'), at('r5', null, 'at')] };
    expect(page()).toContain('Vos 2 rappels à date fixe dans ce projet restent dans « Rappels » jusqu’à « Fait ».');
    read.data = { 'reminder.list': [at('r3', 'p1', 'due')] };
    expect(page()).not.toContain('à date fixe');
  });
});

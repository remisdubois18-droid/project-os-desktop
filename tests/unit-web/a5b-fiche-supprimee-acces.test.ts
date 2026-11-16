/**
 * A5B — fiche d'un élément supprimé, atteignable (UC-37) : fonctions pures et chargeur de `deleted-items.ts`, table des
 * événements avec un `byId` fusionné, bouton « Ouvrir » de l'onglet « Éléments supprimés ». Rendu statique, fichier `.ts`
 * (modèle `a4-corbeille-liste.test.ts`). Non-régressions UC-36 et UC-08 : droit non acquis ou copie partielle = aucun
 * appel ; texte seul comme aujourd'hui.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEvent, Item, MethodVersionRecord, Project } from '../../src/core/contracts/entities';

/** Réponses du pont simulé : droits (`access.status`, `access.myPermissions`) et `items.list`. */
const bridge = {
  team: false,
  granted: new Set<string>(),
  items: [] as Item[],
  listError: null as Error | null,
  calls: [] as string[],
};
vi.mock('../../src/renderer/api/client', async (importOriginal) => (await import('../helpers/client-pin-mock')).withPinned({
  ...(await importOriginal<typeof import('../../src/renderer/api/client')>()),
  call: vi.fn(async (method: string, params?: { ids?: string[]; includeDeleted?: boolean }) => {
    bridge.calls.push(method);
    if (method === 'access.status') return { team: bridge.team };
    if (method === 'access.myPermissions') return { account: null, capabilities: [...bridge.granted].map((m) => ({ method: m, decision: 'granted' })) };
    if (method === 'items.list') {
      if (bridge.listError) throw bridge.listError;
      return bridge.items.filter((i) => (params?.includeDeleted || !i.deletedAt) && (!params?.ids || params.ids.includes(i.id)));
    }
    return null;
  }),
}));

import { HistoryEventsTable } from '../../src/renderer/features/projects/remote-history';
import { createDeletedItemsLoader, deletedOnly, withDeleted } from '../../src/renderer/features/projects/deleted-items';
import { TrashTable } from '../../src/renderer/features/trash/TrashPanel';

const item = (over: Partial<Item> & { ref: string }): Item =>
  ({
    id: `id-${over.ref}`,
    projectId: 'p1',
    typeKey: 'action',
    title: `Titre ${over.ref}`,
    state: 'a_faire',
    fields: {},
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Alex',
    rev: 1,
    deletedAt: null,
    ...over,
  }) as Item;
const project = (over: Partial<Project> & { id: string; name: string }): Project =>
  ({
    code: null,
    description: '',
    methodKey: 'builtin.simple',
    methodVersion: '1.3.0',
    status: 'active',
    fields: {},
    currentPhase: null,
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Alex',
    rev: 1,
    deletedAt: null,
    ...over,
  }) as Project;

const DEL = '2026-10-05T10:00:00.000Z';
const gone = item({ ref: 'A-1', title: 'Première action', deletedAt: DEL });
const alive = item({ ref: 'A-2', title: 'Seconde action' });
const foreign = item({ ref: 'A-1', projectId: 'p2', title: 'Autre projet', deletedAt: DEL, id: 'id-etranger' });
const alpha = project({ id: 'p1', name: 'Alpha' });

beforeEach(() => {
  Object.assign(bridge, { team: false, granted: new Set<string>(), items: [gone, alive, foreign], listError: null, calls: [] });
});

describe('fonctions pures', () => {
  it('deletedOnly ne garde que les éléments supprimés', () => {
    expect(deletedOnly([gone, alive]).map((i) => i.ref)).toEqual(['A-1']);
  });

  it('withDeleted : le vivant gagne toujours, un supprimé d’un autre projet n’entre jamais', () => {
    const living = [alive, item({ ref: 'A-1', id: gone.id, title: 'Version vivante' })];
    const merged = withDeleted(living, [gone, foreign], 'p1');
    expect(merged.map((i) => [i.id, i.title])).toEqual([
      [alive.id, 'Seconde action'],
      [gone.id, 'Version vivante'],
    ]);
    expect(withDeleted([alive], [gone, foreign], 'p1').map((i) => i.id)).toEqual([alive.id, gone.id]);
    expect(withDeleted([alive], [gone], 'p-autre').map((i) => i.id)).toEqual([alive.id]);
  });
});

describe('chargeur : aucune lecture sans droit acquis, jamais pour une copie', () => {
  it('mode individuel : lit les éléments supprimés du projet, seulement eux', async () => {
    const loader = createDeletedItemsLoader();
    expect((await loader.load(alpha)).map((i) => i.id)).toEqual([gone.id]);
    expect(bridge.calls).toContain('items.list');
  });

  it('lecture ciblée : un seul identifiant demandé', async () => {
    const loader = createDeletedItemsLoader();
    expect((await loader.load(alpha, [gone.id])).map((i) => i.id)).toEqual([gone.id]);
    expect(await loader.load(alpha, [alive.id])).toEqual([]);
    expect(await loader.load(alpha, [foreign.id])).toEqual([]);
  });

  it('équipe, droit acquis pour le projet : la lecture part', async () => {
    Object.assign(bridge, { team: true, granted: new Set(['items.list']) });
    expect((await createDeletedItemsLoader().load(alpha)).map((i) => i.id)).toEqual([gone.id]);
  });

  it('équipe, droit non acquis : [] sans aucun appel de lecture (donc aucun refus inscrit)', async () => {
    Object.assign(bridge, { team: true, granted: new Set<string>() });
    expect(await createDeletedItemsLoader().load(alpha)).toEqual([]);
    expect(bridge.calls).not.toContain('items.list');
  });

  it('copie partielle : [] sans aucun appel, même avec le droit', async () => {
    Object.assign(bridge, { team: true, granted: new Set(['items.list']) });
    expect(await createDeletedItemsLoader().load({ ...alpha, copy: true } as Project)).toEqual([]);
    expect(bridge.calls).toEqual([]);
  });

  it('dégradation : items.list refusé après un droit lu « oui » donne [] sans lever d’erreur', async () => {
    Object.assign(bridge, { team: true, granted: new Set(['items.list']), listError: new Error('Refusé') });
    await expect(createDeletedItemsLoader().load(alpha)).resolves.toEqual([]);
    await expect(createDeletedItemsLoader().load(alpha, ['x'.repeat(65)])).resolves.toEqual([]);
  });

  it('résultat dépassé ignoré : une lecture plus récente, ou l’annulation, rend []', async () => {
    const loader = createDeletedItemsLoader();
    const first = loader.load(alpha);
    const second = loader.load(alpha);
    expect(await first).toEqual([]);
    expect((await second).map((i) => i.id)).toEqual([gone.id]);
    const third = loader.load(alpha);
    loader.cancel();
    expect(await third).toEqual([]);
  });
});

describe('Historique : byId fusionné', () => {
  const method = { definition: { objectTypes: [{ key: 'action', label: 'Action', fields: [], traits: [] }], states: [], views: [], phases: [] } } as unknown as MethodVersionRecord;
  const event = (over: Partial<HistoryEvent>): HistoryEvent =>
    ({ seq: 1, id: 'e1', at: DEL, actorId: null, actorName: 'Alex', projectId: 'p1', entityKind: 'item', entityId: gone.id, action: 'deleted', changes: [], data: { ref: 'A-1', title: 'Première action' }, correlationId: null, ...over }) as HistoryEvent;
  const render = (byId: Map<string, Item>) =>
    renderToStaticMarkup(createElement(HistoryEventsTable, { events: [event({})], method, byId, projectName: new Map(), projectId: 'p1', openItem: () => undefined }));

  it('élément supprimé fusionné : la ligne devient un bouton', () => {
    const out = render(new Map(withDeleted([alive], [gone], 'p1').map((i) => [i.id, i])));
    expect(out).toMatch(/<button[^>]*class="link-button"[^>]*>[^<]*A-1/);
  });

  it('droit non acquis (aucune fusion) : texte seul, comme aujourd’hui', () => {
    const out = render(new Map([alive].map((i) => [i.id, i])));
    expect(out).not.toContain('<button');
    expect(out).toContain('A-1');
  });
});

describe('onglet « Éléments supprimés » : bouton « Ouvrir »', () => {
  const p2 = project({ id: 'p2', name: 'Bêta' });
  const groups = [
    { project: alpha, items: [gone] },
    { project: p2, items: [foreign] },
  ];
  const base = { groups, scope: 'all' as const, typeLabel: () => 'Action', canRestore: true, busyId: null, onRestore: () => undefined };
  const withOpen = renderToStaticMarkup(createElement(TrashTable, { ...base, onOpen: () => undefined }));
  const without = renderToStaticMarkup(createElement(TrashTable, base));

  it('« Ouvrir A-1 » : nom accessible avec la référence seule, texte « Ouvrir », sans troncature', () => {
    expect(withOpen.match(/aria-label="Ouvrir A-1"/g)).toHaveLength(2);
    expect(withOpen).toMatch(/<button[^>]*class="link-button"[^>]*aria-label="Ouvrir A-1"[^>]*>Ouvrir<\/button>/);
    expect(withOpen).not.toMatch(/aria-label="Ouvrir [^"]*…/);
    expect(withOpen).toContain('Première action');
  });

  it('chaque ligne se retrouve par identifiant (deux projets ont chacun « A-1 »)', () => {
    expect(withOpen).toContain(`data-item-id="${gone.id}"`);
    expect(withOpen).toContain(`data-item-id="${foreign.id}"`);
  });

  it('sans onOpen : aucun « Ouvrir », rendu identique à celui d’A4 (le reste du balisage ne bouge pas)', () => {
    expect(without).not.toContain('Ouvrir');
    expect(without).not.toContain('data-item-id');
    const stripped = withOpen.replace(/ data-item-id="[^"]*"/g, '').replace(/<button[^>]*aria-label="Ouvrir [^"]*"[^>]*>Ouvrir<\/button> /g, '');
    expect(stripped).toBe(without);
  });

  it('aucun mot interne', () => {
    const words = [withOpen, without].join(' ').replace(/<[^>]*>/g, ' ');
    expect(words).not.toMatch(/corbeille|deleted|\brev\b|identifiant/i);
  });
});

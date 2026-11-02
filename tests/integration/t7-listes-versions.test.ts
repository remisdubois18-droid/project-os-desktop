/**
 * T7a, étape 2 (UC-42) : versions mêlées. Un poste plus ancien reçoit `checklist.addList` et `checklist.add` avec `listId` :
 * échec visible (« reçue non appliquée »), aucune divergence silencieuse. Un fichier du projet fabriqué avant la migration
 * `checklists.0002_lists` est refusé avec la phrase attendue, et un fichier fabriqué après l'est par un poste qui ne l'a pas.
 */
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { forge, hostileKit, type Kit, type TestEnv } from './f1a-montage';
import { montage, nettoyer, rows, sync } from './doc-versions-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

/** Poste plus ancien : ne connaît ni `checklist.addList` ni `checklist.add` avec liste (méthodes ajoutées par T7a). */
function olderModules(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.id === 'checklists'
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            const handlers = { ...m.createHandlers!(ctx) };
            for (const k of ['checklist.addList', 'checklist.renameList', 'checklist.removeList', 'checklist.moveList', 'checklist.counts']) delete (handlers as Record<string, unknown>)[k];
            return handlers;
          },
        }
      : m,
  );
}

describe('T7a : un poste plus ancien reçoit les méthodes de listes', () => {
  afterEach(nettoyer);
  it('addList : « reçue non appliquée », aucune ligne chez lui, les opérations suivantes s’appliquent, aucune divergence signalée', async () => {
    const { a, b, projectId } = await montage({ modulesB: olderModules() });
    const item = await a.call('items.create', { projectId, typeKey: 'action', title: 'Action', fields: {} });
    await sync(a, b);
    await a.call('checklist.addList', { itemId: item.id, title: 'Liste neuve' });
    const later = await a.call('items.create', { projectId, typeKey: 'action', title: 'Après la liste', fields: {} });
    const out: unknown[] = [];
    for (let i = 0; i < 3; i++) out.push(await a.call('sync.syncNow'), await b.call('sync.syncNow'));
    const journalB = await b.call('sync.journal');
    expect(out[1]).toMatchObject({ ok: true, received: 1, receivedFailed: 1 });
    expect(rows(a, 'SELECT id FROM checklist_lists')).toHaveLength(1);
    expect(rows(b, 'SELECT id FROM checklist_lists')).toHaveLength(0);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', later.id)).toHaveLength(1);
    expect(journalB.received.failed).toEqual([expect.objectContaining({ method: 'checklist.addList', error: { code: 'UNSUPPORTED', message: 'Opération inconnue : checklist.addList.' } })]);
    expect(journalB.divergences).toEqual([]);
  }, 120_000);
});

describe('T7a : fichier du projet avant ou après la migration des listes', () => {
  let kit: Kit;
  let env: TestEnv;
  let good: Buffer;
  beforeAll(async () => {
    kit = await hostileKit();
    env = kit.env;
    await call(kit.a, 'checklist.addList', { itemId: kit.seed.items.a2, title: 'Une liste' });
    const path = `${kit.env.root}/recus/t7-versions.posprojet`;
    await call(kit.a, 'projectfile.build', { projectId: kit.seed.projectId, filePath: path, plain: true });
    good = readFileSync(path);
  }, 240_000);
  afterAll(() => env?.cleanup());

  it('un fichier fabriqué avant la migration : refusé, phrase « version plus ancienne », rien d’écrit', async () => {
    const without = (m: string[]) => m.filter((id) => id !== 'checklists.0002_lists');
    const bytes = forge(good, (body, h) => {
      h.schema.migrations = without(h.schema.migrations);
      body.meta.migrations = without(body.meta.migrations);
    });
    const e = await kit.refused(kit.put(bytes), 'schema_differs');
    expect(e.message).toMatch(/version plus ancienne/);
  });

  it('un fichier fabriqué après (migration de plus) : refusé, phrase « version plus récente »', async () => {
    const bytes = forge(good, (body, h) => {
      h.schema.migrations = [...h.schema.migrations, 'checklists.9999_plus_tard'];
      body.meta.migrations = [...body.meta.migrations, 'checklists.9999_plus_tard'];
    });
    const e = await kit.refused(kit.put(bytes), 'schema_differs');
    expect(e.message).toMatch(/version plus récente/);
  });
});

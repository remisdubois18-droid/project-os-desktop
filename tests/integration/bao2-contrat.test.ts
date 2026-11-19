/**
 * BAO-2 (D-259) — contrat additif de `Item.parentId` (UC-16, UC-42) : un élément sans parent est rendu exactement comme
 * avant ; la migration `core.0019_item_parent` ne réécrit aucune ligne. Base ramenée à `core.0017` (colonne, index et
 * inscription de `core.0019` retirés : l'état d'un espace d'avant), puis rouverte : la migration s'applique.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

const PARENT = 'core.0019_item_parent';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('BAO-2 — contrat additif : un élément d’avant est rendu clé pour clé comme avant', () => {
  it('migration absente puis appliquée : colonne nulle partout, items.get et items.list identiques, aucune clé parentId', async () => {
    const directory = join(env.workspacesDir, 'ws');
    const ancien = env.makeApp();
    await ancien.call('workspace.create', { directory, name: 'WS' });
    const projectId = (await ancien.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const a = await ancien.call('items.create', { projectId, typeKey: 'action', title: 'Un' });
    await ancien.call('items.create', { projectId, typeKey: 'decision', title: 'Deux' });
    const supprime = await ancien.call('items.create', { projectId, typeKey: 'action', title: 'Trois' });
    await ancien.call('items.delete', { id: supprime.id, rev: supprime.rev });
    const listeAvant = await ancien.call('items.list', { projectId, includeDeleted: true });
    const unAvant = await ancien.call('items.get', { id: a.id });
    // Espace d'avant : ni colonne, ni index, ni inscription de la migration.
    const db0 = ancien.requireSession().db;
    db0.exec(`DROP INDEX items_parent; ALTER TABLE items DROP COLUMN parent_id; DELETE FROM _migrations WHERE id = '${PARENT}';`);
    expect(db0.all<{ name: string }>('PRAGMA table_info(items)').map((c) => c.name)).not.toContain('parent_id');
    expect(db0.all<{ id: string }>('SELECT id FROM _migrations').map((m) => m.id)).toContain('core.0017_migration_resolutions');
    await ancien.call('workspace.close');
    ancien.dispose();

    const neuf = env.makeApp();
    await neuf.call('workspace.open', { directory });
    const db = neuf.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM _migrations').map((m) => m.id)).toContain(PARENT);
    expect(db.all<{ name: string }>('PRAGMA table_info(items)').map((c) => c.name)).toContain('parent_id');
    expect(db.all<{ name: string }>(`PRAGMA index_list(items)`).map((i) => i.name)).toContain('items_parent');
    for (const r of db.all<{ parent_id: string | null }>('SELECT parent_id FROM items')) expect(r.parent_id).toBeNull();

    const listeApres = await neuf.call('items.list', { projectId, includeDeleted: true });
    expect(listeApres.length).toBe(3);
    const parId = (l: Item[]) => new Map(l.map((i) => [i.id, i]));
    const av = parId(listeAvant);
    for (const it of listeApres) {
      expect(Object.keys(it).sort(), it.ref).toEqual(Object.keys(av.get(it.id)!).sort());
      for (const k of Object.keys(it) as (keyof Item)[]) expect(it[k], `${it.ref}.${k}`).toEqual(av.get(it.id)![k]);
      expect('parentId' in it).toBe(false);
    }
    const unApres = await neuf.call('items.get', { id: a.id });
    expect(unApres).toEqual(unAvant);
    expect('parentId' in unApres).toBe(false);
    // Un élément créé après la migration, sans parent : toujours aucune clé.
    const c = await neuf.call('items.create', { projectId, typeKey: 'action', title: 'Quatre' });
    expect('parentId' in c).toBe(false);
    expect(Object.keys(c).sort()).toEqual(Object.keys(unApres).sort());
  });
});

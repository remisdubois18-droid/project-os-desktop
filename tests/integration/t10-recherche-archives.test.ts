/**
 * T10a étape 4 : cartes archivées (une à une et par colonne), corbeille (carte, réunion, projet), droits de l'état. Par défaut on
 * cherche ce qui est en cours ; `includeArchived` et `includeTrash` ajoutent ; la corbeille n'est rendue qu'à qui peut restaurer ;
 * « archivée » ne se dit qu'à qui lit le tableau. Aucune écriture : restaurer reste le geste de la corbeille et de l'archive.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  while (envs.length) envs.pop()!.cleanup();
});
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const states = (r: SearchResult) => r.hits.map((h) => [h.title, h.state] as const).sort((a, b) => a[0].localeCompare(b[0]));

async function espace() {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  return acc;
}

describe('t10 — archivées et colonnes archivées (mode individuel)', () => {
  it('carte archivée : trouvée avec la case, état « archived » ; restaurée : trouvée sans autre geste ; colonne archivée : ses cartes suivent', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'builtin.board' });
    const [todo, done] = (await app.call('board.createColumns', { projectId: p.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    const c1 = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte kiwi une' });
    const c2 = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte kiwi deux' });
    await app.call('board.placeCard', { itemId: c1.id, viewKey: 'kanban', columnId: todo!.id });
    await app.call('board.placeCard', { itemId: c2.id, viewKey: 'kanban', columnId: done!.id });
    expect(states(await run(app, 'kiwi'))).toEqual([['Carte kiwi deux', null], ['Carte kiwi une', null]]);

    await app.call('board.archiveCards', { projectId: p.id, viewKey: 'kanban', itemIds: [c1.id] });
    expect(states(await run(app, 'kiwi'))).toEqual([['Carte kiwi deux', null]]);
    expect(states(await run(app, 'kiwi', { includeArchived: true }))).toEqual([['Carte kiwi deux', null], ['Carte kiwi une', 'archived']]);
    await app.call('board.restoreCards', { projectId: p.id, viewKey: 'kanban', cards: [{ itemId: c1.id, columnId: null }] });
    expect(states(await run(app, 'kiwi'))).toEqual([['Carte kiwi deux', null], ['Carte kiwi une', null]]);

    // Colonne archivée : ses cartes suivent la colonne (même règle que le tableau).
    await app.call('board.archiveColumn', { projectId: p.id, viewKey: 'kanban', id: done!.id });
    expect(states(await run(app, 'kiwi'))).toEqual([['Carte kiwi une', null]]);
    expect(states(await run(app, 'kiwi', { includeArchived: true }))).toEqual([['Carte kiwi deux', 'archived'], ['Carte kiwi une', null]]);
    await app.call('board.restoreColumn', { projectId: p.id, viewKey: 'kanban', id: done!.id });
    expect(states(await run(app, 'kiwi'))).toEqual([['Carte kiwi deux', null], ['Carte kiwi une', null]]);
  });

  it('colonne forgée (autre projet ou autre tableau) : jamais comptée', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Un', methodKey: 'builtin.board' });
    const q = await app.call('projects.create', { name: 'Deux', methodKey: 'builtin.board' });
    const [col] = (await app.call('board.createColumns', { projectId: q.id, viewKey: 'kanban', columns: [{ label: 'C', rank: '00000001V' }] })).columns;
    const card = await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte kiwi forgée' });
    const db = app.requireSession().db;
    db.run("INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, 'kanban', ?, ?, 'x', 'x', 'x', 'x')", card.id, p.id, col!.id);
    db.run("INSERT INTO board_archived_columns (column_id, project_id, view_key, archived_at, archived_by) VALUES (?, ?, 'kanban', 'x', 'x')", col!.id, p.id);
    expect(states(await run(app, 'kiwi', { includeArchived: true }))).toEqual([['Carte kiwi forgée', null]]);
  });

  it('corbeille : carte, réunion et projet supprimés ne se trouvent qu’avec la case ; restaurés, ils redeviennent trouvés', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet figue', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action figue' });
    const reunion = (await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion figue', date: '2026-10-10' })).meeting;
    const d = await app.call('items.delete', { id: carte.id, rev: carte.rev });
    expect(d).toBeTruthy();
    const m = await app.call('items.get', { id: reunion.id });
    await app.call('items.delete', { id: reunion.id, rev: m.rev });
    expect(states(await run(app, 'figue'))).toEqual([['Projet figue', null]]);
    expect(states(await run(app, 'figue', { includeTrash: true }))).toEqual([['Action figue', 'trash'], ['Projet figue', null], ['Réunion figue', 'trash']]);
    const del = await app.call('items.get', { id: carte.id });
    await app.call('items.restore', { id: carte.id, rev: del.rev });
    expect(states(await run(app, 'figue')).map((x) => x[0])).toEqual(['Action figue', 'Projet figue']);
    const proj = await app.call('projects.get', { id: p.id });
    await app.call('projects.delete', { id: p.id, rev: proj.project.rev });
    expect(await run(app, 'figue')).toMatchObject({ total: 0 });
    const withTrash = states(await run(app, 'figue', { includeTrash: true }));
    expect(withTrash).toEqual([['Action figue', 'trash'], ['Projet figue', 'trash'], ['Réunion figue', 'trash']]);
    const deleted = await app.call('projects.get', { id: p.id });
    await app.call('projects.restore', { id: p.id, rev: deleted.project.rev });
    expect(states(await run(app, 'figue')).map((x) => x[0])).toEqual(['Action figue', 'Projet figue']);
  });
});

describe('t10 — droits de l’état (équipe)', () => {
  async function team() {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet kiwi', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action kiwi archivée' });
    const b = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action kiwi supprimée' });
    const c = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action kiwi ordinaire' });
    await app.call('board.archiveCards', { projectId: p.id, viewKey: 'kanban', itemIds: [a.id] });
    await app.call('items.delete', { id: b.id, rev: b.rev });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    return { app, p, a, b, c, owner };
  }
  const select = (app: BackendApp, id: string) => app.call('access.selectAccount', { accountId: id });

  it('lecteur du tableau : « archivée » dite ; sans lecture du tableau : carte ordinaire ; la corbeille seulement à qui peut restaurer', async () => {
    const { app, p, owner } = await team();
    // Lit le projet entier, ne restaure rien.
    const lecteur = await member(app, owner.id, 'Lecteur', [{ grant: READ, scope: { kind: 'project', projectId: p.id } }]);
    // Lit seulement les actions (pas le tableau).
    const types = await member(app, owner.id, 'Types', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: p.id } }]);
    // Lit et écrit le projet : peut restaurer.
    const chef = await member(app, owner.id, 'Chef', [{ grant: READ, scope: { kind: 'project', projectId: p.id } }, { grant: WRITE, scope: { kind: 'project', projectId: p.id } }]);

    await select(app, lecteur.id);
    expect(states(await run(app, 'kiwi', { includeArchived: true, includeTrash: true }))).toEqual([['Action kiwi archivée', 'archived'], ['Action kiwi ordinaire', null], ['Projet kiwi', null]]);
    expect(states(await run(app, 'kiwi'))).toEqual([['Action kiwi ordinaire', null], ['Projet kiwi', null]]);

    await select(app, types.id);
    // Sans `board.get` : la carte archivée est une carte ordinaire, trouvée même sans la case.
    expect(states(await run(app, 'kiwi'))).toEqual([['Action kiwi archivée', null], ['Action kiwi ordinaire', null], ['Projet kiwi', null]]);
    expect(states(await run(app, 'kiwi', { includeArchived: true, includeTrash: true }))).toEqual([['Action kiwi archivée', null], ['Action kiwi ordinaire', null], ['Projet kiwi', null]]);

    await select(app, chef.id);
    expect(states(await run(app, 'kiwi', { includeTrash: true }))).toEqual([['Action kiwi ordinaire', null], ['Action kiwi supprimée', 'trash'], ['Projet kiwi', null]]);
    expect(states(await run(app, 'kiwi'))).toEqual([['Action kiwi ordinaire', null], ['Projet kiwi', null]]);

    await select(app, owner.id);
    expect(states(await run(app, 'kiwi', { includeArchived: true, includeTrash: true })).length).toBe(4);
  });

  it('éléments d’un projet supprimé : seulement pour qui lit le projet ET peut le restaurer (jumeau : lecteur d’objets sans projects.restore)', async () => {
    const results: string[][] = [];
    for (const withProject of [false, true]) {
      const { app, p, owner } = await team();
      if (withProject) {
        // Jumeau : un second projet que le compte ne lit pas, supprimé aussi, avec une carte « kiwi ».
        const q = await app.call('projects.create', { name: 'Autre projet kiwi', methodKey: 'builtin.simple' });
        await app.call('items.create', { projectId: q.id, typeKey: 'action', title: 'Action kiwi autre' });
        const d = await app.call('projects.get', { id: q.id });
        await app.call('projects.delete', { id: q.id, rev: d.project.rev });
      }
      const objets = await member(app, owner.id, 'Objets', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: p.id } }, { grant: WRITE, scope: { kind: 'type', typeKey: 'action', projectId: p.id } }]);
      await select(app, objets.id);
      const out = states(await run(app, 'kiwi', { includeTrash: true, includeArchived: true })).map((x) => x.join('|'));
      results.push(out);
      // Même un lecteur d'objets qui restaure ses cartes ne voit pas les éléments d'un projet supprimé.
      await select(app, owner.id);
      const proj = await app.call('projects.get', { id: p.id });
      await app.call('projects.delete', { id: p.id, rev: proj.project.rev });
      await select(app, objets.id);
      expect(states(await run(app, 'kiwi', { includeTrash: true }))).toEqual([]);
    }
    expect(results[1]).toEqual(results[0]);
  });
});

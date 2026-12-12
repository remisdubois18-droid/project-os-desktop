/**
 * T10c : les cases des listes à cocher. Le texte d'une case se cherche (le titre de sa liste aide à couvrir les autres mots sans faire
 * trouver une case seul) ; ni l'état coché, ni le responsable, ni l'échéance ne sont cherchés. Droit : `items.get` **et**
 * `checklist.list` sur la carte. Jumeaux : un compte qui lit la carte sans sa liste à cocher ne trouve jamais un mot d'une case, ni
 * en ligne ni en nombre. Aucun essai ne dépend du jour ; aucun total de tout le produit n'est figé.
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SearchResult } from '../../src/core/contracts/api/search';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { runCardCopy, type CopyCall, type CopyRights } from '../../src/renderer/features/projects/views/card-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  while (envs.length) envs.pop()!.cleanup();
});
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const ALL: CopyRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true };
const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

async function espace() {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}
describe('t10c — cases (mode individuel)', () => {
  it('une case est trouvée (carte, extrait, famille) ; l’état coché, le responsable et l’échéance ne se cherchent pas ; renommée : le nouveau texte seul ; retirée : plus trouvée', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte sans rapport' });
    const c = await app.call('checklist.add', { itemId: carte.id, text: 'Commander les cartons de déménagement' });
    const caseId = c.lists[0]!.entries[0]!.id;
    const r = await run(app, 'cartons');
    expect(r.hits).toMatchObject([{ kind: 'case', itemId: carte.id, id: caseId, title: 'Carte sans rapport', ref: carte.ref, projectName: 'Projet', snippetField: 'case' }]);
    expect(r.hits[0]!.snippet).toContain('cartons');
    // La carte n'est pas trouvée par le mot de sa case, et inversement.
    expect((await run(app, 'cartons', { kinds: ['card'] })).total).toBe(0);
    expect((await run(app, 'cartons', { kinds: ['case'] })).total).toBe(1);
    expect((await run(app, 'sans rapport', { kinds: ['case'] })).total).toBe(0);
    // Cochée : toujours trouvée (l'état coché n'est pas un champ).
    await app.call('checklist.toggle', { id: caseId, done: true });
    expect((await run(app, 'cartons')).total).toBe(1);
    expect((await run(app, 'cochée')).total).toBe(0);
    // Renommée : seul le nouveau texte est trouvé. Retirée : plus trouvée.
    await app.call('checklist.rename', { id: caseId, text: 'Appeler le transporteur' });
    expect((await run(app, 'cartons')).total).toBe(0);
    expect((await run(app, 'transporteur')).total).toBe(1);
    await app.call('checklist.remove', { id: caseId });
    expect((await run(app, 'transporteur')).total).toBe(0);
  });

  it('plusieurs listes d’une même carte : une ligne par case ; le titre de la liste aide à couvrir les mots mais ne fait jamais trouver une case seul', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Déménagement' });
    const courses = (await app.call('checklist.addList', { itemId: carte.id, title: 'Courses' })).lists[0]!;
    const papiers = (await app.call('checklist.addList', { itemId: carte.id, title: 'Papiers' })).lists[1]!;
    await app.call('checklist.add', { itemId: carte.id, text: 'Acheter du lait', listId: courses.id });
    await app.call('checklist.add', { itemId: carte.id, text: 'Acheter du pain', listId: courses.id });
    await app.call('checklist.add', { itemId: carte.id, text: 'Changer d’adresse', listId: papiers.id });
    await app.call('checklist.add', { itemId: carte.id, text: 'Acheter un timbre', listId: papiers.id });
    expect((await run(app, 'acheter', { kinds: ['case'] })).total).toBe(3);
    // Mot du titre de liste + mot de la case : trouvée ; mot du titre de liste seul : aucune case.
    expect((await run(app, 'courses lait', { kinds: ['case'] })).hits.map((h) => h.snippet)).toEqual([expect.stringContaining('lait')]);
    expect((await run(app, 'courses timbre', { kinds: ['case'] })).total).toBe(0);
    expect((await run(app, 'courses', { kinds: ['case'] })).total).toBe(0);
    // Liste retirée avec ses cases : plus rien. Liste renommée : le nouveau titre aide.
    await app.call('checklist.renameList', { id: papiers.id, title: 'Administration' });
    expect((await run(app, 'administration timbre', { kinds: ['case'] })).total).toBe(1);
    await app.call('checklist.removeList', { id: courses.id });
    expect((await run(app, 'lait')).total).toBe(0);
  });

  it('carte archivée ou supprimée : la case suit l’état de sa carte ; case forgée d’un autre projet : ignorée', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const q = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte A' });
    const b = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte B' });
    await app.call('checklist.add', { itemId: a.id, text: 'mot kiwi archivé' });
    await app.call('checklist.add', { itemId: b.id, text: 'mot kiwi supprimé' });
    await app.call('board.archiveCards', { projectId: p.id, viewKey: 'kanban', itemIds: [a.id] });
    await app.call('items.delete', { id: b.id, rev: b.rev });
    expect((await run(app, 'kiwi')).total).toBe(0);
    expect((await run(app, 'kiwi', { includeArchived: true })).hits.map((h) => [h.title, h.state])).toEqual([['Carte A', 'archived']]);
    expect((await run(app, 'kiwi', { includeTrash: true })).hits.map((h) => [h.title, h.state])).toEqual([['Carte B', 'trash']]);
    app.requireSession().db.run('UPDATE checklist_items SET project_id = ? WHERE item_id = ?', q.id, a.id);
    expect((await run(app, 'kiwi', { includeArchived: true })).total).toBe(0);
  });

  it('case convertie en carte (T7b) : la carte est trouvée comme carte, la case reste trouvée tant qu’elle existe', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const origine = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Origine' });
    const c = await app.call('checklist.add', { itemId: origine.id, text: 'Préparer le zéphyr' });
    const caseId = c.lists[0]!.entries[0]!.id;
    const nee = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Préparer le zéphyr' });
    await app.call('checklist.markConverted', { id: caseId, itemId: nee.id });
    const r = await run(app, 'zéphyr');
    expect(r.hits.map((h) => `${h.kind}:${h.itemId}`).sort()).toEqual([`card:${nee.id}`, `case:${origine.id}`].sort());
    await app.call('checklist.remove', { id: caseId });
    expect((await run(app, 'zéphyr')).hits.map((h) => h.kind)).toEqual(['card']);
  });

  it('carte copiée avec ses listes (T7a) : la copie a ses propres cases, trouvées avec leur carte ; l’original est intact', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const type = ((await app.call('projects.get', { id: p.id })).method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action') as ObjectTypeDef;
    const original = (await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte à copier' }))!;
    const liste = (await app.call('checklist.addList', { itemId: original.id, title: 'Avant' })).lists[0]!;
    await app.call('checklist.add', { itemId: original.id, text: 'Écrire le bilan', listId: liste.id });
    const copie = await runCardCopy(callOf(app), original as Item, type, null, ALL);
    expect(copie.failures).toEqual([]);
    const r = await run(app, 'bilan', { kinds: ['case'] });
    expect(r.total).toBe(2);
    expect(new Set(r.hits.map((h) => h.itemId))).toEqual(new Set([original.id, copie.item!.id]));
    expect(new Set(r.hits.map((h) => h.id)).size).toBe(2);
  });

  it('volume exact sur 2 000 cases réparties sur 40 cartes', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const cartes: string[] = [];
    for (let i = 0; i < 40; i += 1) cartes.push((await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Carte ${i}` })).id);
    await app.call('checklist.add', { itemId: cartes[0]!, text: 'amorce' });
    const db = app.requireSession().db;
    const list = db.get<{ id: string }>('SELECT id FROM checklist_lists WHERE item_id = ?', cartes[0]!)!.id;
    db.transaction(() => {
      for (let i = 0; i < 2000; i += 1) {
        db.run(
          "INSERT INTO checklist_items (id, item_id, project_id, position, text, done, created_at, created_by, updated_at, updated_by, list_id) VALUES (?, ?, ?, ?, ?, 0, '2026-01-01T00:00:00.000Z', 'x', '2026-01-01T00:00:00.000Z', 'x', ?)",
          randomUUID(), cartes[0]!, p.id, i + 10, i % 100 === 0 ? `volume zébulon ${i}` : `volume courant ${i}`, list,
        );
      }
    });
    expect((await run(app, 'zébulon', { kinds: ['case'] })).total).toBe(20);
    expect(await run(app, 'volume', { kinds: ['case'], limit: 100 })).toMatchObject({ total: 2000, more: true });
  });
});


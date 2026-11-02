/**
 * T6b (UC-42) : un tri, une insertion de colonne et un déplacement survivent à une sauvegarde puis à une restauration d'espace (y compris
 * comme copie) ; une carte supprimée n'est jamais triée et reprend sa place à la restauration de la corbeille ; une colonne restaurée après
 * archivage garde son rang. Modèle : `t4-sauvegarde`. (La copie d'une colonne s'ajoute à ce fichier au lot T6c.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { compareFreeColumns } from '../../src/core/domain/board';
import { rankBeside } from '../../src/core/domain/board-arrange';
import { planSort } from '../../src/core/domain/board-sort';
import { testEnv, type TestEnv } from '../helpers/backend';
import { publishFree } from './t6-tri-montage';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());
const PW = 'mot-de-passe-de-test';
const VIEW = 'kanban';
const titlesByRank = (a: BackendApp, projectId: string) => a.requireSession().db.all<{ title: string }>(`SELECT title FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY rank, ref`, projectId).map((r) => r.title);
const columnsOf = (a: BackendApp, projectId: string) =>
  a.requireSession().db.all<{ id: string; label: string; rank: string }>('SELECT id, label, rank FROM board_columns WHERE project_id = ?', projectId).sort(compareFreeColumns).map((c) => `${c.label}:${c.rank}`);

describe('sauvegarde et restauration d’une colonne triée, insérée ou déplacée', () => {
  it('chiffrée, sur une nouvelle installation : mêmes rangs de cartes, mêmes colonnes ; la restauration comme copie aussi', async () => {
    env = testEnv();
    const app1 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste1') });
    await app1.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Espace à sauvegarder' });
    await publishFree(app1, 'essai.libre');
    const p = await app1.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    const [a, , c] = (await app1.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }, { label: 'C', rank: '00000003V' }] })).columns;
    for (const title of ['Zèbre', 'Abeille', 'Mouton']) await app1.call('items.create', { projectId: p.id, typeKey: 'action', title });
    const items = await app1.call('items.list', { projectId: p.id });
    const plan = planSort(items.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: null })), 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    await app1.call('board.sortColumn', { projectId: p.id, viewKey: VIEW, columnId: a!.id, criterion: 'title', cards: plan.cards });
    // Insertion entre A et B, puis déplacement de C en tête.
    let cols = (await app1.call('board.get', { projectId: p.id, viewKey: VIEW })).columns;
    const ins = rankBeside(cols, a!.id, 'after', null);
    if (!ins.ok) throw new Error(ins.message);
    await app1.call('board.createColumn', { projectId: p.id, viewKey: VIEW, label: 'Entre', rank: ins.rank });
    cols = (await app1.call('board.get', { projectId: p.id, viewKey: VIEW })).columns;
    const head = rankBeside(cols, a!.id, 'before', c!.id);
    if (!head.ok) throw new Error(head.message);
    await app1.call('board.updateColumn', { projectId: p.id, id: c!.id, rank: head.rank });
    const expectedTitles = titlesByRank(app1, p.id);
    const expectedColumns = columnsOf(app1, p.id);
    expect(expectedTitles).toEqual(['Abeille', 'Mouton', 'Zèbre']);
    expect(expectedColumns.map((s) => s.split(':')[0])).toEqual(['C', 'A', 'Entre', 'B']);
    const archive = join(env.root, 'archive.posbackup');
    await app1.call('backup.create', { destination: archive, password: PW });
    app1.dispose();

    const app2 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste2'), defaultUserName: 'Dominique' });
    expect(await app2.call('backup.inspect', { path: archive, password: PW })).toMatchObject({ valid: true, migrationsToApply: [] });
    const target = join(env.root, 'restauration', 'espace');
    await app2.call('backup.restore', { path: archive, directory: target, password: PW });
    await app2.call('workspace.open', { directory: target });
    expect(titlesByRank(app2, p.id)).toEqual(expectedTitles);
    expect(columnsOf(app2, p.id)).toEqual(expectedColumns);
    const copie = join(env.root, 'copies', 'c1');
    const res = await app2.call('backup.restore', { path: archive, directory: copie, copy: {}, password: PW });
    await app2.call('workspace.open', { directory: res.directory });
    expect(titlesByRank(app2, p.id)).toEqual(expectedTitles);
    expect(columnsOf(app2, p.id)).toEqual(expectedColumns);
  }, 180_000);

  it('une carte supprimée n’est jamais triée ; restaurée de la corbeille, elle reprend sa place ; une colonne restaurée après archivage garde son rang', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await publishFree(app, 'essai.libre');
    const p = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    const [a, b] = (await app.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }] })).columns;
    const cards = [];
    for (const title of ['Zèbre', 'Mouton', 'Abeille']) cards.push((await app.call('items.create', { projectId: p.id, typeKey: 'action', title }))!);
    const gone = await app.call('items.get', { id: cards[0]!.id });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    const rankOfDeleted = (await app.call('items.get', { id: gone.id })).rank;
    const alive = (await app.call('items.list', { projectId: p.id })).filter((i) => !i.deletedAt);
    const plan = planSort(alive.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: null })), 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    expect(plan.cards.map((x) => x.itemId)).not.toContain(gone.id);
    await app.call('board.sortColumn', { projectId: p.id, viewKey: VIEW, columnId: a!.id, criterion: 'title', cards: plan.cards });
    expect((await app.call('items.get', { id: gone.id })).rank).toBe(rankOfDeleted);
    const deleted = await app.call('items.get', { id: gone.id });
    await app.call('items.restore', { id: gone.id, rev: deleted.rev });
    expect((await app.call('items.get', { id: gone.id })).rank).toBe(rankOfDeleted);
    expect(titlesByRank(app, p.id).includes('Zèbre')).toBe(true);
    // Colonne restaurée après archivage : même rang, même place.
    const before = columnsOf(app, p.id);
    await app.call('board.archiveColumn', { projectId: p.id, viewKey: VIEW, id: b!.id });
    await app.call('board.restoreColumn', { projectId: p.id, viewKey: VIEW, id: b!.id });
    expect(columnsOf(app, p.id)).toEqual(before);
  }, 120_000);
});

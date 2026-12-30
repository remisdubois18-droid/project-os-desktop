/**
 * TL1, suite de sécurité (3) : sauvegarde puis restauration d'un espace qui contient un tableau né en 1.3.0 et d'un autre passé en 1.2.0 (UC-03, UC-04).
 * Les cartes datées reviennent avec leurs dates, leur responsable et leur révision identiques ; la version 1.2.0 de la
 * méthode, les colonnes, étiquettes, commentaires et la marque « Terminé » aussi ; la restauration comme copie également ;
 * le tableau restauré reste utilisable (écriture d'une date, migration de retour à la 1.0.0).
 * « Nouvelle installation » = autres réglages (autre profil local), comme `backup.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PW = 'mot-de-passe-de-test';
const TABLES = ['board_columns', 'board_placements', 'board_display', 'board_limits', 'board_done', 'labels', 'label_assignments', 'card_comments', 'card_files', 'method_versions'];
const dump = (app: BackendApp) => {
  const db = app.requireSession().db;
  return Object.fromEntries(TABLES.map((t) => [t, JSON.stringify(db.all(`SELECT * FROM ${t} ORDER BY 1, 2`))]));
};

async function populate(app: BackendApp, dir: string) {
  await app.call('workspace.create', { directory: dir, name: 'Espace à sauvegarder' });
  // Un tableau né en 1.3.0 et un tableau migré depuis la 1.0.0.
  const neuf = await app.call('projects.create', { name: 'Neuf', methodKey: 'builtin.board' });
  const ancien = await app.call('projects.create', { name: 'Migré', methodKey: 'builtin.board', methodVersion: '1.0.0' });
  const vieille = await app.call('items.create', { projectId: ancien.id, typeKey: 'carte', title: 'Vieille carte', fields: { description: 'Texte' } });
  await app.call('projects.migrate', { id: ancien.id, rev: ancien.rev, toVersion: '1.2.0' });
  const c1 = await app.call('items.create', { projectId: neuf.id, typeKey: 'carte', title: 'Carte datée', fields: { responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' } });
  await app.call('items.create', { projectId: neuf.id, typeKey: 'carte', title: 'Carte sans date' });
  const cible = await app.call('items.get', { id: vieille.id });
  await app.call('items.update', { id: cible!.id, rev: cible!.rev, fields: { responsable: 'Tia', echeance: '2030-01-31' } });
  const col = await app.call('board.createColumn', { projectId: neuf.id, viewKey: 'kanban', label: 'À faire', rank: 'M' });
  await app.call('board.placeCard', { itemId: c1.id, viewKey: 'kanban', columnId: col.columns[0]!.id });
  const lab = await app.call('label.create', { projectId: neuf.id, name: 'Urgent', color: 'rouge' });
  await app.call('label.attach', { itemId: c1.id, labelId: (lab as { id?: string }).id ?? (lab as { labels: { id: string }[] }).labels[0]!.id });
  await app.call('comment.add', { itemId: c1.id, text: 'Un commentaire' });
  await app.call('board.setDone', { itemId: c1.id, done: true });
  return { neuf, ancien };
}

async function snapshot(app: BackendApp, ids: string[]) {
  const projects = [];
  for (const id of ids) {
    const d = await app.call('projects.get', { id });
    const items = (await app.call('items.list', { projectId: id })).sort((a, b) => a.ref.localeCompare(b.ref));
    projects.push({ version: d.project.methodVersion, key: d.project.methodKey, definition: d.method.definition, items: items.map((i) => ({ ref: i.ref, title: i.title, rev: i.rev, fields: i.fields })) });
  }
  return { projects, methods: (await app.call('methods.list')).filter((m) => m.key === 'builtin.board').map((m) => `${m.version}:${m.status}`).sort(), tables: dump(app) };
}

describe('sauvegarde puis restauration d’un tableau', () => {
  it('chiffrée, sur une nouvelle installation : cartes, dates, responsable, version, colonnes, étiquettes, commentaires et marque identiques', async () => {
    env = testEnv();
    const app1 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste1') });
    const { neuf, ancien } = await populate(app1, join(env.workspacesDir, 'source'));
    const ids = [neuf.id, ancien.id];
    const before = await snapshot(app1, ids);
    expect(before.projects.map((p) => p.version)).toEqual(['1.3.0', '1.2.0']);
    expect(before.projects[0]!.items.find((i) => i.title === 'Carte datée')!.fields).toMatchObject({ responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' });
    const archive = join(env.root, 'tableau.posbackup');
    await app1.call('backup.create', { destination: archive, password: PW });
    app1.dispose();

    const app2 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste2'), defaultUserName: 'Dominique' });
    const inspection = await app2.call('backup.inspect', { path: archive, password: PW });
    expect(inspection).toMatchObject({ valid: true, migrationsToApply: [] });
    const target = join(env.root, 'restauration', 'espace');
    await app2.call('backup.restore', { path: archive, directory: target, password: PW });
    await app2.call('workspace.open', { directory: target });
    const after = await snapshot(app2, ids);
    expect(after).toEqual(before);
    expect(after.methods).toEqual(['1.0.0:published', '1.2.0:published', '1.3.0:published']);

    // Le tableau restauré reste utilisable : écrire une date, puis retour à la 1.0.0 avec la perte annoncée.
    const carte = (await app2.call('items.list', { projectId: neuf.id })).find((i) => i.title === 'Carte datée')!;
    const w = await app2.call('items.update', { id: carte.id, rev: carte.rev, fields: { echeance: '2026-12-24' } });
    expect(w.fields).toMatchObject({ responsable: 'Camille', echeance: '2026-12-24' });
    const plan = await app2.call('projects.migrationPlan', { id: neuf.id, toVersion: '1.0.0' });
    expect(JSON.stringify(plan.dataLoss)).toMatch(/responsable|Responsable/);
  }, 120_000);

  it('restaurée comme copie (nouvel identifiant d’espace) : mêmes cartes datées, même version', async () => {
    env = testEnv();
    const app = env.makeApp({ settingsDir: join(env.root, 'reglages-poste1') });
    const { neuf, ancien } = await populate(app, join(env.workspacesDir, 'source'));
    const ids = [neuf.id, ancien.id];
    const before = await snapshot(app, ids);
    const archive = join(env.root, 'tableau.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const copie = join(env.root, 'copies', 'c1');
    const res = await app.call('backup.restore', { path: archive, directory: copie, copy: {}, password: PW });
    await app.call('workspace.open', { directory: res.directory });
    expect(await snapshot(app, ids)).toEqual(before);
  }, 120_000);
});

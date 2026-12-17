/**
 * T10a étape 2 : `search.run` sur l'API réelle et une base temporaire, mode individuel. Chaque famille, chaque tri, `projectId`,
 * les deux cases, les données forgées (choix 12), carte ≠ réunion, un champ sans rôle n'est pas cherché. Aucun essai ne dépend
 * du jour : les dates sont écrites dans les données.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { SEARCH_SORTS } from '../../src/core/domain/search-rank';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

export async function espace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const ids = (r: SearchResult) => r.hits.map((h) => h.id);
const titles = (r: SearchResult) => r.hits.map((h) => `${h.kind}:${h.title}`).sort();

async function monde() {
  const app = await espace();
  const alpha = await app.call('projects.create', { name: 'Alpha déménagement', code: 'ALP', description: 'Le grand projet de relocalisation', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.board' });
  const plan = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Plan de migration', fields: { description: 'Étapes du déménagement', responsable: 'Marie Curie' } });
  // Un champ qui n'a pas de rôle (ici posé directement) n'est pas un texte à chercher.
  const horsRole = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Fiche annexe' });
  app.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ montant: 'ZZSECRET' }), horsRole.id);
  const autre = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Acheter des cartons' });
  const carte = await app.call('items.create', { projectId: beta.id, typeKey: 'carte', title: 'Carte du déménagement' });
  const reunion = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Réunion de lancement', date: '2026-10-10' })).meeting;
  return { app, alpha, beta, plan, autre, carte, reunion };
}

describe('t10 — familles', () => {
  it('projet : nom, code, description ; carte : titre, description, responsable ; réunion : titre', async () => {
    const { app, alpha, plan, reunion, carte } = await monde();
    expect(ids(await run(app, 'alpha'))).toEqual([alpha.id]);
    expect(ids(await run(app, 'alp'))).toContain(alpha.id);
    expect(ids(await run(app, 'relocalisation'))).toEqual([alpha.id]);
    expect(ids(await run(app, 'curie'))).toEqual([plan.id]);
    expect(ids(await run(app, 'étapes'))).toEqual([plan.id]);
    const demenage = await run(app, 'demenagement');
    expect(titles(demenage)).toEqual(['card:Carte du déménagement', 'card:Plan de migration', 'project:Alpha déménagement'].sort());
    expect(ids(demenage)).toContain(carte.id);
    const reu = await run(app, 'réuni');
    expect(reu.hits).toMatchObject([{ kind: 'meeting', id: reunion.id, title: 'Réunion de lancement' }]);
    expect(reu).toMatchObject({ total: 1, more: false, capped: false });
  });
  it('une carte n’est jamais à la fois carte et réunion ; un champ sans rôle n’est pas cherché', async () => {
    const { app, reunion } = await monde();
    const r = await run(app, 'lancement');
    expect(r.hits.filter((h) => h.id === reunion.id)).toHaveLength(1);
    expect(r.hits[0]!.kind).toBe('meeting');
    expect((await run(app, 'zzsecret')).total).toBe(0);
  });
  it('kinds restreint les familles ; projectId restreint au projet', async () => {
    const { app, alpha, beta } = await monde();
    const cartes = await run(app, 'demenagement', { kinds: ['card'] });
    expect(cartes.hits.every((h) => h.kind === 'card')).toBe(true);
    expect(cartes.total).toBe(2);
    const alphaOnly = await run(app, 'demenagement', { projectId: alpha.id });
    expect(alphaOnly.hits.every((h) => h.projectId === alpha.id)).toBe(true);
    expect((await run(app, 'demenagement', { projectId: beta.id })).total).toBe(1);
  });
  it('tous les mots, dans deux champs d’une même ligne', async () => {
    const { app, plan } = await monde();
    expect(ids(await run(app, 'migration marie'))).toEqual([plan.id]);
    expect(ids(await run(app, 'migration absent'))).toEqual([]);
  });
  it('requête trop courte ou vide : refusée avec une phrase fixe qui ne cite pas la requête', async () => {
    const { app } = await monde();
    await expect(run(app, 'x')).rejects.toMatchObject({ code: 'VALIDATION', message: 'Tapez au moins deux lettres.' });
    await expect(run(app, '   ')).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('t10 — tris (mode individuel)', () => {
  it('quatre tris, ordres déterministes et distincts là où ils doivent l’être', async () => {
    const { app } = await monde();
    const orders = new Map<string, string[]>();
    for (const sort of SEARCH_SORTS) {
      const r = await run(app, 'demenagement', { sort });
      orders.set(sort, r.hits.map((h) => h.title));
      expect(r.total).toBe(3);
      expect(ids(await run(app, 'demenagement', { sort }))).toEqual(ids(r));
    }
    expect(orders.get('title')).toEqual(['Alpha déménagement', 'Carte du déménagement', 'Plan de migration']);
    // Utiles d'abord : titre (mot entier) > description : « Plan de migration » n'a le mot que dans sa description.
    expect(orders.get('relevance')![2]).toBe('Plan de migration');
    // Par projet : Alpha (projet et sa carte) avant Bêta.
    expect(orders.get('project')![2]).toBe('Carte du déménagement');
  });
  it('coupe : offset, limit, total, more', async () => {
    const { app } = await monde();
    const p1 = await run(app, 'demenagement', { limit: 2 });
    expect(p1).toMatchObject({ total: 3, more: true });
    expect(p1.hits).toHaveLength(2);
    const p2 = await run(app, 'demenagement', { limit: 2, offset: 2 });
    expect(p2).toMatchObject({ total: 3, more: false });
    expect(ids(p1).concat(ids(p2))).toEqual(ids(await run(app, 'demenagement')));
  });
});

describe('t10 — archivées, corbeille, projet supprimé, projet clos', () => {
  it('cartes archivées et supprimées : seulement avec les cases, avec leur état', async () => {
    const { app, alpha, plan, autre } = await monde();
    await app.call('board.archiveCards', { projectId: alpha.id, viewKey: 'kanban', itemIds: [autre.id] });
    const item = await app.call('items.get', { id: plan.id });
    await app.call('items.delete', { id: plan.id, rev: item.rev });
    expect(ids(await run(app, 'cartons'))).toEqual([]);
    expect((await run(app, 'cartons', { includeArchived: true })).hits).toMatchObject([{ id: autre.id, state: 'archived' }]);
    expect(ids(await run(app, 'migration'))).toEqual([]);
    expect((await run(app, 'migration', { includeTrash: true })).hits).toMatchObject([{ id: plan.id, state: 'trash' }]);
  });
  it('projet supprimé : ni lui ni ses éléments par défaut ; avec la corbeille, état « trash » ; projet archivé ou clos : cherché sans étiquette', async () => {
    const { app, beta, carte, alpha } = await monde();
    const archive = await app.call('projects.create', { name: 'Projet rangé zeta', methodKey: 'builtin.simple' });
    app.requireSession().db.run("UPDATE projects SET status = 'archived' WHERE id = ?", archive.id);
    const clos = await app.call('projects.create', { name: 'Projet clos zeta', methodKey: 'builtin.simple' });
    app.requireSession().db.run("UPDATE projects SET status = 'closed' WHERE id = ?", clos.id);
    expect((await run(app, 'zeta')).hits.map((h) => [h.id, h.state]).sort()).toEqual([[archive.id, null], [clos.id, null]].sort());
    const b = await app.call('projects.get', { id: beta.id });
    await app.call('projects.delete', { id: beta.id, rev: b.project.rev });
    expect(titles(await run(app, 'bêta'))).toEqual([]);
    expect((await run(app, 'demenagement')).hits.some((h) => h.projectId === beta.id)).toBe(false);
    const avec = await run(app, 'demenagement', { includeTrash: true });
    expect(avec.hits.filter((h) => h.projectId === beta.id)).toMatchObject([{ id: carte.id, state: 'trash' }]);
    expect((await run(app, 'beta', { includeTrash: true })).hits).toMatchObject([{ kind: 'project', id: beta.id, state: 'trash' }]);
    expect(alpha.id).toBeTruthy();
  });
});

describe('t10 — données forgées (choix 12) : jamais une exception', () => {
  it('fiche non JSON, type inconnu, champ énorme, ligne d’archive d’un autre projet, identifiant hostile', async () => {
    const { app, alpha, beta, plan, autre } = await monde();
    const db = app.requireSession().db;
    const mauvais = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Fiche cassée déménagement' });
    // Outil extérieur : il retire d'abord la garde JSON posée à la création de l'espace (D-397).
    db.run('DROP TRIGGER IF EXISTS items_json_guard_update');
    db.run('UPDATE items SET fields = ? WHERE id = ?', 'ceci n est pas du json', mauvais.id);
    const inconnu = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Type inconnu déménagement' });
    db.run("UPDATE items SET type_key = 'inexistant' WHERE id = ?", inconnu.id);
    const gros = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Texte énorme' });
    db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ description: `${'a'.repeat(100_000)} filfin` }), gros.id);
    // Archive forgée : la carte `autre` d'Alpha déclarée archivée dans le projet Bêta : ignorée.
    db.run('INSERT INTO board_archived_cards (item_id, project_id, archived_at, archived_by) VALUES (?, ?, ?, ?)', autre.id, beta.id, '2026-01-01T00:00:00.000Z', 'x');
    const r = await run(app, 'demenagement');
    expect(r.hits.map((h) => h.title)).not.toContain('Fiche cassée déménagement');
    expect(r.hits.map((h) => h.title)).not.toContain('Type inconnu déménagement');
    expect(ids(await run(app, 'cartons'))).toEqual([autre.id]);
    expect((await run(app, 'cartons')).hits[0]!.state).toBeNull();
    expect((await run(app, 'filfin')).total).toBe(0);
    expect((await run(app, 'texte énorme')).total).toBe(1);
    expect(ids(await run(app, 'migration'))).toEqual([plan.id]);
    for (const bad of ['../x', 'x'.repeat(10_000), '', 'pas-un-identifiant', 42, ['a'], { a: 1 }, null]) {
      await expect(app.call('search.run', { query: 'demenagement', projectId: bad as never })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect((await run(app, 'demenagement', { projectId: '01a19cc2-adcd-79bd-b6b6-cca01ec7d48e' })).total).toBe(0);
    await expect(app.call('search.run', { query: 'ab', extra: true } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('search.run', { query: 'ab', limit: 101 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('search.run', { query: 'ab', includeTrash: 'oui' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('search.run', { query: 'ab', sort: 'hasard' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('deux recherches qui se croisent rendent chacune une réponse complète et exacte', async () => {
    const { app, plan } = await monde();
    const [a, b] = await Promise.all([run(app, 'migration'), run(app, 'demenagement')]);
    expect(ids(a)).toEqual([plan.id]);
    expect(b.total).toBe(3);
  });
});

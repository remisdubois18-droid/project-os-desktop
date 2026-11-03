/**
 * T9b (UC-04, UC-05) : modèles de tableau du poste et du compte (module `boardmodels`, table propre au poste). Enregistrer, lister, archiver,
 * restaurer ; clé de compte ; droits ; contenus forgés refusés en entier ; aucun modèle d'un autre compte ; aucun événement, aucune ligne de projet.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { PROVIDED_MODELS, type BoardContent } from '../../src/core/domain/board-model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const content = (): BoardContent => ({
  columns: [{ name: 'À faire', limit: 2 }, { name: 'Fait', limit: null }],
  intake: 1,
  labels: [{ name: 'Urgent', color: 'rouge' }],
  templates: [{ typeKey: 'carte', title: 'Modèle', fields: {}, labelNames: ['Urgent'], entries: ['Une case'] }],
  cards: [{ column: 0, typeKey: 'carte', title: 'Exemple', fields: { echeance: '2026-03-01' }, labelNames: ['Urgent'], lists: [{ title: 'Liste', entries: ['a'] }] }],
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
async function refused(p: Promise<unknown>, code?: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    if (code) expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error('un refus était attendu');
}
const rows = (a: BackendApp) => a.requireSession().db.all<{ id: string; account_key: string; archived_at: string | null }>('SELECT id, account_key, archived_at FROM board_models ORDER BY created_at, id');

describe('T9b : modèles de tableau — espace individuel', () => {
  it('enregistrer puis lister : un modèle, son contenu relu tel quel, clé de compte `local`, aucun identifiant', async () => {
    const { id } = await app.call('boardmodel.save', { name: 'Mon modèle', content: content() });
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    const state = await app.call('boardmodel.list', {});
    expect(state.available).toBe(true);
    expect(state.models).toHaveLength(1);
    expect(state.models[0]).toMatchObject({ id, name: 'Mon modèle', archivedAt: null, content: content() });
    expect(rows(app)).toEqual([{ id, account_key: 'local', archived_at: null }]);
    const stored = app.requireSession().db.get<{ data: string }>('SELECT data FROM board_models WHERE id = ?', id)!.data;
    expect(stored).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/);
  });
  it('archiver puis restaurer : idempotentes, jamais supprimé ; modèle inconnu : même phrase', async () => {
    const { id } = await app.call('boardmodel.save', { name: 'M', content: content() });
    expect(await app.call('boardmodel.archive', { id })).toEqual({ changed: true });
    expect(await app.call('boardmodel.archive', { id })).toEqual({ changed: false });
    expect((await app.call('boardmodel.list', {})).models[0]!.archivedAt).not.toBeNull();
    expect(rows(app)).toHaveLength(1);
    expect(await app.call('boardmodel.restore', { id })).toEqual({ changed: true });
    expect(await app.call('boardmodel.restore', { id })).toEqual({ changed: false });
    expect((await app.call('boardmodel.list', {})).models[0]!.archivedAt).toBeNull();
    const e = await refused(app.call('boardmodel.archive', { id: '11111111-1111-4111-8111-111111111111' }), 'NOT_FOUND');
    expect(e.message).toMatch(/n’existe pas/);
  });
  it('aucune méthode de suppression : le contrat n’en a pas', async () => {
    await refused(call(app, 'boardmodel.delete', { id: 'x' }));
    await refused(call(app, 'boardmodel.remove', { id: 'x' }));
  });
  it('aucun événement, aucune révision, aucune ligne de projet : l’historique et les projets ne bougent pas', async () => {
    const project = await app.call('projects.create', { name: 'P', methodKey: 'builtin.board' });
    const before = JSON.stringify([await app.call('history.list', { limit: 1000 }), await app.call('projects.get', { id: project.id })]);
    const { id } = await app.call('boardmodel.save', { name: 'M', content: content() });
    await app.call('boardmodel.archive', { id });
    await app.call('boardmodel.restore', { id });
    await app.call('boardmodel.list', {});
    expect(JSON.stringify([await app.call('history.list', { limit: 1000 }), await app.call('projects.get', { id: project.id })])).toBe(before);
  });
  it('le contenu d’un modèle fourni s’enregistre comme le sien', async () => {
    for (const m of PROVIDED_MODELS) await app.call('boardmodel.save', { name: m.name, content: m.content });
    expect((await app.call('boardmodel.list', {})).models.map((m) => m.name)).toEqual(PROVIDED_MODELS.map((m) => m.name));
  });
});

describe('T9b : contenus et noms forgés — refusés en entier, rien n’est écrit', () => {
  const forged: [string, unknown][] = [
    ['clé inconnue à la racine', { ...content(), projectId: 'x' }],
    ['identifiant glissé dans une colonne', { ...content(), columns: [{ name: 'A', limit: null, id: '11111111-1111-4111-8111-111111111111' }] }],
    ['nom de colonne de 10 000 signes', { ...content(), columns: [{ name: 'x'.repeat(10_000), limit: null }] }],
    ['nom de colonne à saut de ligne', { ...content(), columns: [{ name: 'a\nb', limit: null }] }],
    ['31 colonnes', { ...content(), columns: Array.from({ length: 31 }, (_, i) => ({ name: `C${i}`, limit: null })), cards: [], intake: null }],
    ['couleur hors palette', { ...content(), labels: [{ name: 'U', color: 'fluo' }] }],
    ['51 cartes d’exemple', { ...content(), cards: Array.from({ length: 51 }, (_, i) => ({ column: 0, typeKey: 'carte', title: `C${i}`, fields: {}, labelNames: [], lists: [] })) }],
    ['carte d’une colonne qui n’existe pas', { ...content(), cards: [{ column: 9, typeKey: 'carte', title: 'C', fields: {}, labelNames: [], lists: [] }] }],
    ['texte au lieu d’un contenu', 'x'],
    ['null', null],
    ['liste', []],
  ];
  it.each(forged)('contenu : %s', async (_, bad) => {
    await refused(app.call('boardmodel.save', { name: 'M', content: bad }), 'VALIDATION');
    expect(rows(app)).toEqual([]);
  });
  it.each([['vide', ''], ['blancs', '   '], ['61 signes', 'x'.repeat(61)], ['saut de ligne', 'a\nb'], ['blanc au début', ' A']])('nom : %s', async (_, name) => {
    await refused(app.call('boardmodel.save', { name, content: content() }), 'VALIDATION');
    expect(rows(app)).toEqual([]);
  });
  it('256 Kio au plus : un contenu trop gros est refusé', async () => {
    const many = { ...content(), templates: Array.from({ length: 50 }, (_, i) => ({ typeKey: 'carte', title: `M${i}`, fields: {}, labelNames: [], entries: Array.from({ length: 200 }, (__, j) => `${'é'.repeat(100)}${j}`) })) };
    await refused(app.call('boardmodel.save', { name: 'Gros', content: many }), 'VALIDATION');
    expect(rows(app)).toEqual([]);
  });
  it('paramètre inconnu (clé de compte, identifiant de projet) : refusé par le contrat', async () => {
    await refused(call(app, 'boardmodel.save', { name: 'M', content: content(), accountKey: 'autre' }));
    await refused(call(app, 'boardmodel.list', { accountKey: 'autre' }));
    await refused(call(app, 'boardmodel.save', { name: 'M' }));
  });
  it('200 modèles actifs au plus : le suivant est refusé, un archivé libère une place', async () => {
    const db = app.requireSession().db;
    for (let i = 0; i < 200; i++) db.run("INSERT INTO board_models (id, account_key, name, data, created_at, archived_at) VALUES (?, 'local', ?, ?, '2026-01-01T00:00:00.000Z', NULL)", `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, `M${i}`, JSON.stringify(content()));
    await refused(app.call('boardmodel.save', { name: 'Un de trop', content: content() }), 'VALIDATION');
    await app.call('boardmodel.archive', { id: '00000000-0000-4000-8000-000000000000' });
    await app.call('boardmodel.save', { name: 'Place libérée', content: content() });
  });
  it('une ligne stockée devenue illisible est rendue sans contenu, jamais une exception', async () => {
    const db = app.requireSession().db;
    db.run("INSERT INTO board_models (id, account_key, name, data, created_at, archived_at) VALUES ('00000000-0000-4000-8000-0000000000aa', 'local', 'Cassé', '{pas du json', '2026-01-01T00:00:00.000Z', NULL)");
    db.run("INSERT INTO board_models (id, account_key, name, data, created_at, archived_at) VALUES ('00000000-0000-4000-8000-0000000000ab', 'local', 'Hostile', ?, '2026-01-02T00:00:00.000Z', NULL)", JSON.stringify({ columns: 'x' }));
    const models = (await app.call('boardmodel.list', {})).models;
    expect(models.map((m) => [m.name, m.content])).toEqual([['Cassé', null], ['Hostile', null]]);
  });
});

describe('T9b : modèles de tableau — équipe : clé de compte, droits, aucun modèle d’un autre compte', () => {
  it('chaque compte ne voit et ne touche que les siens ; sans compte choisi, la liste est vide et l’écriture est refusée', async () => {
    const status = await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const camille = status.currentAccount!;
    const nina = await app.call('access.createAccount', { name: 'Nina' });
    const mine = await app.call('boardmodel.save', { name: 'Modèle de Camille', content: content() });
    expect(rows(app)).toEqual([{ id: mine.id, account_key: camille.id, archived_at: null }]);
    await app.call('access.selectAccount', { accountId: nina.id });
    expect(await app.call('boardmodel.list', {})).toEqual({ available: true, models: [] });
    const hers = await app.call('boardmodel.save', { name: 'Modèle de Nina', content: content() });
    expect((await app.call('boardmodel.list', {})).models.map((m) => m.name)).toEqual(['Modèle de Nina']);
    // Un modèle d'une autre personne : mêmes phrases qu'un modèle inconnu, rien n'est changé.
    await refused(app.call('boardmodel.archive', { id: mine.id }), 'NOT_FOUND');
    await refused(app.call('boardmodel.restore', { id: mine.id }), 'NOT_FOUND');
    expect(rows(app).find((r) => r.id === mine.id)!.archived_at).toBeNull();
    // Sans compte choisi, l'accès refuse tout appel (comme pour toute méthode ordinaire) avant le service : l'écran lit le statut sans trace et n'appelle pas.
    await app.call('access.leaveAccount');
    expect((await app.call('access.status')).currentAccount).toBeNull();
    await refused(app.call('boardmodel.list', {}), 'FORBIDDEN');
    await refused(app.call('boardmodel.save', { name: 'Sans compte', content: content() }), 'FORBIDDEN');
    await refused(app.call('boardmodel.archive', { id: hers.id }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: camille.id });
    expect((await app.call('boardmodel.list', {})).models.map((m) => m.name)).toEqual(['Modèle de Camille']);
  });
});

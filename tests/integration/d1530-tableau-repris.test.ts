/**
 * Reprise d'un tableau entier de Trello ou de Planner (D-1530 à D-1534 ; FN-07, MC-13), API réelle :
 * - l'aperçu n'écrit rien et annonce ce que l'exécution fait ; une empreinte périmée est refusée ;
 * - colonnes, statuts, étiquettes, cases, personnes, dates et commentaires se retrouvent sur les éléments ;
 * - un second export du même tableau ne reprend que les cartes nouvelles ; l'annulation retire ce que la reprise a créé.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BoardImportSettings, BoardImportTarget } from '../../src/core/contracts/api/imports-board';
import { testEnv, type TestEnv } from '../helpers/backend';
import { writeXlsx } from '../fixtures/imports/xlsx-builder';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const project = async (methodKey = 'builtin.simple') => (await app.call('projects.create', { name: 'Fête du quartier', methodKey })).id;

type Card = Record<string, unknown> & { id: string; name: string; idList: string };
const CARDS: Card[] = [
  {
    id: 'c1', name: 'Réserver la salle', desc: 'Voir **deux** salles', idList: 'l1', pos: 1, idMembers: ['m1', 'm2'], idLabels: ['e1', 'e2'],
    start: '2027-01-11T09:00:00.000Z', due: '2027-01-20T10:00:00.000Z', attachments: [{ name: 'Plan', url: 'https://exemple.test/plan' }],
  },
  { id: 'c2', name: 'Commander les tables', idList: 'l2', pos: 1, dueComplete: true, due: '2027-01-05T10:00:00.000Z', idLabels: ['e1'] },
  { id: 'c3', name: 'Envoyer les invitations', idList: 'l3', pos: 1 },
  { id: 'c4', name: 'Vieille idée', idList: 'l1', pos: 2, closed: true },
];
const trello = (cards: Card[] = CARDS, name = 'trello.json'): string => {
  const path = join(env.root, name);
  writeFileSync(path, JSON.stringify({
    id: 'tableau-1', name: 'Fête', cards,
    lists: [{ id: 'l1', name: 'À faire', pos: 1 }, { id: 'l2', name: 'Traiteur', pos: 2 }, { id: 'l3', name: 'Fait', pos: 3 }],
    labels: [{ id: 'e1', name: 'Budget', color: 'green' }, { id: 'e2', name: '', color: 'red' }],
    members: [{ id: 'm1', fullName: 'Camille Martin' }, { id: 'm2', fullName: 'Alex Petit' }],
    checklists: [{ id: 'k1', idCard: 'c1', name: 'Devis', checkItems: [{ name: 'Salle A', state: 'complete', pos: 1 }, { name: 'Salle B', state: 'incomplete', pos: 2, idMember: 'm2', due: '2027-01-15T10:00:00.000Z' }] }],
    actions: [{ type: 'commentCard', date: '2026-12-01T13:05:00.000Z', memberCreator: { fullName: 'Alex Petit' }, data: { card: { id: 'c1' }, text: 'Merci @Camille Martin de rappeler' } }],
  }));
  return path;
};

const preview = (target: BoardImportTarget, sourcePath: string, settings: BoardImportSettings = {}) => app.call('imports.previewBoard', { target, sourcePath, settings });
async function take(target: BoardImportTarget, sourcePath: string, settings: BoardImportSettings = {}) {
  const p = await preview(target, sourcePath, settings);
  return { p, batch: await app.call('imports.executeBoard', { target, sourcePath, settings, fingerprint: p.fingerprint }) };
}
const itemsOf = async (projectId: string) => app.call('items.list', { projectId, typeKeys: ['action'] });
const count = (table: string): number => Number(app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n);
const boardsOf = (projectId: string) => app.requireSession().projects.boards(projectId).filter((b) => b.retiredAt === null);

describe('Tableau Trello', () => {
  it('l’aperçu n’écrit rien, même pour un nouveau projet', async () => {
    const tables = ['projects', 'items', 'labels', 'import_batches', 'board_columns', 'people', 'events', 'card_comments'];
    const before = tables.map(count);
    const p = await preview({ newProject: { name: '', methodKey: 'builtin.simple' } }, trello());
    expect(tables.map(count)).toEqual(before);
    expect(p.problems).toEqual([]);
    expect(p.project).toMatchObject({ name: 'Fête', isNew: true });
    expect(p.counts).toMatchObject({ create: 3, archived: 1, labels: 2, lists: 1, entries: 2, comments: 2, error: 0 });
    expect(p.columns).toEqual([{ name: 'À faire', cards: 1 }, { name: 'Traiteur', cards: 1 }, { name: 'Fait', cards: 1 }]);
    expect(p.people.map((x) => [x.raw, x.status])).toEqual([['Alex Petit', 'new'], ['Camille Martin', 'new']]);
  });

  it('reprend colonnes, statuts, étiquettes, cases, personnes, dates et commentaires', async () => {
    const { batch } = await take({ newProject: { name: 'Ma fête', methodKey: 'builtin.simple' } }, trello());
    expect(batch.counts).toMatchObject({ created: 3, error: 0 });
    expect(batch.board).toMatchObject({ tool: 'trello', sourceKey: 'tableau-1', created: true });
    const items = await itemsOf(batch.projectId);
    const by = (title: string) => items.find((i) => i.title === title)!;
    const room = by('Réserver la salle');
    expect(room.fields).toMatchObject({ echeance: '2027-01-20', description: 'Voir **deux** salles' });
    expect(JSON.stringify(room.fields)).toContain('Camille Martin');
    const def = app.requireSession().projects.methodOf(app.requireSession().projects.get(batch.projectId));
    const category = (state: string | null) => def.workflows.flatMap((w) => w.states).find((s) => s.key === state)?.category;
    expect([category(room.state), category(by('Commander les tables').state), category(by('Envoyer les invitations').state)]).toEqual(['todo', 'done', 'done']);

    const list = await app.call('checklist.list', { itemId: room.id });
    expect(list.lists).toMatchObject([{ title: 'Devis', entries: [{ text: 'Salle A', done: true }, { text: 'Salle B', done: false, assignee: 'Alex Petit', dueOn: '2027-01-15' }] }]);
    const comments = (await app.call('comment.list', { itemId: room.id })).comments.map((c) => c.text);
    expect(comments[0]).toMatch(/^Alex Petit, le 01\/12\/2026 à \d\d:05, dans Trello :\nMerci Camille Martin de rappeler$/);
    expect(comments[1]).toContain('Pièce jointe : Plan, https://exemple.test/plan');
    expect(comments[1]).toContain('Alex Petit');

    const state = await app.call('label.get', { projectId: batch.projectId });
    expect(state.labels.map((l) => [l.name, l.color])).toEqual(expect.arrayContaining([['Budget', 'vert'], ['Rouge', 'rouge']]));
    const [board] = boardsOf(batch.projectId);
    expect(board!.name).toBe('Fête');
    const placed = await app.call('board.get', { projectId: batch.projectId, viewKey: board!.viewKey });
    expect(placed.columns.map((c) => c.label)).toEqual(['À faire', 'Traiteur', 'Fait']);
    const columnOf = (id: string) => placed.columns.find((c) => c.id === placed.placements.find((x) => x.itemId === id)?.columnId)?.label;
    expect(items.map((i) => columnOf(i.id)).sort()).toEqual(['Fait', 'Traiteur', 'À faire']);
    expect(columnOf(by('Commander les tables').id)).toBe('Traiteur');
  });

  it('range les cartes archivées dans les archives du tableau quand la personne le demande', async () => {
    const { batch } = await take({ projectId: await project() }, trello(), { archived: true });
    expect(batch.counts.created).toBe(4);
    const [board] = boardsOf(batch.projectId);
    const archive = await app.call('board.getArchive', { projectId: batch.projectId, viewKey: board!.viewKey });
    expect(JSON.stringify(archive)).toContain((await itemsOf(batch.projectId)).find((i) => i.title === 'Vieille idée')!.id);
  });

  it('un second export ne reprend que les cartes nouvelles, dans le même tableau', async () => {
    const projectId = await project();
    await take({ projectId }, trello());
    const { p, batch } = await take({ projectId }, trello([...CARDS, { id: 'c9', name: 'Louer une sono', idList: 'l2', pos: 9 }], 'encore.json'));
    expect(p.counts).toMatchObject({ create: 1, known: 3 });
    expect(p.board).toMatchObject({ name: 'Fête', reused: true });
    expect(batch.counts).toMatchObject({ created: 1, unchanged: 3 });
    expect(boardsOf(projectId)).toHaveLength(1);
    expect(await itemsOf(projectId)).toHaveLength(4);
    const none = await preview({ projectId }, trello(CARDS, 'pareil.json'));
    await expect(app.call('imports.executeBoard', { target: { projectId }, sourcePath: join(env.root, 'pareil.json'), settings: {}, fingerprint: none.fingerprint })).rejects.toThrow(/rien à reprendre/);
  });

  it('tient les cartes à part des éléments déjà présents, et l’annulation retire tableau, étiquettes et éléments', async () => {
    const projectId = await project();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Déjà là', fields: {} });
    const { p, batch } = await take({ projectId }, trello());
    expect(p.board.label).toBe('Fête');
    expect((await app.call('label.get', { projectId })).labels).toHaveLength(3);
    const reverted = await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    expect(reverted.revertedAt).not.toBeNull();
    expect((await itemsOf(projectId)).map((i) => i.title)).toEqual(['Déjà là']);
    expect(boardsOf(projectId)).toEqual([]);
    expect((await app.call('label.get', { projectId })).labels).toEqual([]);
    // Les cartes supprimées par l'annulation peuvent être reprises de nouveau.
    expect((await preview({ projectId }, trello())).counts.create).toBe(3);
  });

  it('refuse d’exécuter ce qui n’est plus l’aperçu confirmé, sans rien garder', async () => {
    const projectId = await project();
    const path = trello();
    const p = await preview({ projectId }, path);
    trello([...CARDS, { id: 'c9', name: 'Nouvelle', idList: 'l1' }]);
    await expect(app.call('imports.executeBoard', { target: { projectId }, sourcePath: path, settings: {}, fingerprint: p.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await itemsOf(projectId)).toEqual([]);
    expect(boardsOf(projectId)).toEqual([]);
    expect(count('import_batches')).toBe(0);
  });

  it('propose la fiche dont l’écriture est voisine ; la personne peut dire que c’en est une autre, ou l’écarter', async () => {
    const projectId = await project();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Déjà là', fields: { responsable: 'Camille Martín' } });
    const target = { projectId };
    const near = (await preview(target, trello())).people.find((x) => x.raw === 'Camille Martin')!;
    expect(['near', 'known']).toContain(near.status);
    expect(near.name).toBe('Camille Martín');
    const { batch } = await take(target, trello(), { people: { 'Camille Martin': '', 'Alex Petit': 'Alex Petit' } });
    const room = (await itemsOf(projectId)).find((i) => i.title === 'Réserver la salle')!;
    expect(room.fields.responsable).toBe('Alex Petit');
    expect((await app.call('comment.list', { itemId: room.id })).comments.at(-1)!.text).toContain('Camille Martin');
    expect(batch.counts.error).toBe(0);
  });

  it('garde « fait » dans une méthode sans statut, et le statut choisi par la personne ailleurs', async () => {
    const { batch } = await take({ projectId: await project('builtin.board') }, trello());
    const done = await app.call('board.getDone', { projectId: batch.projectId });
    expect(JSON.stringify(done)).toContain(batch.rows.find((r) => r.title === 'Commander les tables')!.itemId);

    const p = await preview({ projectId: await project() }, trello(), { states: { l2: 'en_cours' }, keepColumnOfDone: true });
    expect(p.progress.find((x) => x.key === 'l2')!.cards).toBe(1);
  });
});

/** Export au plus simple, pour les cas de bord trouvés à la relecture. */
const bare = (board: Record<string, unknown>, name = 'bord.json'): string => {
  const path = join(env.root, name);
  writeFileSync(path, JSON.stringify({ id: 'bord', name: 'Budget', lists: [{ id: 'l1', name: 'À faire' }], ...board }));
  return path;
};

describe('Cas de bord', () => {
  it('une étiquette du fichier au nom du tableau reste la sienne', async () => {
    const projectId = await project();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Déjà là', fields: {} });
    const path = bare({ labels: [{ id: 'e', name: 'Budget', color: 'red' }], cards: [{ id: 'a', name: 'A', idList: 'l1', idLabels: ['e'] }, { id: 'b', name: 'B', idList: 'l1' }] });
    const { p } = await take({ projectId }, path);
    expect(p.board.label).toBe('Budget (2)');
    const state = await app.call('label.get', { projectId });
    expect(state.labels.map((l) => [l.name, l.color]).sort()).toEqual([['Budget (2)', 'gris'], ['Budget', 'rouge']]);
    const red = state.labels.find((l) => l.color === 'rouge')!.id;
    expect(Number(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM label_assignments WHERE label_id = ?', red)!.n)).toBe(1);
  });

  it('deux noms longs qui se ressemblent restent deux étiquettes, et le nom entier est gardé', async () => {
    const long = 'Direction des systèmes et du numérique, pôle';
    const { p, batch } = await take({ projectId: await project() }, bare({
      labels: [{ id: 'n', name: `${long} Nord` }, { id: 's', name: `${long} Sud` }],
      cards: [{ id: 'a', name: 'A', idList: 'l1', idLabels: ['n'] }, { id: 'b', name: 'B', idList: 'l1', idLabels: ['s'] }],
    }));
    expect((await app.call('label.get', { projectId: batch.projectId })).labels).toHaveLength(2);
    expect(p.warnings.join()).toContain(`${long} Sud`);
    const b = batch.rows.find((r) => r.title === 'B')!.itemId!;
    expect((await app.call('comment.list', { itemId: b })).comments[0]!.text).toContain(`${long} Sud`);
  });

  it('annuler les deux reprises, dans un ordre ou dans l’autre, retire le tableau et ses étiquettes', async () => {
    for (const order of [[0, 1], [1, 0]]) {
      const projectId = await project();
      const lots = [(await take({ projectId }, trello())).batch, (await take({ projectId }, trello([...CARDS, { id: 'c9', name: 'Louer une sono', idList: 'l2', idLabels: ['e1'] }], 'encore.json'))).batch];
      for (const i of order) await app.call('imports.revert', { id: lots[i]!.id, reason: 'Essai' });
      expect(boardsOf(projectId)).toEqual([]);
      expect((await app.call('label.get', { projectId })).labels).toEqual([]);
    }
  });

  it('au-delà de 30 colonnes, une carte nouvelle va dans la dernière au lieu de tout refuser', async () => {
    const projectId = await project();
    const lists = Array.from({ length: 32 }, (_, i) => ({ id: `l${i}`, name: `Liste ${i}`, pos: i }));
    await take({ projectId }, bare({ lists, cards: [{ id: 'a', name: 'A', idList: 'l0' }] }));
    const { p, batch } = await take({ projectId }, bare({ lists, cards: [{ id: 'a', name: 'A', idList: 'l0' }, { id: 'z', name: 'Z', idList: 'l31' }] }, 'suite.json'));
    expect(p.problems).toEqual([]);
    expect(p.warnings.join()).toContain('30 colonnes au plus');
    const z = batch.rows.find((r) => r.title === 'Z')!.itemId!;
    expect((await app.call('comment.list', { itemId: z })).comments[0]!.text).toContain('Liste 31');
  });

  it('des valeurs hors bornes ne font perdre ni la carte ni le reste du fichier', async () => {
    const { p, batch } = await take({ projectId: await project() }, bare({
      members: [{ id: 'm', fullName: 'constructor' }, { id: 'n', fullName: 'N'.repeat(900) }],
      checklists: [{ id: 'k', idCard: 'a', name: 'L', checkItems: [{ name: 'Case', due: '0001-02-03T10:00:00Z' }] }],
      cards: [{ id: 'a', name: 'A', idList: 'l1', due: '0001-02-03T10:00:00Z', desc: 'x '.repeat(60_000), idMembers: ['m', 'n'], badges: { comments: 2 } }, { id: 'a', name: 'Double', idList: 'l1' }, { id: 'v', name: 'Vieille', idList: 'l1', closed: true, badges: { comments: 9 } }],
    }));
    expect(p.counts).toMatchObject({ create: 1, error: 0 });
    expect(p.warnings.join()).toMatch(/2 commentaires plus anciens manquent/);
    expect(p.warnings.join()).toMatch(/deux fois/);
    expect(batch.counts.created).toBe(1);
  });
});

const HEADER = ['Task ID', 'Task Name', 'Bucket Name', 'Progress', 'Priority', 'Assigned To', 'Created By', 'Created Date', 'Start date', 'Due date', 'Late', 'Completed Date', 'Completed By', 'Completed Checklist Items', 'Checklist Items', 'Labels', 'Description'];
const planner = (rows: string[][]): string => {
  const path = join(env.root, 'plan.xlsx');
  writeXlsx(path, [{ name: 'Tasks', rows: [HEADER, ...rows] }, { name: 'Plan name', rows: [['Plan name', 'Déménagement'], ['Plan ID', 'plan-1']] }]);
  return path;
};

describe('Plan Planner', () => {
  const ROWS = [
    ['t1', 'Trier les archives', 'Préparer', 'In progress', 'Urgent', 'Camille Martin;Alex Petit', 'X', '', '01/04/2027', '02/05/2027', 'false', '', '', '1/2', 'Cave;Grenier', 'Papier;Tri', 'Tout voir'],
    ['t2', 'Fermer le bail', 'Partir', 'Completed', 'Medium', '', 'X', '', '', '03/06/2027', 'false', '', '', '', '', '', ''],
  ];

  it('range par compartiment, le statut vient de l’avancement, et l’ordre des dates se choisit', async () => {
    const projectId = await project();
    const path = planner(ROWS);
    const p = await preview({ projectId }, path);
    expect(p).toMatchObject({ tool: 'planner', dateOrder: { order: 'mdy', certain: false }, counts: { create: 2, entries: 2 } });
    const { batch } = await take({ projectId }, path, { dateOrder: 'dmy' });
    const items = await itemsOf(projectId);
    const t1 = items.find((i) => i.title === 'Trier les archives')!;
    expect(t1.fields.echeance).toBe('2027-05-02');
    expect(boardsOf(projectId)[0]!.name).toBe('Déménagement');
    const board = await app.call('board.get', { projectId, viewKey: boardsOf(projectId)[0]!.viewKey });
    expect(board.columns.map((c) => c.label)).toEqual(['Préparer', 'Partir']);
    expect(batch.rows.every((r) => r.message === null)).toBe(true);
    expect((await app.call('comment.list', { itemId: t1.id })).comments.at(-1)!.text).toMatch(/^Repris de Planner :/);
  });
});

describe('MC-13 : un export de Trello dans l’import ordinaire', () => {
  it('est reconnu et mène à la reprise, sans tableau vide', async () => {
    const target = { projectId: await project() };
    const path = join(env.root, 'export.txt');
    writeFileSync(path, JSON.stringify({ name: 'Fête', lists: [], cards: [] }));
    for (const sourcePath of [trello(), path]) {
      await expect(app.call('imports.preview', { target, sourcePath, typeKey: 'action', settings: {} })).rejects.toMatchObject({ code: 'VALIDATION', details: { board: 'trello' } });
    }
    const other = join(env.root, 'autre.json');
    writeFileSync(other, '{"a":1}');
    await expect(app.call('imports.preview', { target, sourcePath: other, typeKey: 'action', settings: {} })).rejects.toThrow(/JSON/);
    await expect(preview(target, other)).rejects.toThrow(/n’est pas l’export d’un tableau/);
  });
});

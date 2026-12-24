/**
 * Présentation du tableau Kanban (D-551, D-552) et changements de statut relus au Journal (D-553), sur l'API réelle : bornes, refus,
 * une ligne au Journal par geste, suppression définitive, copie de colonne, fichier du projet.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BoardViewConfig } from '../../src/core/contracts/api/boards';
import { PosError } from '../../src/core/contracts/errors';
import { DEFAULT_DISPLAY } from '../../src/core/domain/board-display';
import { VIEWS_PER_BOARD_MAX } from '../../src/core/domain/board-look';
import { testEnv, type TestEnv } from '../helpers/backend';
import { hostileKit, type Kit } from './f1a-montage';

let env: TestEnv | undefined;
let kit: Kit | undefined;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = kit = undefined;
});

const VIEW = 'kanban';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const config = (more: Partial<BoardViewConfig['display']> = {}): BoardViewConfig => ({ display: { ...DEFAULT_DISPLAY, ...more }, filter: null });

async function rejected(p: Promise<unknown>, code: string): Promise<string> {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(PosError);
  expect((e as PosError).code, (e as PosError).message).toBe(code);
  return (e as PosError).message;
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Nouveau site', methodKey: 'builtin.simple' });
  const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
  const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Préparer la maquette' });
  const columns = (await app.call('board.get', { projectId: project.id, viewKey: VIEW })).columns;
  return { app, project, other, card: card!, columns, at: { projectId: project.id, viewKey: VIEW } };
}
const boardEvents = async (app: BackendApp, projectId: string) =>
  (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.action.startsWith('board.')).map((e) => e.action);
const file = (name: string, bytes: Buffer) => {
  const path = join(env!.root, name);
  writeFileSync(path, bytes);
  return path;
};

describe('colonnes', () => {
  it('couleur, consigne et minimum : posés, relus, retirés ; une valeur identique n’écrit rien', async () => {
    const { app, project, columns, at } = await setup();
    const look = { ...at, columnId: columns[0]!.id, color: 'vert' as const, note: 'Relue par deux personnes\navant de sortir', minCards: 2 };
    const before = await boardEvents(app, project.id);
    expect((await app.call('board.setColumnLook', look)).columns).toEqual([{ columnId: columns[0]!.id, color: 'vert', note: look.note, minCards: 2 }]);
    await app.call('board.setColumnLook', look);
    expect((await boardEvents(app, project.id)).length).toBe(before.length + 1);
    expect((await app.call('board.setColumnLook', { ...look, color: null, note: ' ', minCards: null })).columns).toEqual([]);
  });

  it('refus : colonne d’un autre projet, caractère caché, minimum au-dessus de la limite, projet clos', async () => {
    const { app, project, other, columns, at } = await setup();
    const look = { ...at, columnId: columns[0]!.id, color: null, note: '', minCards: null };
    await rejected(app.call('board.setColumnLook', { ...look, projectId: other.id, note: 'x' }), 'NOT_FOUND');
    await rejected(app.call('board.setColumnLook', { ...look, note: 'a\u202Eb' }), 'VALIDATION');
    await app.call('board.setLimit', { ...at, columnKey: columns[0]!.id, limit: 3 });
    expect(await rejected(app.call('board.setColumnLook', { ...look, minCards: 4 }), 'VALIDATION')).toContain('(3)');
    await rejected((app.call as (m: string, p: unknown) => Promise<unknown>).call(app, 'board.setColumnLook', { ...look, color: '#f00' }), 'VALIDATION');
    app.requireSession().db.run(`UPDATE projects SET status = 'archived' WHERE id = ?`, project.id);
    await expect(app.call('board.setColumnLook', { ...look, note: 'x' })).rejects.toBeInstanceOf(PosError);
  });

  it('la limite ne passe pas sous le minimum ; une consigne forgée est bornée à la lecture', async () => {
    const { app, columns, at } = await setup();
    const look = { ...at, columnId: columns[0]!.id, color: null, note: 'Courte', minCards: 3 };
    await app.call('board.setColumnLook', look);
    expect(await rejected(app.call('board.setLimit', { ...at, columnKey: columns[0]!.id, limit: 2 }), 'VALIDATION')).toContain('(3)');
    await app.call('board.setLimit', { ...at, columnKey: columns[0]!.id, limit: 3 });
    const db = app.requireSession().db;
    db.run('UPDATE board_column_looks SET note = ?', 'x'.repeat(5000));
    expect((await app.call('board.getLook', at)).columns[0]!.note).toHaveLength(300);
  });
  it('copier une colonne emporte sa présentation', async () => {
    const { app, columns, at } = await setup();
    await app.call('board.setColumnLook', { ...at, columnId: columns[0]!.id, color: 'bleu', note: 'Consigne', minCards: 1 });
    const copy = await app.call('board.copyColumn', { ...at, sourceId: columns[0]!.id, label: 'Copie', rank: 'zz' });
    expect((await app.call('board.getLook', at)).columns.find((c) => c.columnId === copy.id)).toMatchObject({ color: 'bleu', note: 'Consigne', minCards: 1 });
  });
});

describe('couvertures', () => {
  it('une couleur, puis une image jointe, puis rien', async () => {
    const { app, card, at } = await setup();
    expect((await app.call('board.setCover', { itemId: card.id, cover: { color: 'rose' } })).cover).toEqual({ itemId: card.id, color: 'rose' });
    const { files } = await app.call('cardfile.add', { itemId: card.id, sourcePath: file('plan.png', PNG) });
    await app.call('board.setCover', { itemId: card.id, cover: { fileId: files[0]!.id } });
    expect((await app.call('board.getLook', at)).covers).toEqual([{ itemId: card.id, fileId: files[0]!.id, fileName: 'plan.png' }]);
    const image = await app.call('cardfile.image', { id: files[0]!.id });
    expect([image.imageType, Buffer.from(image.dataBase64, 'base64').equals(PNG)]).toEqual(['image/png', true]);
    // La pièce retirée emporte la couverture à l'écran.
    await app.call('cardfile.remove', { id: files[0]!.id });
    expect((await app.call('board.getLook', at)).covers).toEqual([]);
    expect((await app.call('board.setCover', { itemId: card.id, cover: null })).cover).toBeNull();
  });

  it('refus : image de plus de 5 Mo', async () => {
    const { app, card } = await setup();
    const big = (await app.call('cardfile.add', { itemId: card.id, sourcePath: file('grande.png', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)])) })).files[0]!;
    expect(await rejected(app.call('board.setCover', { itemId: card.id, cover: { fileId: big.id } }), 'VALIDATION')).toContain('5 Mo');
  });
  it('refus : pièce d’une autre carte, fichier qui n’est pas une image, image déguisée', async () => {
    const { app, project, card } = await setup();
    const second = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Autre' });
    const png = (await app.call('cardfile.add', { itemId: second!.id, sourcePath: file('a.png', PNG) })).files[0]!;
    const list = (await app.call('cardfile.add', { itemId: card.id, sourcePath: file('b.txt', Buffer.from('texte')) }), await app.call('cardfile.add', { itemId: card.id, sourcePath: file('faux.png', Buffer.from('<html>')) })).files;
    const id = (name: string) => list.find((f) => f.fileName === name)!.id;
    await rejected(app.call('board.setCover', { itemId: card.id, cover: { fileId: png.id } }), 'NOT_FOUND');
    await rejected(app.call('board.setCover', { itemId: card.id, cover: { fileId: id('b.txt') } }), 'VALIDATION');
    await rejected(app.call('cardfile.image', { id: id('b.txt') }), 'VALIDATION');
    await rejected(app.call('cardfile.image', { id: id('faux.png') }), 'VALIDATION');
  });

  it('la suppression définitive de la carte efface sa couverture', async () => {
    const { app, card, project } = await setup();
    await app.call('board.setCover', { itemId: card.id, cover: { color: 'gris' } });
    const kept = await app.call('items.get', { id: card.id });
    await app.call('items.delete', { id: card.id, rev: kept.rev });
    await rejected(app.call('board.setCover', { itemId: card.id, cover: null }), 'IMMUTABLE');
    expect(app.requireSession().db.all('SELECT item_id FROM board_card_covers')).toHaveLength(1);
    await app.call('trash.purge', { projectId: project.id, targets: [{ kind: 'item', id: card.id }] });
    expect(app.requireSession().db.all('SELECT item_id FROM board_card_covers')).toHaveLength(0);
  });
});

describe('affichages gardés', () => {
  it('créer, renommer, choisir pour l’ouverture, supprimer', async () => {
    const { app, project, at } = await setup();
    const a = await app.call('board.saveView', { ...at, name: '  Par  personne ', config: config({ lanes: 'person' }) });
    expect(a).toMatchObject({ name: 'Par personne', isDefault: false });
    const b = await app.call('board.saveView', { ...at, name: 'Urgences', config: { ...config({ columns: 'due' }), filter: { text: '', labelIds: [], noLabel: false, people: [], noPerson: false, due: ['late'], done: 'hide', mine: true } } });
    await app.call('board.setDefaultView', { ...at, id: a.id });
    await app.call('board.setDefaultView', { ...at, id: b.id });
    expect((await app.call('board.getLook', at)).views.map((v) => [v.name, v.isDefault])).toEqual([['Par personne', false], ['Urgences', true]]);
    const renamed = await app.call('board.saveView', { ...at, id: b.id, name: 'Ma semaine', config: b.config });
    expect(renamed).toMatchObject({ id: b.id, name: 'Ma semaine', isDefault: true });
    await app.call('board.setDefaultView', { ...at, id: null });
    await app.call('board.removeView', { ...at, id: a.id });
    expect((await app.call('board.getLook', at)).views.map((v) => [v.name, v.isDefault])).toEqual([['Ma semaine', false]]);
    expect((await boardEvents(app, project.id)).filter((x) => x.startsWith('board.view'))).toHaveLength(7);
  });

  it('une personne renommée l’est aussi dans le filtre gardé', async () => {
    const { app, project, at } = await setup();
    const nadia = (await app.call('people.add', { name: 'Nadia Benali' })) as { people: { id: string; name: string }[] };
    const filter = { text: '', labelIds: [], noLabel: false, people: ['Nadia Benali', 'Autre personne'], noPerson: false, due: [], done: 'all' as const, mine: false };
    await app.call('board.saveView', { ...at, name: 'Nadia', config: { ...config(), filter } });
    await app.call('people.rename', { id: nadia.people.find((p) => p.name === 'Nadia Benali')!.id, name: 'Nadia Morel' });
    expect((await app.call('board.getLook', at)).views[0]!.config.filter?.people).toEqual(['Nadia Morel', 'Autre personne']);
    expect((await boardEvents(app, project.id)).filter((x) => x === 'board.viewSaved')).toHaveLength(2);
  });
  it('refus : nom vide ou déjà pris, vingt au plus, autre projet ; une ligne illisible est écartée', async () => {
    const { app, other, at } = await setup();
    await rejected(app.call('board.saveView', { ...at, name: '  ', config: config() }), 'VALIDATION');
    const first = await app.call('board.saveView', { ...at, name: 'Équipe', config: config() });
    await rejected(app.call('board.saveView', { ...at, name: 'equipe', config: config() }), 'VALIDATION');
    await rejected(app.call('board.removeView', { ...at, projectId: other.id, id: first.id }), 'NOT_FOUND');
    await rejected(app.call('board.setDefaultView', { ...at, id: '00000000-0000-4000-8000-000000000000' }), 'NOT_FOUND');
    for (let i = 1; i < VIEWS_PER_BOARD_MAX; i++) await app.call('board.saveView', { ...at, name: `Vue ${i}`, config: config() });
    await rejected(app.call('board.saveView', { ...at, name: 'De trop', config: config() }), 'VALIDATION');
    app.requireSession().db.run(`UPDATE board_views SET config = '{"display":1}' WHERE id = ?`, first.id);
    expect((await app.call('board.getLook', at)).views).toHaveLength(VIEWS_PER_BOARD_MAX - 1);
  });
});

describe('changements de statut (mesures)', () => {
  it('relus dans l’ordre, pour les cartes du tableau seulement ; aucune écriture', async () => {
    const { app, project, card, at } = await setup();
    const [first] = await app.call('items.availableTransitions', { id: card.id });
    const moved = await app.call('items.transition', { id: card.id, rev: card.rev, to: first!.to });
    await app.call('items.update', { id: card.id, rev: moved.rev, title: 'state' });
    const before = (await boardEvents(app, project.id)).length;
    const flow = await app.call('board.getFlow', at);
    const mine = flow.cards.find((c) => c.itemId === card.id)!;
    expect(mine).toMatchObject({ state: first!.to, steps: [{ from: card.state, to: first!.to }] });
    expect((await boardEvents(app, project.id)).length).toBe(before);
    expect((await app.call('board.getFlow', { ...at, projectId: project.id })).cards.every((c) => c.createdAt !== '')).toBe(true);
  });
});

describe('fichier du projet', () => {
  it('la présentation part avec le projet et se relit chez le receveur', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const project = await a.call('projects.create', { name: 'À transmettre', methodKey: 'builtin.simple' });
    const at = { projectId: project.id, viewKey: VIEW };
    const card = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte' });
    const columnId = (await a.call('board.get', at)).columns[0]!.id;
    await a.call('board.setColumnLook', { ...at, columnId, color: 'jaune', note: 'Consigne', minCards: null });
    await a.call('board.setCover', { itemId: card!.id, cover: { color: 'violet' } });
    await a.call('board.saveView', { ...at, name: 'Par personne', config: config({ lanes: 'person' }) });
    const filePath = join(kit.env.root, 'recus', 'presentation.posprojet');
    await a.call('projectfile.build', { projectId: project.id, filePath, plain: true });
    const seen = await kit.inspectOk(filePath);
    await b.call('projectfile.apply', { filePath, expected: { bodySha256: seen.bodySha256, signerFingerprint: seen.signature.fingerprint } });
    expect(await b.call('board.getLook', at)).toEqual(await a.call('board.getLook', at));
    expect((await b.call('board.getLook', at)).covers).toHaveLength(1);
  }, 120_000);
});

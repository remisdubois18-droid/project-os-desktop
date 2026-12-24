/** D-591 — classement des documents en dossiers : gestes, refus, et rien de perdu à la suppression. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const page = async (title: string) => {
  const { method } = await app.call('projects.get', { id: projectId });
  return (await app.call('documents.createPage', { projectId, typeKey: typesWithTrait(method.definition, 'document')[0]!.key, title })).item.id;
};
const folder = (name: string, parentId: string | null = null) => app.call('documents.createShelf', { projectId, name, parentId });
const shelves = () => app.call('documents.shelves', { projectId });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('D-591 — dossiers de documents', () => {
  it('ranger, renommer, déplacer ; supprimer un dossier remonte son contenu', async () => {
    const doc = await page('Note');
    const a = await folder('Marchés');
    const b = await folder('Lot 2', a.id);
    const c = await folder('Plans', b.id);
    await app.call('documents.shelve', { documentId: doc, folderId: b.id });
    expect((await shelves()).places).toEqual({ [doc]: b.id });
    expect((await app.call('documents.updateShelf', { folderId: b.id, name: 'Lot 3' })).name).toBe('Lot 3');
    expect(await app.call('documents.removeShelf', { folderId: b.id })).toEqual({ moved: 2 });
    let now = await shelves();
    expect(now.places).toEqual({ [doc]: a.id });
    expect(now.folders.find((f) => f.id === c.id)!.parentId).toBe(a.id);
    await app.call('documents.removeShelf', { folderId: a.id });
    now = await shelves();
    expect(now).toMatchObject({ places: {}, folders: [{ id: c.id, parentId: null }] });
    expect((await app.call('documents.list', { projectId })).map((d) => d.item.id)).toEqual([doc]);
    const history = await app.call('history.list', { projectId });
    expect(history.map((e) => e.action)).toEqual(expect.arrayContaining(['documents.shelf_created', 'documents.shelf_renamed', 'documents.shelf_removed', 'documents.shelved']));
  });

  it('refus : nom déjà pris au même endroit, dossier dans l’un des siens, plus de six niveaux, dossier d’un autre projet', async () => {
    const a = await folder('Marchés');
    const b = await folder('Marchés', a.id);
    await expect(folder('marches')).rejects.toThrow(/existe déjà/);
    await expect(app.call('documents.updateShelf', { folderId: a.id, parentId: b.id })).rejects.toThrow(/l’un des siens/);
    let at = b.id;
    for (let i = 3; i <= 6; i++) at = (await folder(`N${i}`, at)).id;
    await expect(folder('N7', at)).rejects.toThrow(/6 niveaux/);
    const deep = await folder('Autre');
    await folder('Dedans', deep.id);
    await expect(app.call('documents.updateShelf', { folderId: deep.id, parentId: (await shelves()).folders.find((f) => f.name === 'N5')!.id })).rejects.toThrow(/6 niveaux/);
    const other = (await app.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: 'builtin.simple' })).id;
    const foreign = await app.call('documents.createShelf', { projectId: other, name: 'X', parentId: null });
    await expect(folder('Y', foreign.id)).rejects.toThrow(/n’existe plus dans ce projet/);
    const doc = await page('Note');
    await expect(app.call('documents.shelve', { documentId: doc, folderId: foreign.id })).rejects.toThrow(/autre projet/);
    expect((await shelves()).places).toEqual({});
  });

  it('un homonyme remonté prend un numéro ; seul un document se range ; une page se crée rangée ou pas du tout', async () => {
    await folder('Plans');
    const a = await folder('Marchés');
    const inner = await folder('Plans', a.id);
    await app.call('documents.removeShelf', { folderId: a.id });
    expect((await shelves()).folders.map((f) => f.name).sort()).toEqual(['Plans', 'Plans (2)']);
    const { method } = await app.call('projects.get', { id: projectId });
    const action = await app.call('items.create', { projectId, typeKey: typesWithTrait(method.definition, 'action')[0]!.key, title: 'Relire' });
    await expect(app.call('documents.shelve', { documentId: action.id, folderId: inner.id })).rejects.toThrow(/Seul un document/);
    const typeKey = typesWithTrait(method.definition, 'document')[0]!.key;
    const made = await app.call('documents.createPage', { projectId, typeKey, title: 'Rangée', folderId: inner.id });
    expect((await shelves()).places).toEqual({ [made.item.id]: inner.id });
    await app.call('documents.removeShelf', { folderId: inner.id });
    await expect(app.call('documents.createPage', { projectId, typeKey, title: 'Perdue', folderId: inner.id })).rejects.toThrow(/n’existe plus/);
    expect((await app.call('documents.list', { projectId })).map((d) => d.item.title)).toEqual(['Rangée']);
  });

  it('projet clôturé : rien ne se range', async () => {
    const doc = await page('Note');
    const a = await folder('Marchés');
    const { project } = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
    await expect(app.call('documents.shelve', { documentId: doc, folderId: a.id })).rejects.toThrow();
    await expect(app.call('documents.removeShelf', { folderId: a.id })).rejects.toThrow();
    expect((await shelves()).folders).toHaveLength(1);
  });
});

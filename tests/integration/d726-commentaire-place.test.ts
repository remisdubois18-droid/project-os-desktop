/**
 * D-726 : un commentaire posé à un endroit d'une version PDF ou image d'un document. API réelle, base temporaire : ce qui se garde, ce qui est
 * refusé, ce que disent le fil et le Journal, la suppression, le fichier de projet et l'effacement définitif.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let n = 0;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Endroits' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Archives', code: 'ARC', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => env.cleanup());

const fichier = (name: string, data: Buffer | string): string => {
  const dir = join(env.root, `src-${n++}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), data);
  return join(dir, name);
};
const importer = async (name: string, data: Buffer | string) => {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: fichier(name, data), title: name });
  return { id: d.item.id, v1: d.versions[0]!.id };
};
const png = () => makePng(40, 30);
const fil = async (itemId: string) => (await app.call('comment.list', { itemId })).comments;

describe('un endroit commenté', () => {
  it('PDF : page et position gardées, avec le numéro de la version ; le commentaire ordinaire n’en a pas', async () => {
    const d = await importer('plan.pdf', makePdf(3));
    await app.call('comment.add', { itemId: d.id, text: 'Chiffre à revoir', place: { versionId: d.v1, page: 3, x: 2500, y: 10_000 } });
    await app.call('comment.add', { itemId: d.id, text: 'En général' });
    const [place, simple] = await fil(d.id);
    expect(place!.place).toEqual({ versionId: d.v1, page: 3, x: 2500, y: 10_000, version: 1, kind: 'pdf' });
    expect(simple).not.toHaveProperty('place');
  });

  it('une version de plus laisse l’endroit sur la sienne', async () => {
    const d = await importer('plan.pdf', makePdf(1));
    await app.call('comment.add', { itemId: d.id, text: 'Ici', place: { versionId: d.v1, page: 1, x: 1, y: 2 } });
    const plus = await app.call('documents.importVersion', { documentId: d.id, sourcePath: fichier('plan.pdf', makePdf(2)) });
    const v2 = plus.versions.at(-1)!.id;
    await app.call('comment.add', { itemId: d.id, text: 'Là', place: { versionId: v2, page: 2, x: 3, y: 4 } });
    expect((await fil(d.id)).map((c) => [c.place?.version, c.place?.page])).toEqual([[1, 1], [2, 2]]);
  });

  it('image : une seule page', async () => {
    const d = await importer('photo.png', png());
    await app.call('comment.add', { itemId: d.id, text: 'Ce coin', place: { versionId: d.v1, page: 1, x: 0, y: 0 } });
    expect((await fil(d.id))[0]!.place).toMatchObject({ kind: 'image', page: 1 });
    await expect(app.call('comment.add', { itemId: d.id, text: 'Ailleurs', place: { versionId: d.v1, page: 2, x: 0, y: 0 } })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Une image n’a qu’une page.' });
  });

  it('refusé, rien d’écrit : version d’un autre document, fichier converti, position hors de la page', async () => {
    const d = await importer('plan.pdf', makePdf(1));
    const autre = await importer('photo.png', png());
    const texte = await importer('notes.rtf', '{\\rtf1 Bonjour}');
    const poser = (itemId: string, place: { versionId: string; page: number; x: number; y: number }) => app.call('comment.add', { itemId, text: 'Non', place });
    await expect(poser(d.id, { versionId: autre.v1, page: 1, x: 0, y: 0 })).rejects.toThrow(/Cette version du document n’existe pas/);
    await expect(poser(texte.id, { versionId: texte.v1, page: 1, x: 0, y: 0 })).rejects.toThrow(/Seuls un PDF et une image/);
    for (const faux of [{ x: -1 }, { x: 10_001 }, { y: 0.5 }, { page: 0 }]) await expect(poser(d.id, { versionId: d.v1, page: 1, x: 0, y: 0, ...faux })).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const x of [d, autre, texte]) expect(await fil(x.id)).toEqual([]);
  });

  it('le Journal dit l’endroit ; modifier garde l’endroit ; supprimer vide le texte et laisse la ligne', async () => {
    const d = await importer('plan.pdf', makePdf(2));
    await app.call('comment.add', { itemId: d.id, text: 'Avant', place: { versionId: d.v1, page: 2, x: 5, y: 6 } });
    const id = (await fil(d.id))[0]!.id;
    const ajout = (await app.call('history.list', { entityId: d.id, limit: 50 })).find((e) => e.action === 'comment.added')!;
    expect(ajout.data).toMatchObject({ Endroit: 'Page 2 de la version 1' });
    await app.call('comment.edit', { id, text: 'Après' });
    expect((await fil(d.id))[0]).toMatchObject({ text: 'Après', place: { page: 2, x: 5, y: 6 } });
    await app.call('comment.remove', { id });
    expect((await fil(d.id))[0]).toMatchObject({ text: '', place: { page: 2 } });
    expect((await app.call('comment.list', { itemId: d.id })).count).toBe(0);
  });

  it('une version absente d’ici, ou celle d’un autre document écrite à la main : endroit dit inconnu, sans rien en montrer', async () => {
    const d = await importer('plan.pdf', makePdf(1));
    const autre = await importer('photo.png', png());
    await app.call('comment.add', { itemId: d.id, text: 'Ici', place: { versionId: d.v1, page: 1, x: 1, y: 1 } });
    app.requireSession().db.run('UPDATE card_comments SET version_id = ?', autre.v1);
    expect((await fil(d.id))[0]!.place).toMatchObject({ version: null, kind: null });
  });

  it('la base elle-même refuse une position impossible', async () => {
    const d = await importer('plan.pdf', makePdf(1));
    await app.call('comment.add', { itemId: d.id, text: 'Ici', place: { versionId: d.v1, page: 1, x: 1, y: 1 } });
    const db = app.requireSession().db;
    for (const cell of ['place_x = 10001', 'place_y = -1', 'place_page = 0', "place_x = 'loin'", 'place_x = NULL', 'version_id = NULL', 'place_page = NULL, place_x = NULL, place_y = NULL']) expect(() => db.run(`UPDATE card_comments SET ${cell}`), cell).toThrow();
  });
});

/** D-1084 : le texte reconnu sur un scan se trouve par la recherche, se garde sur ce poste et part avec son dernier fichier. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ScanTexts } from '../../src/backend/modules/search/scan-texts';
import { SearchService } from '../../src/backend/modules/search/service';
import { PDF_TEXT_NOTES } from '../../src/backend/util/pdf-text';
import { registerScanReader } from '../../src/backend/util/scan-text';
import type { ScanKind } from '../../src/core/documents/scan-text';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
const asked: { kind: ScanKind; size: number }[] = [];
let answer: (kind: ScanKind) => unknown;

beforeEach(() => {
  // La lecture de fond part trois secondes après l'ouverture : sur une machine lente, elle passait avant celle que l'essai demande.
  vi.spyOn(ScanTexts.prototype, 'watch').mockImplementation(() => undefined);
  asked.length = 0;
  answer = (kind) => ({ ok: true, pages: ['', kind === 'pdf' ? 'Attestation signée par Hélène Marchand' : 'Plan du préau'], cut: false });
  registerScanReader(async ({ kind, bytes }) => {
    asked.push({ kind, size: bytes.length });
    return answer(kind);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  registerScanReader(null);
  env?.cleanup();
});

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** PDF d'une page sans aucun texte. */
const BLANK_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\ntrailer\n<< /Size 4 /Root 1 0 R >>\n%%EOF\n', 'latin1');

async function espace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  const project = await app.call('projects.create', { name: 'Rénovation', methodKey: 'builtin.simple' });
  const file = (name: string, bytes: Uint8Array): string => {
    const path = join(env.root, name);
    writeFileSync(path, bytes);
    return path;
  };
  const search = app.requireSession().service<SearchService>('search', (s) => new SearchService(s));
  const kept = () => app.requireSession().db.all<{ state: string; text: string }>('SELECT state, text FROM search_scans ORDER BY text');
  const find = async (query: string) => (await app.call('search.run', { query })).hits.map((h) => `${h.kind} ${h.title}`);
  /** Pièces lues d'abord par la recherche ordinaire, puis les scans. */
  const readAll = async () => {
    await search.warm();
    await search.filesSettled();
    await search.scans.readAll();
  };
  return { app, project, file, search, kept, find, readAll };
}

it('un PDF scanné gardé comme document et une image jointe se trouvent par leur texte ; un PDF qui a du texte n’est pas reconnu', async () => {
  const { app, project, file, search, kept, find, readAll } = await espace();
  const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: file('attestation.pdf', BLANK_PDF), title: 'Assurance' });
  expect(doc.versions[0]!.note).toBe(PDF_TEXT_NOTES.noText);
  const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Préau' });
  await app.call('cardfile.add', { itemId: card.id, sourcePath: file('photo.png', PNG_1X1) });
  await app.call('cardfile.add', { itemId: card.id, sourcePath: file('texte.pdf', makePdf(1)) });
  expect(await find('attestation signée')).toEqual([]);

  // Une demande d'accès dit ce qui n'est pas encore lu.
  expect((await search.readAllFiles()).sort()).toEqual([doc.versions[0]!.fileName, 'photo.png'].sort());
  await readAll();
  expect(asked.map((a) => a.kind).sort()).toEqual(['image', 'pdf']);
  expect(await search.readAllFiles()).toEqual([]);
  expect(await find('attestation signée')).toEqual(['document Assurance']);
  expect(await find('plan préau')).toEqual(['file photo.png']);
  // Même résultat sans index ; le document, lui, n'a pas changé.
  const direct = new SearchService(app.requireSession(), { index: false, files: search.files });
  for (const query of ['attestation signée', 'plan préau', 'marchand assurance']) expect(await search.run({ query, includeTrash: false }), query).toEqual(await direct.run({ query, includeTrash: false }));
  expect(app.requireSession().db.get<{ t: string }>('SELECT content_text AS t FROM document_versions')?.t).toBe('');

  // Déjà lus : rien ne se relit, même après une réouverture.
  await app.call('workspace.close', undefined);
  await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
  const again = app.requireSession().service<SearchService>('search', (s) => new SearchService(s));
  await again.warm();
  await again.filesSettled();
  await again.scans.readAll();
  expect(asked).toHaveLength(2);
  expect(kept()).toHaveLength(2);
  expect(await find('attestation signée')).toEqual(['document Assurance']);
});

it('« Tout ce qui la concerne » montre le document scanné qui porte le nom', async () => {
  const { app, project, file, readAll } = await espace();
  await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Appeler', fields: { responsable: 'Hélène Marchand' } });
  await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: file('attestation.pdf', BLANK_PDF), title: 'Assurance' });
  await readAll();
  const person = (await app.call('people.list')).people.find((p) => p.name === 'Hélène Marchand')!;
  const traces = await app.call('people.everything', { id: person.id });
  expect(traces.groups.flatMap((g) => g.entries).filter((t) => t.label === 'Texte reconnu sur un document scanné')).toMatchObject([{ title: 'Assurance', text: expect.stringContaining('Hélène Marchand') }]);
});

it('un scan de la corbeille est reconnu aussi ; reconnu en partie ou manqué, il est dit dans une demande d’accès', async () => {
  const { app, project, file, search, readAll } = await espace();
  const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte' });
  await app.call('cardfile.add', { itemId: card.id, sourcePath: file('photo.png', PNG_1X1) });
  await app.call('items.delete', { id: card.id, rev: (await app.call('items.get', { id: card.id })).rev });
  answer = () => ({ ok: true, pages: ['Plan du préau'], cut: true });
  await readAll();
  expect(asked).toHaveLength(1);
  expect(await search.readAllFiles()).toEqual(['photo.png']);
});

it('un PDF joint, scanné, est reconnu à la réouverture sans que rien ne soit écrit', async () => {
  const { app, project, file, find } = await espace();
  const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte' });
  await app.call('cardfile.add', { itemId: card.id, sourcePath: file('scan.pdf', BLANK_PDF) });
  await app.call('workspace.close', undefined);
  await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
  await app.requireSession().service<SearchService>('search', (s) => new SearchService(s)).scans.readAll();
  expect(asked).toHaveLength(1);
  expect(await find('attestation signée')).toEqual(['file scan.pdf']);
});

it('le texte reconnu ne sort dans aucun export de données', async () => {
  const { app, project, file, kept, readAll } = await espace();
  await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: file('attestation.pdf', BLANK_PDF), title: 'Assurance' });
  await readAll();
  expect(kept()).toHaveLength(1);
  for (const anonymizeOthers of [false, true]) {
    const destination = join(env.root, `export-${anonymizeOthers}.json`);
    await app.call('backup.exportData', { destination, plain: true, privacy: { anonymizeOthers } });
    expect(readFileSync(destination, 'utf8'), String(anonymizeOthers)).not.toMatch(/Marchand|search_scans/);
  }
});

it('rien n’est écrit pendant un geste en plusieurs étapes', async () => {
  const { app, project, file, kept, search, readAll } = await espace();
  const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte' });
  await app.call('cardfile.add', { itemId: card.id, sourcePath: file('photo.png', PNG_1X1) });
  await search.warm();
  const session = app.requireSession();
  answer = () => {
    session.beginBatch();
    return { ok: true, pages: ['Plan du préau'], cut: false };
  };
  const reading = readAll();
  while (!session.inBatch) await new Promise((r) => setTimeout(r, 5));
  await new Promise((r) => setTimeout(r, 50));
  expect(kept()).toEqual([]);
  session.abortBatch();
  await reading;
  expect(kept()).toHaveLength(1);
});

it('le texte part avec le dernier fichier qui le portait', async () => {
  const { app, project, file, kept, readAll } = await espace();
  const attach = async (title: string) => {
    const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title });
    await app.call('cardfile.add', { itemId: card.id, sourcePath: file('photo.png', PNG_1X1) });
    return card.id;
  };
  const erase = async (id: string) => {
    await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
    await app.call('trash.purge', { projectId: project.id, targets: [{ kind: 'item', id }] });
  };
  const [one, two] = [await attach('Un'), await attach('Deux')];
  await readAll();
  expect(asked).toHaveLength(1);
  await erase(one);
  expect(kept()).toHaveLength(1);
  await erase(two);
  expect(kept()).toEqual([]);

  await attach('Trois');
  await readAll();
  expect(kept()).toHaveLength(1);
  const { project: now } = await app.call('projects.get', { id: project.id });
  await app.call('projects.delete', { id: project.id, rev: now.rev });
  await app.call('trash.purgeProject', { projectId: project.id, confirmName: now.name });
  expect(kept()).toEqual([]);
});

it('un fichier illisible est repris trois ouvertures, puis laissé ; une lecture coupée se refait à l’ouverture suivante', async () => {
  const { app, project, file, kept, readAll } = await espace();
  const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte' });
  await app.call('cardfile.add', { itemId: card.id, sourcePath: file('photo.png', PNG_1X1) });
  answer = () => ({ ok: false, error: 'stopped' });
  await readAll();
  await readAll();
  expect(asked).toHaveLength(1);
  expect(kept()).toEqual([]);
  const reopen = async () => {
    await app.call('workspace.close', undefined);
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    const { scans } = app.requireSession().service<SearchService>('search', (s) => new SearchService(s));
    await scans.readAll();
    await scans.readAll();
  };
  answer = () => 'n’importe quoi';
  for (const times of [2, 3, 4, 4]) {
    await reopen();
    expect(asked).toHaveLength(times);
    expect(kept()).toEqual([{ state: 'failed', text: '' }]);
  }
});

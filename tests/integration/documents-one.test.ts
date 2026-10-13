/** Courses API contrôlées ; les témoins avec moteur réel sont séparés des doubles de panne. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import * as one from '../../src/backend/modules/documents/one';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import type { OneReadSuccess } from '../../src/core/documents/one';

let env: TestEnv, app: BackendApp, projectId: string, sourcePath: string;
const params = () => ({ projectId, typeKey: 'note', sourcePath, title: 'Note de test' });
type Source = Parameters<typeof one.readOne>[0];
function fakeRead(source: Source): Awaited<ReturnType<typeof one.readOne>> {
  return {
    content: { ...source, text: `Page 1\n${source.bytes.toString()}`, note: 'F1 : témoin contrôlé de course API, pas une preuve du parseur.' },
    paragraphs: [source.bytes.toString()],
    one: { fidelity: 'F1', pages: [{ index: 0, level: 0, paragraphStart: 0, paragraphCount: 1 }], losses: [] },
  };
}
function double() { return vi.spyOn(one, 'readOne').mockImplementation(async (source) => fakeRead(source)); }
const countVersions = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) n FROM document_versions')!.n;

beforeEach(async () => {
  env = testEnv(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'ONE API' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Notes documentaires', methodKey: NOTE_METHOD_KEY })).id;
  sourcePath = join(env.root, 'fictif.one'); writeFileSync(sourcePath, 'octets contrôlés');
});

describe.skipIf(process.platform !== 'linux' || process.arch !== 'x64')('ONE réel : moteur préparé, corpus binaire fictif et API Documents', () => {
  const fixtures = resolve('tests/fixtures/formats/one');
  const expected = (name: string) => JSON.parse(readFileSync(join(fixtures, `${name}.expected.json`), 'utf8')) as { pages: OneReadSuccess['pages'] };

  it('importe et prévisualise deux pages Unicode, conserve original/index/pertes après réouverture (formats:one:import) (formats:one:preview)', async () => {
    const status = await app.call('documents.oneStatus', { refresh: true });
    expect(status.available, status.message).toBe(true);
    sourcePath = join(fixtures, 'multipage.one');
    const original = readFileSync(sourcePath), authored = expected('multipage');
    const doc = await app.call('documents.importFile', params());
    const v = doc.versions[0]!;
    expect(readFileSync(sourcePath)).toEqual(original);
    expect(readFileSync(v.absolutePath)).toEqual(original);
    expect(v.sha256).toBe(sha256(original)); expect(v.note).toContain('Original entier conservé');
    const preview = await app.call('documents.previewFile', { documentId: doc.item.id, versionId: v.id });
    expect(preview.paragraphs).toEqual(authored.pages.flatMap((p) => p.blocks.map((b) => b.text)));
    expect(preview.one!.pages).toEqual([
      { index: 0, level: 0, paragraphStart: 0, paragraphCount: 3 },
      { index: 1, level: 1, paragraphStart: 3, paragraphCount: 2 },
    ]);
    expect(preview.one!.losses).toContainEqual(expect.objectContaining({ kind: 'RICH_FORMATTING_NOT_RENDERED' }));
    expect(await app.call('documents.search', { projectId, query: '日本語' })).toHaveLength(1);
    expect(await app.call('documents.search', { projectId, query: 'Deuxième page' })).toHaveLength(1);
    const directory = app.requireSession().info.directory;
    await app.call('workspace.close'); await app.call('workspace.open', { directory });
    const reopened = await app.call('documents.get', { documentId: doc.item.id });
    expect(readFileSync(reopened.versions[0]!.absolutePath)).toEqual(original);
    expect(await app.call('documents.previewFile', { documentId: doc.item.id, versionId: v.id })).toEqual(preview);
    expect(countVersions()).toBe(1);
  });

  it('lit les quatre cellules du tableau réel dans leur ordre, avec perte de mise en page explicite', async () => {
    sourcePath = join(fixtures, 'table.one');
    const doc = await app.call('documents.importFile', params());
    const preview = await app.call('documents.previewFile', { documentId: doc.item.id });
    expect(preview.paragraphs).toEqual(expected('table').pages.flatMap((p) => p.blocks.map((b) => b.text)));
    expect(preview.one!.losses).toContainEqual(expect.objectContaining({ kind: 'TABLE_LAYOUT_FLATTENED', count: 1 }));
    expect(doc.versions[0]!.note).toContain('Tableau présenté comme texte');
    expect(readFileSync(doc.versions[0]!.absolutePath)).toEqual(readFileSync(sourcePath));
  });

  it('source binaire tronquée : refus atomique réel et source intacte', async () => {
    const bytes = readFileSync(join(fixtures, 'multipage.one')).subarray(0, 100);
    writeFileSync(sourcePath, bytes);
    await expect(app.call('documents.importFile', params())).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(countVersions()).toBe(0);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(readFileSync(sourcePath)).toEqual(bytes);
  });

  it('encre réelle : refus explicite du contenu entier, aucune version partielle', async () => {
    sourcePath = join(fixtures, 'unsupported-ink.one');
    const bytes = readFileSync(sourcePath);
    await expect(app.call('documents.importFile', params())).rejects.toMatchObject({
      code: 'UNSUPPORTED',
      details: { one: { reason: 'UNSUPPORTED_CONTENT', losses: expect.arrayContaining([expect.objectContaining({ kind: 'INK_NOT_RENDERED' })]) } },
    });
    expect(countVersions()).toBe(0);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(readFileSync(sourcePath)).toEqual(bytes);
  });

  it('synchronise une vraie copie ONE modifiée puis importe une nouvelle version sans écraser les précédentes', async () => {
    sourcePath = join(fixtures, 'multipage.one');
    const original = readFileSync(sourcePath), table = readFileSync(join(fixtures, 'table.one'));
    const doc = await app.call('documents.importFile', params());
    const working = (await app.call('documents.pathToOpen', { documentId: doc.item.id })).path;
    writeFileSync(working, table);
    const sync = await app.call('documents.syncExternal', { documentId: doc.item.id });
    expect(sync).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    expect(await app.call('documents.search', { projectId, query: 'Cellule A2' })).toHaveLength(1);
    expect(await app.call('documents.search', { projectId, query: 'Deuxième page' })).toHaveLength(0);
    const next = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath });
    expect(next.versions).toHaveLength(3);
    expect(next.versions.map((v) => sha256(readFileSync(v.absolutePath)))).toEqual([sha256(original), sha256(table), sha256(original)]);
    expect(readFileSync(working)).toEqual(original);
    expect(await app.call('documents.search', { projectId, query: 'Deuxième page' })).toHaveLength(1);
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); env.cleanup(); });

describe('API Documents ONE : courses et pannes avec lecteur doublé', () => {
  it('ne relit pas le chemin source remplacé pendant await : index et original restent liés', async () => {
    vi.spyOn(one, 'readOne').mockImplementation(async (source) => {
      writeFileSync(sourcePath, 'fichier remplacé pendant la lecture');
      return fakeRead(source);
    });
    const doc = await app.call('documents.importFile', params());
    expect(readFileSync(doc.versions[0]!.absolutePath).toString()).toBe('octets contrôlés');
    expect(doc.versions[0]!.sha256).toBe(sha256(Buffer.from('octets contrôlés')));
    expect((await app.call('documents.search', { projectId, query: 'contrôlés' })).length).toBe(1);
    expect(await app.call('documents.search', { projectId, query: 'remplacé' })).toEqual([]);
  });

  it('moteur indisponible : refus explicite, sans objet, version ni fichier', async () => {
    vi.stubEnv('PROJECT_OS_ONE_DIR', join(env.root, 'composant-absent'));
    await expect(app.call('documents.importFile', params())).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(countVersions()).toBe(0);
    const files = join(app.requireSession().info.directory, 'files', 'documents');
    expect(existsSync(files) ? readdirSync(files, { recursive: true }).length : 0).toBe(0);
    expect(readFileSync(sourcePath).toString()).toBe('octets contrôlés');
  });

  it('changement d’espace pendant lecture : aucun document écrit dans l’ancien ou le nouvel espace', async () => {
    const previous = app.requireSession().info.directory;
    vi.spyOn(one, 'readOne').mockImplementation(async (source) => {
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre espace' });
      return fakeRead(source);
    });
    await expect(app.call('documents.importFile', params())).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(countVersions()).toBe(0);
    await app.call('workspace.open', { directory: previous });
    expect(countVersions()).toBe(0);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
  });

  it('changement de compte pendant lecture : refus avant toute écriture', async () => {
    const session = app.requireSession();
    vi.spyOn(one, 'readOne').mockImplementation(async (source) => {
      session.actor = { id: 'autre-compte-test', name: 'Autre personne' };
      return fakeRead(source);
    });
    await expect(app.call('documents.importFile', params())).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('compte actif') });
    expect(countVersions()).toBe(0);
  });

  it('permissions retirées pendant lecture : l’accès courant est réexaminé', async () => {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const account = await app.call('access.createAccount', { name: 'Lecteur de fichiers' });
    const permissions: AccessPermission[] = ['documents.importFile', 'documents.list', 'documents.previewFile'].map((method) => ({ grant: { kind: 'capability', method }, scope: { kind: 'workspace' } }));
    const role = await app.call('access.createRole', { name: 'Import ONE test', permissions });
    const assignment = await app.call('access.assign', { accountId: account.id, roleId: role.id, scope: { kind: 'project', projectId } });
    await app.call('access.selectAccount', { accountId: account.id });
    vi.spyOn(one, 'readOne').mockImplementation(async (source) => {
      // Retrait réel via l'API ; le compte initial est revenu avant la fin de la lecture.
      // Une mutation SQL brute ne déclencherait pas l'invalidation du cache du service d'accès.
      await app.call('access.selectAccount', { accountId: owner.id });
      await app.call('access.unassign', { id: assignment.id });
      await app.call('access.selectAccount', { accountId: account.id });
      return fakeRead(source);
    });
    await expect(app.call('documents.importFile', params())).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(countVersions()).toBe(0);
  });

  it('aucun texte rendu après changement de compte pendant un aperçu', async () => {
    const read = double();
    const doc = await app.call('documents.importFile', params());
    read.mockImplementation(async (source) => {
      app.requireSession().actor = { id: 'autre-compte-test', name: 'Autre personne' };
      return fakeRead(source);
    });
    await expect(app.call('documents.previewFile', { documentId: doc.item.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(countVersions()).toBe(1);
  });

  it('ne restitue pas non plus les diagnostics dérivés de la source après changement de compte', async () => {
    vi.spyOn(one, 'readOne').mockImplementation(async () => {
      app.requireSession().actor = { id: 'autre-compte-test', name: 'Autre personne' };
      throw new PosError('UNSUPPORTED', 'Détail dérivé de la section devenue interdite.', { one: { losses: [{ kind: 'INK_NOT_RENDERED', count: 2 }] } });
    });
    await expect(app.call('documents.importFile', params())).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('compte actif') });
    expect(countVersions()).toBe(0);
  });

  it('document archivé pendant la lecture de nouvelle version : ancienne version et copie inchangées', async () => {
    const read = double(), doc = await app.call('documents.importFile', params());
    const working = (await app.call('documents.pathToOpen', { documentId: doc.item.id })).path;
    writeFileSync(sourcePath, 'nouvelle source');
    read.mockImplementation(async (source) => {
      await app.call('documents.setArchived', { documentId: doc.item.id, archived: true });
      return fakeRead(source);
    });
    await expect(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(countVersions()).toBe(1);
    expect(readFileSync(working).toString()).toBe('octets contrôlés');
  });

  it('synchronisation refusée : copie modifiée intacte, ancienne version et index cohérents', async () => {
    const read = double(), doc = await app.call('documents.importFile', params());
    const working = (await app.call('documents.pathToOpen', { documentId: doc.item.id })).path;
    writeFileSync(working, 'modification illisible pour le moteur');
    read.mockRejectedValue(new PosError('UNSUPPORTED', 'Contenu non pris en charge.'));
    await expect(app.call('documents.syncExternal', { documentId: doc.item.id })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(countVersions()).toBe(1);
    expect(readFileSync(working).toString()).toBe('modification illisible pour le moteur');
    expect((await app.call('documents.get', { documentId: doc.item.id })).workingCopy).toBe('modified');
    expect(await app.call('documents.search', { projectId, query: 'contrôlés' })).toHaveLength(1);
    expect(await app.call('documents.search', { projectId, query: 'illisible' })).toHaveLength(0);
  });

  it('nouvelle version ONE : conserve d’abord la copie modifiée, sans doubler la synchronisation', async () => {
    double();
    const doc = await app.call('documents.importFile', params());
    const working = (await app.call('documents.pathToOpen', { documentId: doc.item.id })).path;
    writeFileSync(working, 'copie externe'); writeFileSync(sourcePath, 'nouvel import');
    const next = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath, note: 'Version suivante' });
    expect(next.versions.map((v) => [v.version, v.source, readFileSync(v.absolutePath).toString()])).toEqual([
      [1, 'imported', 'octets contrôlés'], [2, 'external', 'copie externe'], [3, 'imported', 'nouvel import'],
    ]);
    expect(readFileSync(working).toString()).toBe('nouvel import');
    expect(next.versions[2]!.note).toContain('Version suivante');
  });
});

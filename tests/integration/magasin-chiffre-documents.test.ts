/**
 * Versions, modèles et fichiers d'origine des documents gardés chiffrés (D-500), à travers l'application : rien de lisible, ouverture d'une
 * ancienne version, contenu abîmé, coupé, échangé ou venu d'ailleurs, effacement, table des contenus, geste annulé, sauvegarde, dossier commun.
 */
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { StoredReader } from '../../src/backend/content-store/sealed-content';
import { readArchiveManifest } from '../../src/backend/modules/backup/archive';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { readFileSync as readKept } from '../../src/backend/util/fs';
import { DOCUMENT_USES } from '../../src/backend/workspace/document-contents';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeWordLikeDocx } from '../fixtures/documents/docx-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fichierGarde, originalSurDisque, versionSurDisque } from '../helpers/magasin';

const PW = randomUUID();
const TITLE = 'Fermeture-Zorglub';
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const saved = process.env[CONVERTER_ENV];

let env: TestEnv;
let app: BackendApp;
let dir: string;
let templateId: string;

/** Fichier du corpus reçu sous ce nom. */
function received(corpus: string, name: string): string {
  const path = join(mkdtempSync(join(env.root, 'recu-')), name);
  copyFileSync(join(CORPUS_DIR, corpus), path);
  return path;
}
/** Une version suivante, du même type que `note.docx`. */
const next = (name = 'suite.docx') => writeWordLikeDocx(join(mkdtempSync(join(env.root, 'suite-')), name), { header: 'Suite' });
const store = (directory = dir) => readdirSync(join(directory, 'files', '.contents')).sort();
const newProject = async (name: string) => (await app.call('projects.create', { name, methodKey: NOTE_METHOD_KEY })).id;
const importDoc = (projectId: string, sourcePath: string, title = TITLE): Promise<DocumentDetail> => app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath, title });
const ownFolder = async (projectId: string, name: string) => {
  const folder = join(env.root, 'entreprise', name);
  mkdirSync(folder, { recursive: true });
  await app.call('projectfolder.move', { projectId, folderPath: folder });
  return folder;
};
async function erase(id: string) {
  const { project } = await app.call('projects.get', { id });
  await app.call('projects.delete', { id, rev: project.rev });
  await app.call('trash.purgeProject', { projectId: id, confirmName: project.name });
}
function rewrite(path: string, bytes: Buffer) {
  chmodSync(path, 0o644);
  writeFileSync(path, bytes);
}
const files = (root: string) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));

/** La table des contenus dit exactement ce que disent les colonnes des documents et les événements d'import. */
function sameCitations(when: string) {
  const { db } = app.requireSession();
  const table = db.all('SELECT use, owner_id AS owner, sha256, size FROM stored_contents WHERE use IN (?, ?, ?) ORDER BY use, owner_id', ...Object.values(DOCUMENT_USES));
  const columns = db.all(
    `SELECT ? AS use, id AS owner, sha256, size FROM document_versions
     UNION ALL SELECT ?, id, sha256, size FROM document_template_versions
     UNION ALL SELECT ?, v.id, json_extract(e.data, '$.original.sha256'), json_extract(e.data, '$.original.size')
       FROM events e JOIN document_versions v ON v.id = json_extract(e.data, '$.original.versionId') AND v.document_id = e.entity_id
      WHERE e.action IN ('documents.imported', 'documents.version_imported')
     ORDER BY use, owner`,
    DOCUMENT_USES.version,
    DOCUMENT_USES.template,
    DOCUMENT_USES.original,
  );
  expect(table, when).toEqual(columns);
  const cited = db.all<{ sha256: string }>('SELECT DISTINCT sha256 FROM stored_contents');
  expect(store(), when).toEqual(cited.map((c) => basename(fichierGarde(app.requireSession(), c.sha256))).sort());
}

beforeEach(async () => {
  env = testEnv();
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  resetConverterCache();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'espace');
  await app.call('workspace.create', { directory: dir, name: 'Espace', password: PW });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const t = await app.call('documents.importTemplate', { sourcePath: received('texte/note.odt', `${TITLE}-modele.odt`), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
});
afterEach(() => {
  if (saved === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = saved;
  resetConverterCache();
  env.cleanup();
});

it('projet rangé dans son dossier : ni titre, ni octets, ni empreinte d’une version, d’un modèle ou d’un original dans l’Espace de travail', async () => {
  const projectId = await newProject('École');
  const folder = await ownFolder(projectId, 'École');
  const doc = await importDoc(projectId, received('texte/note.docx', `${TITLE}.doc`));
  expect(doc.versions[0]!.original?.fileName).toBe(`${TITLE}.doc`);
  await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: next(`${TITLE}.docx`) });
  await app.call('documents.generate', { projectId, templateId, title: `${TITLE} 2` });
  expect(doc.workingPath!.startsWith(folder)).toBe(true);
  const contents = app.requireSession().db.all<{ sha256: string }>('SELECT DISTINCT sha256 FROM stored_contents');
  expect(store()).toHaveLength(contents.length);
  const known = ['texte/note.docx', 'texte/note.odt'].map((f) => readFileSync(join(CORPUS_DIR, f)).subarray(0, 64));
  const wanted = [Buffer.from('Zorglub'), ...known, ...contents.flatMap((c) => [Buffer.from(c.sha256), Buffer.from(c.sha256, 'hex')])];
  const look = () => {
    const all = files(dir);
    expect(all.length).toBeGreaterThan(5);
    for (const path of all) {
      expect(path).not.toContain('Zorglub');
      const bytes = readFileSync(path);
      for (const [i, w] of wanted.entries()) expect(bytes.includes(w), `${path}, recherche ${i}`).toBe(false);
    }
  };
  look();
  await app.call('workspace.close');
  look();
});

describe('lire une ancienne version', () => {
  it('une copie en lecture seule, hors de l’Espace de travail, partie à la fermeture ; mot de passe changé, elle se lit encore', async () => {
    const source = received('texte/note.docx', 'note.docx');
    const doc = await importDoc(await newProject('École'), source);
    const open = () => app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: doc.versions[0]!.id });
    const first = await open();
    expect(first.readOnly).toBe(true);
    expect(first.path.startsWith(dir)).toBe(false);
    expect(readFileSync(first.path).equals(readFileSync(source))).toBe(true);
    if (process.platform !== 'win32') expect(() => writeFileSync(first.path, 'x', { flag: process.getuid?.() === 0 ? 'wx' : 'w' })).toThrow();
    await app.call('workspace.setPassword', { current: PW, password: randomUUID(), renewKey: true });
    expect((await open()).path).toBe(first.path);
    // Sous Windows, la marque « reçu de l'extérieur » change la date de la copie : elle n'en fait pas une seconde.
    utimesSync(first.path, new Date(), new Date(Date.now() + 5000));
    expect((await open()).path).toBe(first.path);
    // Changée malgré la lecture seule, elle n'est plus rendue.
    rewrite(first.path, Buffer.from('autre chose'));
    const again = (await open()).path;
    expect(again).not.toBe(first.path);
    expect(readFileSync(again).equals(readFileSync(source))).toBe(true);
    await app.call('workspace.close');
    expect(existsSync(first.path)).toBe(false);
  });

  it('abîmé, coupé, échangé, venu d’un autre Espace de travail ou absent : refusé et dit, jamais rendu ; rétabli, il se lit', async () => {
    const doc = await importDoc(await newProject('École'), received('texte/note.docx', 'note.docx'));
    const two = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: next() });
    const [v1, v2] = two.versions;
    const path = versionSurDisque(app, v1!.relativePath);
    const good = readFileSync(path);
    const other = env.makeApp({ settingsDir: join(env.root, 'autre') });
    await other.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre', password: PW });
    await other.call('methods.importDefinition', { definition: noteMethod() });
    const foreign = await other.call('projects.create', { name: 'Structure', methodKey: NOTE_METHOD_KEY });
    const same = await other.call('documents.importFile', { projectId: foreign.id, typeKey: 'note', sourcePath: received('texte/note.docx', 'note.docx'), title: 'Même contenu' });
    expect(same.versions[0]!.sha256).toBe(v1!.sha256);
    const bad = Buffer.from(good);
    bad[bad.length - 1]! ^= 1;
    const cases: [string, Buffer | null][] = [
      ['abîmé', bad],
      ['coupé', good.subarray(0, -40)],
      ['vide', Buffer.alloc(0)],
      ['échangé', readFileSync(versionSurDisque(app, v2!.relativePath))],
      ['autre Espace de travail', readFileSync(versionSurDisque(other, same.versions[0]!.relativePath))],
      ['absent', null],
    ];
    for (const [name, bytes] of cases) {
      if (bytes === null) rmSync(path, { force: true });
      else rewrite(path, bytes);
      await expect(app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v1!.id }), name).rejects.toMatchObject({ code: bytes === null ? 'NOT_FOUND' : 'WORKSPACE_INVALID' });
      const target = join(env.root, `${randomUUID()}.pdf`);
      await expect(app.call('documents.exportPdf', { documentId: doc.item.id, versionId: v1!.id, targetPath: target }), name).rejects.toBeTruthy();
      expect(existsSync(target), name).toBe(false);
      expect(existsSync(path), name).toBe(bytes !== null);
    }
    writeFileSync(path, good);
    expect((await app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v1!.id })).readOnly).toBe(true);
  });
});

it('contenu retenu par un autre programme : l’Espace de travail s’ouvre, la fiche se lit, la version est dite illisible et se relit ensuite', async () => {
  const doc = await importDoc(await newProject('École'), received('texte/note.docx', 'note.docx'));
  const open = () => app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: doc.versions[0]!.id });
  const held = vi.spyOn(StoredReader, 'open').mockImplementation(() => {
    throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
  });
  await app.call('workspace.close');
  await app.call('workspace.open', { directory: dir, password: PW });
  expect((await app.call('documents.get', { documentId: doc.item.id })).versions).toHaveLength(1);
  expect((await app.call('backup.filesToCheck')).map((f) => f.problem)).toContain('unreadable');
  await expect(open()).rejects.toMatchObject({ message: expect.not.stringContaining('introuvable') as unknown });
  held.mockRestore();
  expect(sha(readFileSync((await open()).path))).toBe(doc.versions[0]!.sha256);
});

it('la table des contenus suit les colonnes : espace complet, puis document et projets effacés ; un contenu partagé reste', async () => {
  const a = await newProject('École');
  const b = await newProject('Structure');
  const one = await importDoc(a, received('texte/note.docx', 'note.doc'));
  await app.call('documents.importVersion', { documentId: one.item.id, sourcePath: next() });
  await app.call('documents.importVersion', { documentId: one.item.id, sourcePath: next('note-2.doc') });
  const generated = await app.call('documents.generate', { projectId: a, templateId, title: 'Produit' });
  const shared = await importDoc(b, received('texte/note.docx', 'note.docx'), 'Même contenu');
  sameCitations('complet');
  const gone = versionSurDisque(app, generated.version.relativePath);
  expect(existsSync(gone)).toBe(true);
  const { item } = generated.document;
  await app.call('items.delete', { id: item.id, rev: (await app.call('documents.get', { documentId: item.id })).item.rev });
  await app.call('trash.purge', { projectId: a, targets: [{ kind: 'item', id: item.id }] });
  expect(existsSync(gone)).toBe(false);
  sameCitations('document effacé');
  const original = originalSurDisque(app, one.versions[0]!.id);
  const kept = versionSurDisque(app, shared.versions[0]!.relativePath);
  expect(existsSync(original)).toBe(true);
  await erase(a);
  sameCitations('projet effacé');
  expect(existsSync(kept)).toBe(true);
  expect((await app.call('documents.get', { documentId: shared.item.id })).versions[0]!.intact).toBe(true);
  await erase(b);
  sameCitations('tout effacé');
  // Le modèle n'est à aucun projet.
  expect(store()).toHaveLength(1);
});

it('geste annulé après l’écriture du contenu : ce qu’il a écrit part, ce qui y était reste', async () => {
  const projectId = await newProject('École');
  await importDoc(projectId, received('texte/note.docx', 'note.docx'));
  const before = store();
  const { db } = app.requireSession();
  db.exec("CREATE TEMP TRIGGER coupure BEFORE INSERT ON events WHEN NEW.action = 'documents.imported' BEGIN SELECT RAISE(ABORT, 'coupure voulue'); END");
  for (const name of ['texte/note.docx', 'tableur/note.xlsx']) await expect(importDoc(projectId, received(name, basename(name)), 'Refusé')).rejects.toBeTruthy();
  db.exec('DROP TRIGGER coupure');
  expect(store()).toEqual(before);
  sameCitations('après le refus');
});

it('sauvegarde : chaque version à sa place d’avant, son contenu une seule fois ; restaurée, tout se lit', async () => {
  const projectId = await newProject('École');
  const doc = await importDoc(projectId, received('texte/note.docx', 'note.doc'));
  const last = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: next() });
  const archive = join(env.root, 'sauvegarde.posbackup');
  const info = await app.call('backup.create', { destination: archive, password: PW });
  expect(info.damagedOriginals).toBeUndefined();
  const { entries } = await readArchiveManifest(archive, { password: PW });
  for (const v of last.versions) expect(entries.filter((e) => e.path === v.relativePath).map((e) => e.sha256)).toEqual([v.sha256]);
  expect(entries.some((e) => e.path.includes(`/originals/${last.versions[0]!.id}/`))).toBe(true);
  for (const { sha256 } of last.versions) expect(entries.filter((e) => e.sha256 === sha256 && e.sameAs === undefined)).toHaveLength(1);
  const other = env.makeApp({ settingsDir: join(env.root, 'autre') });
  const directory = join(env.root, 'restaure');
  await other.call('backup.restore', { path: archive, password: PW, directory });
  await other.call('workspace.open', { directory, password: PW });
  const back = await other.call('documents.get', { documentId: doc.item.id });
  expect(back.versions.map((v) => [v.sha256, v.intact])).toEqual(last.versions.map((v) => [v.sha256, true]));
  for (const v of back.versions) expect(sha(readFileSync((await other.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v.id })).path))).toBe(v.sha256);
  const target = join(env.root, 'origine.doc');
  await other.call('documents.exportOriginal', { documentId: doc.item.id, versionId: back.versions[0]!.id, targetPath: target });
  expect(readFileSync(target).equals(readFileSync(join(CORPUS_DIR, 'texte/note.docx')))).toBe(true);
});

it('dossier commun : les fichiers y sont en clair, y compris les nouveaux ; ce qui était gardé le reste, et tout se lit au retour', async () => {
  const projectId = await newProject('École');
  const before = await importDoc(projectId, received('texte/note.docx', 'note.docx'));
  const shared = join(env.root, 'partage');
  mkdirSync(shared);
  await app.call('documents.setFolder', { folderPath: shared });
  const inShared = (rel: string) => join(shared, ...rel.split('/').slice(2));
  expect(sha(readFileSync(inShared(before.versions[0]!.relativePath)))).toBe(before.versions[0]!.sha256);
  const kept = store();
  const after = await importDoc(projectId, received('tableur/note.xlsx', 'note.xlsx'), 'Pendant');
  expect(sha(readFileSync(inShared(after.versions[0]!.relativePath)))).toBe(after.versions[0]!.sha256);
  expect(store()).toEqual(kept);
  await app.call('documents.setFolder', { folderPath: null });
  for (const d of [before, after]) {
    const [v] = (await app.call('documents.get', { documentId: d.item.id })).versions;
    expect(v!.intact).toBe(true);
    expect(sha(readKept(v!.absolutePath))).toBe(v!.sha256);
  }
});

it('dossier du projet perdu, puis un autre choisi : le document y repart de sa version gardée', async () => {
  const projectId = await newProject('École');
  const folder = await ownFolder(projectId, 'École');
  const doc = await importDoc(projectId, received('texte/note.docx', 'note.docx'));
  rmSync(folder, { recursive: true, force: true });
  await app.call('projectfolder.recover', { projectId });
  const next = await ownFolder(projectId, 'École 2');
  const { workingPath } = await app.call('documents.get', { documentId: doc.item.id });
  expect(workingPath!.startsWith(next)).toBe(true);
  expect(sha(readFileSync(workingPath!))).toBe(doc.versions[0]!.sha256);
});

describe('Espace de travail restauré, où les fichiers sont revenus en clair', () => {
  /** Sauvegarde l'Espace de travail, le ferme, puis ouvre sa restauration sur le même poste. */
  async function restored(): Promise<string> {
    const archive = join(env.root, 'sauvegarde.posbackup');
    const directory = join(env.root, 'restaure');
    await app.call('backup.create', { destination: archive, password: PW });
    await app.call('workspace.close');
    await app.call('backup.restore', { path: archive, password: PW, directory });
    await app.call('workspace.open', { directory, password: PW });
    return directory;
  }

  it('dossier commun réglé, projet qui avait son dossier : ses versions et son original se lisent, s’exportent et se copient', async () => {
    const projectId = await newProject('École');
    const shared = join(env.root, 'partage');
    mkdirSync(shared);
    await app.call('documents.setFolder', { folderPath: shared });
    await ownFolder(projectId, 'École');
    const doc = await importDoc(projectId, received('texte/note.docx', 'note.doc'));
    const [v] = doc.versions;
    expect(existsSync(join(shared, ...v!.relativePath.split('/').slice(2)))).toBe(false);
    const directory = await restored();
    expect(existsSync(join(directory, v!.relativePath))).toBe(true);
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions[0]!.intact).toBe(true);
    const { path } = await app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v!.id });
    expect(sha(readFileSync(path))).toBe(v!.sha256);
    const target = join(env.root, 'origine.doc');
    await app.call('documents.exportOriginal', { documentId: doc.item.id, versionId: v!.id, targetPath: target });
    expect(readFileSync(target).equals(readFileSync(join(CORPUS_DIR, 'texte/note.docx')))).toBe(true);
  });

  it('document effacé pour de bon : son fichier d’origine part aussi', async () => {
    const projectId = await newProject('École');
    const doc = await importDoc(projectId, received('texte/note.docx', 'note.doc'));
    const directory = await restored();
    const own = () => files(join(directory, 'files')).filter((f) => f.includes(doc.item.id));
    expect(own().some((f) => f.includes('originals'))).toBe(true);
    await app.call('items.delete', { id: doc.item.id, rev: (await app.call('documents.get', { documentId: doc.item.id })).item.rev });
    const purged = await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: doc.item.id }] });
    expect(purged.filesLeft).toEqual([]);
    expect(own()).toEqual([]);
  });
});

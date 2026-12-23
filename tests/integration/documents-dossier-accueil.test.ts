/**
 * P4D (UC-02, UC-27 ; décision D-33) — « Dossier des documents » à l'accueil : un espace déjà présent sur ce poste, dont les
 * documents sont dans le dossier partagé de l'entreprise (non réglé pour ce poste), s'ouvre avec `documentsFolderPath` au lieu
 * de s'arrêter dans l'impasse de P4B. Garde-fou : le dossier proposé doit contenir réellement un fichier manquant, sinon refus
 * et rien n'est écrit. Backend réel ; le « poste » est une autre application (autres réglages).
 */
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { versionSurDisque } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let dir: string;
let shared: string;
let documentId: string;
let workspaceId: string;

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e as { code?: string; message: string; details?: Record<string, unknown> };
  }
};

/** Autre poste : autres réglages, qui ne connaît pas le dossier partagé. */
const otherStation = () => env.makeApp({ settingsDir: join(env.root, 'reglages-autre-poste') });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  workspaceId = (await app.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, name: 'WS' })).id;
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  await app.call('documents.setFolder', { folderPath: shared });
  documentId = (await app.call('documents.generate', { projectId, templateId: t.id, title: 'Doc' })).document.item.id;
  await app.call('workspace.close', {});
});
afterEach(() => env.cleanup());

describe('ouverture à l’accueil d’un espace dont les documents sont dans un dossier partagé non réglé', () => {
  it('sans dossier : refus qui désigne le fichier de document manquant (impasse de P4B, signal utilisé par l’écran)', async () => {
    const station = otherStation();
    const refused = await failure(station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir }));
    expect(refused?.code).toBe('WORKSPACE_INVALID');
    expect(refused?.details).toMatchObject({ integrity: 'missing_file' });
    expect(String(refused?.details?.path)).toMatch(/^files\/documents\//);
    expect(station.settings.get().documentsFolders).toEqual({});
    expect(station.currentSession).toBeNull();
  });

  it('avec le dossier partagé : l’espace s’ouvre, le réglage est écrit sous l’identifiant de l’espace et les documents sont relus dans le partage', async () => {
    const station = otherStation();
    const info = await station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, documentsFolderPath: shared });
    expect(info.id).toBe(workspaceId);
    expect(station.settings.get().documentsFolders).toEqual({ [workspaceId]: shared });
    const v = (await station.call('documents.get', { documentId })).versions[0]!;
    expect(v.absolutePath.startsWith(shared)).toBe(true);
    expect(v.intact).toBe(true);
  });

  it('refuse un dossier qui ne contient pas les documents de l’espace : rien n’est écrit, l’espace reste fermé', async () => {
    const station = otherStation();
    const wrong = join(env.root, 'autre-partage');
    mkdirSync(wrong, { recursive: true });
    const refused = await failure(station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, documentsFolderPath: wrong }));
    expect(refused?.code).toBe('VALIDATION');
    expect(refused?.message).toMatch(/ne contient pas les documents de cet Espace de travail/);
    expect(station.settings.get().documentsFolders).toEqual({});
    expect(station.currentSession).toBeNull();
  });

  it('refuse un dossier inaccessible, relatif ou situé dans l’espace : rien n’est écrit', async () => {
    const station = otherStation();
    const absent = await failure(station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, documentsFolderPath: join(env.root, 'absent') }));
    expect(absent?.code).toBe('VALIDATION');
    expect(absent?.message).toMatch(/injoignable/);
    expect((await failure(station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, documentsFolderPath: 'relatif/partage' })))?.message).toMatch(/chemin complet/);
    expect((await failure(station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, documentsFolderPath: join(dir, 'docs') })))?.message).toMatch(/en dehors du dossier de l’Espace de travail/);
    expect(station.settings.get().documentsFolders).toEqual({});
    expect(station.currentSession).toBeNull();
  });

  it('ignore le dossier proposé quand l’espace contient ses documents (aucun réglage inutile)', async () => {
    const solo = otherStation();
    const soloDir = join(env.workspacesDir, 'solo');
    await solo.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: soloDir, name: 'Solo' });
    await solo.call('workspace.close', {});
    await solo.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: soloDir, documentsFolderPath: shared });
    expect(solo.settings.get().documentsFolders).toEqual({});
  });

  it('D-372 : « Ouvrir sans ces documents » ouvre l’espace, rien n’est réglé, les pièces absentes sont à vérifier', async () => {
    const station = otherStation();
    const info = await station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, withoutMissingDocuments: true });
    expect(info.id).toBe(workspaceId);
    expect(station.settings.get().documentsFolders).toEqual({});
    const list = await station.call('backup.filesToCheck');
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((f) => f.problem === 'missing' && f.path.startsWith('files/documents/'))).toBe(true);
    expect(list.map((f) => f.title)).toContain('Doc');
  });

  it('D-372 : document absent d’un espace qui n’a jamais rangé ses documents ailleurs : ouvert sans question', async () => {
    const solo = otherStation();
    const soloDir = join(env.workspacesDir, 'solo-perdu');
    await solo.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: soloDir, name: 'Solo' });
    await solo.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await solo.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
    const t = await solo.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await solo.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await solo.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    await solo.call('documents.generate', { projectId, templateId: t.id, title: 'Perdu' });
    const rel = solo.requireSession().db.get<{ p: string }>("SELECT relative_path AS p FROM document_versions")!.p;
    const file = versionSurDisque(solo, rel);
    await solo.call('workspace.close', {});
    rmSync(file, { force: true });
    await solo.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: soloDir });
    expect(await solo.call('backup.filesToCheck')).toMatchObject([{ path: rel, problem: 'missing', title: 'Perdu' }]);
  });
});

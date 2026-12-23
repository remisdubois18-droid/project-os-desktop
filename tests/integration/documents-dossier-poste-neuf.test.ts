/**
 * P4C (UC-02, UC-27, UC-42 ; décision D-33) — « Dossier des documents » sur un poste neuf : la restauration d'une
 * sauvegarde prend le dossier partagé de ce poste (`documentsFolderPath`) au lieu de s'arrêter dans l'impasse de P4B.
 * Backend réel ; le « poste neuf » est une autre application (autres réglages). Les essais de jonction d'équipe ont été
 * retirés avec le travail en équipe (D-313).
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let dir: string;
let shared: string;
let projectId: string;
let templateId: string;
let archive: string;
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

/** Poste neuf : autre application, autres réglages, qui ne connaît pas le dossier partagé. */
const newStation = () => env.makeApp({ settingsDir: join(env.root, 'reglages-poste-neuf') });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  workspaceId = (await app.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, name: 'WS' })).id;
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  await app.call('documents.setFolder', { folderPath: shared });
  documentId = (await app.call('documents.generate', { projectId, templateId, title: 'Doc' })).document.item.id;
  archive = join(env.root, 'complete.zip');
  await app.call('backup.create', { destination: archive });
  await app.call('workspace.close', {});
});
afterEach(() => {
  env.cleanup();
});

describe('restauration sur un poste neuf', () => {
  it('prend le dossier partagé choisi, le règle sous l’identifiant de l’espace et relit les documents dans ce dossier', async () => {
    const station = newStation();
    const target = join(env.root, 'restauree');
    // Sans dossier : l'impasse de P4B (rouge avant P4C pour le cas suivant).
    expect((await failure(station.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: target })))?.message).toMatch(/« Dossier des documents »/);
    expect(station.settings.get().documentsFolders).toEqual({});

    const r = await station.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: target, documentsFolderPath: shared });
    expect(r.workspace.id).toBe(workspaceId);
    expect(station.settings.get().documentsFolders).toEqual({ [workspaceId]: shared });
    expect(existsSync(join(target, 'files', 'documents', documentId))).toBe(false);

    await station.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: target });
    const v = (await station.call('documents.get', { documentId })).versions[0]!;
    expect(v.absolutePath.startsWith(shared)).toBe(true);
    expect(v.intact).toBe(true);
  });

  it('refuse un dossier inaccessible, relatif ou situé dans l’espace restauré : rien créé, aucun réglage écrit', async () => {
    const station = newStation();
    const target = join(env.root, 'restauree');
    const absent = await failure(station.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: target, documentsFolderPath: join(env.root, 'absent') }));
    expect(absent?.code).toBe('VALIDATION');
    expect(absent?.message).toMatch(/injoignable.*introuvable/);
    expect((await failure(station.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: target, documentsFolderPath: 'relatif/partage' })))?.message).toMatch(/chemin complet/);
    expect((await failure(station.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: target, documentsFolderPath: join(target, 'docs') })))?.message).toMatch(/en dehors du dossier de l’Espace de travail/);
    expect(existsSync(target)).toBe(false);
    expect(station.settings.get().documentsFolders).toEqual({});
  });

  it('ignore le dossier proposé quand la sauvegarde contient ses documents (aucun réglage inutile)', async () => {
    // Sauvegarde sans dossier partagé : tout est dans l'archive.
    const full = join(env.root, 'sans-dossier.zip');
    const solo = env.makeApp({ settingsDir: join(env.root, 'reglages-solo') });
    const soloDir = join(env.workspacesDir, 'solo');
    await solo.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: soloDir, name: 'Solo' });
    await solo.call('backup.create', { destination: full });
    await solo.call('workspace.close', {});
    const station = newStation();
    await station.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: full, directory: join(env.root, 'restauree-solo'), documentsFolderPath: shared });
    expect(station.settings.get().documentsFolders).toEqual({});
  });
});

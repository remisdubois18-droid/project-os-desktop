/**
 * D-485 : un dossier écrit dans la base n'est contacté que s'il a été choisi ou accepté sur ce poste. Projet clôturé, et phrases d'un
 * effacement définitif.
 */
import fs from 'node:fs';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { COPY_HOOKS } from '../../src/backend/modules/projectfolder/files-io';
import { projectFoldersOf } from '../../src/backend/workspace/project-folders';
import { PROJECT_FOLDER_MARKER } from '../../src/core/contracts/project-folder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'essai-dossier-projet';
let env: TestEnv;
let app: BackendApp;
let ws: string;
let folder: string;
let project: string;
let a: string;
let restoreFs: (() => void) | undefined;

const state = () => app.call('projectfolder.state', { projectId: project });
const importNote = (title: string) => {
  const sourcePath = join(env.root, 'source.txt');
  writeFileSync(sourcePath, title);
  return app.call('documents.importFile', { projectId: project, typeKey: 'note', title, sourcePath });
};
const close = async () => app.call('projects.close', { id: project, rev: (await app.call('projects.get', { id: project })).project.rev, kind: 'approved', comment: 'Fin de l’essai' });
const erase = async () => {
  await app.call('projects.delete', { id: project, rev: (await app.call('projects.get', { id: project })).project.rev });
  return (await app.call('trash.purgeProject', { projectId: project, confirmName: 'École' })).projectFolder;
};
/** Le même Espace de travail, ouvert avec les réglages d'un autre poste. */
const onOtherStation = async () => {
  await app.call('workspace.close', {});
  app = env.makeApp({ settingsDir: join(env.root, 'autre-poste') });
  await app.call('workspace.open', { directory: ws, password: PASSWORD });
};

/** Relève tout chemin du dossier passé au système, quelle que soit la fonction. */
function watchDisk(): string[] {
  const touched: string[] = [];
  const undo: (() => void)[] = [];
  for (const api of [fs, fs.promises] as unknown as Record<string, unknown>[]) {
    for (const [name, original] of Object.entries(api)) {
      if (typeof original !== 'function' || /^[A-Z]/.test(name)) continue;
      const spy = (...args: unknown[]) => {
        for (const arg of args.slice(0, 2)) if (typeof arg === 'string' && arg.startsWith(folder)) touched.push(`${name} ${arg}`);
        return (original as (...x: unknown[]) => unknown).apply(api, args);
      };
      api[name] = Object.assign(spy, original);
      undo.push(() => void (api[name] = original));
    }
  }
  syncBuiltinESMExports();
  restoreFs = () => {
    for (const u of undo) u();
    syncBuiltinESMExports();
    restoreFs = undefined;
  };
  return touched;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'ws');
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  await app.call('workspace.create', { password: PASSWORD, directory: ws, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  project = (await app.call('projects.create', { name: 'École', code: 'ECO', methodKey: NOTE_METHOD_KEY })).id;
  a = (await importNote('un')).item.id;
  await app.call('projectfolder.move', { projectId: project, folderPath: folder });
});
afterEach(() => {
  restoreFs?.();
  delete COPY_HOOKS.step;
  env.cleanup();
});

describe('dossier choisi sur un autre ordinateur', () => {
  it('le relevé du disque voit bien un dossier accepté', async () => {
    const touched = watchDisk();
    await state();
    expect(touched).not.toEqual([]);
  });

  it('aucun geste ne le contacte, puis « Utiliser ce dossier » rend tout', async () => {
    const task = (await app.call('items.create', { projectId: project, typeKey: 'action', title: 'Carte' })).id;
    const meeting = (await app.call('meetings.schedule', { projectId: project, title: 'Revue', date: '2026-10-10' })).meeting.id;
    const plan = join(env.root, 'plan.txt');
    writeFileSync(plan, 'plan');
    await app.call('cardfile.add', { itemId: task, sourcePath: plan });
    // À la fermeture, ce poste-ci dépose encore la copie du projet : le relevé commence après.
    await app.call('workspace.close', {});
    const touched = watchDisk();
    await onOtherStation();
    const refused = { details: expect.objectContaining({ cause: 'otherStation' }) };
    expect(await state()).toMatchObject({ status: 'toConfirm', cause: 'otherStation', folder });
    expect(await app.call('projectfolder.state', { projectId: project, retry: true })).toMatchObject({ status: 'toConfirm' });
    expect(await app.call('projectfolder.issues', { projectId: project })).toEqual([]);
    await expect(app.call('documents.pathToOpen', { documentId: a })).rejects.toMatchObject(refused);
    await expect(importNote('neuf')).rejects.toMatchObject(refused);
    await expect(app.call('documents.recreateWorkingCopy', { documentId: a })).rejects.toMatchObject(refused);
    await expect(app.call('projectfolder.bringBack', { projectId: project })).rejects.toMatchObject(refused);
    await expect(app.call('projectfolder.recover', { projectId: project })).rejects.toMatchObject(refused);
    await expect(app.call('projectfolder.restoreMarker', { projectId: project })).rejects.toMatchObject(refused);
    await expect(app.call('cardfile.add', { itemId: task, sourcePath: plan })).rejects.toMatchObject(refused);
    expect((await app.call('cardfile.list', { itemId: task })).files).toMatchObject([{ state: 'inaccessible' }]);
    await app.call('meetings.generateMinutes', { meetingId: meeting });
    await app.call('meetings.publishMinutes', { meetingId: meeting });
    expect(await state()).toMatchObject({ minutesWaiting: 1 });
    await app.call('documents.get', { documentId: a });
    await app.call('documents.list', { projectId: project });
    await app.call('backup.verifyFiles', {});
    const archive = join(env.root, 'a.posbackup');
    expect((await app.call('backup.create', { destination: archive, password: PASSWORD })).projectFolders).toMatchObject([{ taken: false }]);
    expect(projectFoldersOf(app.currentSession!.db)!.folders()).toEqual([]);
    // Élément effacé : son fichier attend l'accord.
    await app.call('items.delete', { id: a, rev: (await app.call('items.get', { id: a })).rev });
    await app.call('trash.purge', { projectId: project, targets: [{ kind: 'item', id: a }] });
    await projectFoldersOf(app.currentSession!.db)!.finishRemovals();
    expect(touched).toEqual([]);

    expect(await app.call('projectfolder.accept', { projectId: project })).toMatchObject({ status: 'reachable' });
    expect(projectFoldersOf(app.currentSession!.db)!.folders()).toEqual([folder]);
    await projectFoldersOf(app.currentSession!.db)!.finishRemovals();
    expect(fs.readdirSync(join(folder, 'Documents'))).toEqual([]);
    await vi.waitFor(() => expect(fs.readdirSync(join(folder, 'Comptes rendus'))).toHaveLength(1));
    // L'accord est gardé.
    await app.call('workspace.close', {});
    await app.call('workspace.open', { directory: ws, password: PASSWORD });
    expect(await state()).toMatchObject({ status: 'reachable' });
  });

  it('même identifiant, autre chemin écrit dans la base : pas accepté', async () => {
    const touched = watchDisk();
    app.currentSession!.db.run('UPDATE project_folders SET real_folder = ?', `${folder}-ailleurs`);
    touched.length = 0;
    expect(await state()).toMatchObject({ cause: 'otherStation' });
    expect(touched).toEqual([]);
  });

  it('déplacement commencé ailleurs : ni repris ni nettoyé sans accord', async () => {
    await app.call('projectfolder.bringBack', { projectId: project });
    const other = join(env.root, 'entreprise', 'Autre');
    mkdirSync(other);
    COPY_HOOKS.step = () => Promise.reject(Object.assign(new Error('coupé'), { code: 'EIO' }));
    await expect(app.call('projectfolder.move', { projectId: project, folderPath: other })).rejects.toBeTruthy();
    delete COPY_HOOKS.step;
    folder = other;
    await onOtherStation();
    const touched = watchDisk();
    expect((await state()).move).toMatchObject({ toConfirm: true, step: 'copying' });
    await expect(app.call('projectfolder.resume', { projectId: project })).rejects.toMatchObject({ details: expect.objectContaining({ cause: 'otherStation' }) });
    expect(touched).toEqual([]);
    expect((await app.call('projectfolder.accept', { projectId: project })).move).toMatchObject({ toConfirm: false });
    expect(await app.call('projectfolder.resume', { projectId: project })).toMatchObject({ status: 'reachable', move: null });
  });

  it('« Retrouver le dossier… » vaut accord', async () => {
    await onOtherStation();
    const moved = join(env.root, 'entreprise', 'École 2');
    renameSync(folder, moved);
    expect(await app.call('projectfolder.relocate', { projectId: project, folderPath: moved })).toMatchObject({ status: 'reachable', folder: moved });
  });

  it('projet effacé définitivement : le dossier n’est pas contacté, la phrase le dit et rien n’est retenté', async () => {
    await onOtherStation();
    const touched = watchDisk();
    const report = await erase();
    expect(report?.message).toContain('autre ordinateur');
    expect(report?.message).not.toContain('«\u00a0Utiliser');
    expect(report?.message).not.toContain('Utiliser ce dossier');
    expect(touched).toEqual([]);
    expect(app.currentSession!.db.all('SELECT * FROM project_folder_removals')).toEqual([]);
  });
});

describe('projet clôturé', () => {
  it('ce que l’écran cache est refusé, retrouver et remettre la fiche restent possibles', async () => {
    await close();
    for (const gesture of [
      () => app.call('projectfolder.bringBack', { projectId: project }),
      () => app.call('projectfolder.recover', { projectId: project }),
      () => app.call('projectfolder.move', { projectId: project, folderPath: join(env.root, 'entreprise') }),
      () => app.call('projectfolder.findFile', { fileId: a, filePath: join(folder, 'Documents', 'x.txt') }),
    ]) await expect(gesture()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    rmSync(join(folder, PROJECT_FOLDER_MARKER));
    expect(await state()).toMatchObject({ cause: 'noMarker' });
    expect(await app.call('projectfolder.restoreMarker', { projectId: project })).toMatchObject({ status: 'reachable' });
    const moved = join(env.root, 'entreprise', 'Archives');
    renameSync(folder, moved);
    expect(await app.call('projectfolder.relocate', { projectId: project, folderPath: moved })).toMatchObject({ status: 'reachable' });
    expect(readFileSync((await app.call('documents.pathToOpen', { documentId: a })).path, 'utf8')).toBe('un');
  });
});

describe('effacement définitif', () => {
  it('sans la fiche : aucun bouton disparu n’est proposé, les fichiers restent', async () => {
    rmSync(join(folder, PROJECT_FOLDER_MARKER));
    const report = await erase();
    expect(report?.message).toContain('n’a plus sa fiche');
    expect(report?.message).toContain('effacez-les vous-même');
    expect(report?.message).not.toMatch(/Remettre la fiche|Retrouver le dossier/);
    expect(existsSync(join(folder, 'Documents'))).toBe(true);
  });

  it('dossier renommé : la phrase ne renvoie à aucune carte', async () => {
    renameSync(folder, `${folder} 2`);
    expect((await erase())?.message).not.toMatch(/Remettre la fiche|Retrouver le dossier/);
  });
});

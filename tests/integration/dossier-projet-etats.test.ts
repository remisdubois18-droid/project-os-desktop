/**
 * D-485, demande A : états du dossier d'un projet, choix, « Retrouver le dossier… », « Remettre la fiche », sur de vrais dossiers
 * temporaires. Aucun vrai serveur de fichiers : le partage coupé est joué par un contrôle qui ne rend jamais la main.
 */
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { projectFolderService } from '../../src/backend/modules/projectfolder';
import { PROBE_HOOKS } from '../../src/backend/shared/folder-probe';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { PROJECT_FOLDER_DIRS, PROJECT_FOLDER_MARKER, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let base: string;
let project: string;
let other: string;
const rules = { ...SHARED_FOLDER_RULES };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  base = join(env.root, 'partage-voisin');
  mkdirSync(base);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  project = (await app.call('projects.create', { name: 'École', methodKey: 'exemple.simple_pilotage' })).id;
  other = (await app.call('projects.create', { name: 'Piscine', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => {
  delete PROBE_HOOKS.before;
  Object.assign(SHARED_FOLDER_RULES, rules);
  env.cleanup();
});

const dir = (name: string) => {
  const path = join(base, name);
  mkdirSync(path, { recursive: true });
  return path;
};
const attach = (id: string, folder: string) => app.call('projectfolder.move', { projectId: id, folderPath: folder });
const state = (projectId = project) => app.call('projectfolder.state', { projectId });
const retry = () => app.call('projectfolder.state', { projectId: project, retry: true });
const check = (folderPath: string, projectId = project) => app.call('projectfolder.check', { projectId, folderPath });
const relocate = (folderPath: string, projectId = project, takeOver?: boolean) => app.call('projectfolder.relocate', { projectId, folderPath, ...(takeOver ? { takeOver } : {}) });
const markerOf = (folder: string) => JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8')) as ProjectFolderMarker;
const refused = (reason: string) => ({ details: expect.objectContaining({ reason }) });

describe('choix du dossier', () => {
  it('un projet part rangé dans l’Espace de travail ; le contrôle d’un dossier n’y écrit rien', async () => {
    expect(await state()).toMatchObject({ status: 'workspace', folder: null, message: null });
    const folder = dir('École');
    writeFileSync(join(folder, 'plan.txt'), 'à moi');
    mkdirSync(join(folder, 'Documents'));
    expect(await check(folder)).toEqual({ folder, network: false, syncedBy: null, notEmpty: true, existingDirs: ['documents'] });
    expect(readdirSync(folder).sort()).toEqual(['Documents', 'plan.txt']);
  });

  it('dossier choisi : fiche sans nom de compte, d’ordinateur ni chemin ; les fichiers présents ne bougent pas', async () => {
    const folder = dir('École');
    mkdirSync(join(folder, 'Documents'));
    writeFileSync(join(folder, 'Documents', 'note.txt'), 'à moi');
    expect(await attach(project, folder)).toMatchObject({ status: 'reachable', cause: null, folder });
    expect(readdirSync(folder).sort()).toEqual(['.project-os', 'Comptes rendus', 'Documents', 'Pièces jointes', PROJECT_FOLDER_MARKER].sort());
    expect(readdirSync(join(folder, '.project-os'))).toEqual([]);
    expect(readFileSync(join(folder, 'Documents', 'note.txt'), 'utf8')).toBe('à moi');
    const info = app.currentInfo()!;
    expect(markerOf(folder)).toMatchObject({ projectId: project, projectName: 'École', workspaceId: info.id });
    expect(Object.keys(markerOf(folder)).sort()).toEqual(['createdAt', 'folderId', 'format', 'formatVersion', 'projectId', 'projectName', 'workspaceId']);
    const text = readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8');
    for (const secret of [env.root, 'Testeur', hostname(), userInfo().username].filter((v) => v.length > 3)) expect(text).not.toContain(secret);
    await expect(check(dir('ailleurs'))).rejects.toMatchObject(refused('alreadyChosen'));
  });

  it('refuse l’Espace de travail, ce qui le contient, un dossier qui recoupe celui d’un autre projet, et un lien vers eux', async () => {
    const ws = app.currentInfo()!.directory;
    mkdirSync(join(ws, 'files', 'x'), { recursive: true });
    await expect(check(ws)).rejects.toMatchObject(refused('insideWorkspace'));
    await expect(check(join(ws, 'files', 'x'))).rejects.toMatchObject(refused('insideWorkspace'));
    await expect(check(env.root)).rejects.toMatchObject(refused('containsWorkspace'));
    symlinkSync(join(ws, 'files'), join(base, 'lien'), 'junction');
    await expect(check(join(base, 'lien', 'x'))).rejects.toMatchObject(refused('insideWorkspace'));

    const taken = dir('Piscine');
    await attach(other, taken);
    await expect(check(taken)).rejects.toMatchObject(refused('overlapsProject'));
    await expect(check(join(taken, 'Documents'))).rejects.toMatchObject(refused('overlapsProject'));
    await expect(check(base)).rejects.toMatchObject(refused('overlapsProject'));
    expect(await state()).toMatchObject({ status: 'workspace' });
  });

  it('refuse un dossier déjà marqué, même inconnu de cet Espace de travail, et un dossier situé dessous', async () => {
    await attach(other, dir('Piscine'));
    const copy = join(base, 'copie');
    cpSync(join(base, 'Piscine'), copy, { recursive: true });
    await expect(check(copy)).rejects.toMatchObject({ ...refused('otherProject'), message: expect.stringContaining('Piscine') });
    mkdirSync(join(copy, 'sous'));
    await expect(check(join(copy, 'sous'))).rejects.toMatchObject(refused('overlapsProject'));
    expect(existsSync(join(copy, 'sous', PROJECT_FOLDER_MARKER))).toBe(false);
  });

  it('refuse le dossier des documents commun, un sous-dossier occupé par un fichier ou un lien, une fiche illisible ou plus récente', async () => {
    const shared = dir('commun');
    await app.call('documents.setFolder', { folderPath: shared });
    mkdirSync(join(shared, 'École'));
    await expect(check(join(shared, 'École'))).rejects.toMatchObject(refused('documentsFolder'));
    // Réglé par un lien : reconnu aussi par son chemin réel.
    const link = join(base, 'lien-commun');
    symlinkSync(dir('vrai'), link, 'junction');
    await app.call('documents.setFolder', { folderPath: link });
    await expect(check(dir('vrai/École'))).rejects.toMatchObject(refused('documentsFolder'));
    const a = dir('a');
    writeFileSync(join(a, 'Documents'), 'un fichier');
    await expect(check(a)).rejects.toMatchObject(refused('subfolder'));
    const b = dir('b');
    symlinkSync(a, join(b, '.project-os'), 'junction');
    await expect(check(b)).rejects.toMatchObject(refused('subfolder'));
    const c = dir('c');
    writeFileSync(join(c, PROJECT_FOLDER_MARKER), 'x'.repeat(20_000));
    await expect(check(c)).rejects.toMatchObject(refused('markerDamaged'));
    const newer = JSON.stringify({ format: 'project-os/project-folder', formatVersion: 3 });
    writeFileSync(join(c, PROJECT_FOLDER_MARKER), newer);
    await expect(check(c)).rejects.toMatchObject(refused('markerNewer'));
    expect(readFileSync(join(c, PROJECT_FOLDER_MARKER), 'utf8')).toBe(newer);
  });

  it('le dossier des documents commun ne peut pas recouper le dossier d’un projet', async () => {
    const folder = dir('École');
    await attach(project, folder);
    await expect(app.call('documents.setFolder', { folderPath: join(folder, 'Documents') })).rejects.toMatchObject({ details: { overlapsProject: project } });
    await expect(app.call('documents.setFolder', { folderPath: base })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('un autre Espace de travail, inconnu de celui-ci : refusé aussi', async () => {
    const elsewhere = dir('autre-espace');
    writeFileSync(join(elsewhere, 'project-os-workspace.json'), '{}');
    await expect(check(elsewhere)).rejects.toMatchObject(refused('insideWorkspace'));
    await expect(check(dir('autre-espace/files'))).rejects.toMatchObject(refused('insideWorkspace'));
  });

  it('deux projets déplacés en même temps dans des dossiers qui se recoupent : un seul est rangé, l’autre peut annuler', async () => {
    const [inner, outer] = [dir('X/sous'), dir('X')];
    const done = await Promise.allSettled([attach(other, inner), attach(project, outer)]);
    expect(done.map((d) => d.status).sort()).toEqual(['fulfilled', 'rejected']);
    const loser = done[0]!.status === 'rejected' ? other : project;
    const s = await state(loser);
    expect(s.status).toBe('workspace');
    if (s.move !== null) await app.call('projectfolder.cancel', { projectId: loser });
    expect((await state(loser)).move).toBeNull();
  });

  it('délai dépassé pendant la préparation : rien n’est écrit ensuite, et le message ne prétend pas le contraire', async () => {
    const folder = dir('lent');
    const svc = projectFolderService(app.requireSession());
    let calls = 0;
    let release: () => void = () => undefined;
    // Premier passage : contrôle du dossier ; second : écriture, tenue au-delà du délai.
    PROBE_HOOKS.before = () => (++calls === 1 ? Promise.resolve() : ((SHARED_FOLDER_RULES.gestureMs = 40), new Promise((done) => (release = done))));
    SHARED_FOLDER_RULES.gestureMs = 200;
    await expect(svc.prepare(project, folder)).rejects.toMatchObject({ message: expect.stringContaining('n’est pas confirmé') });
    release();
    await new Promise((done) => setTimeout(done, 30));
    expect(readdirSync(folder)).toEqual([]);
  });

  it('Espace de travail fermé pendant un contrôle : dit simplement', async () => {
    let release: () => void = () => undefined;
    PROBE_HOOKS.before = () => new Promise((done) => (release = done));
    const pending = projectFolderService(app.requireSession()).check(project, dir('École'));
    const refusal = expect(pending).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    await new Promise((done) => setTimeout(done, 5));
    await app.call('workspace.close', {});
    release();
    await refusal;
  });

  it('refuse un dossier absent, un chemin incomplet, un chemin avec « .. » et le dossier personnel', async () => {
    await expect(check(join(base, 'absent'))).rejects.toMatchObject(refused('notReachable'));
    await expect(check('relatif')).rejects.toMatchObject(refused('notAbsolute'));
    await expect(check(`${base}/a/../b`)).rejects.toMatchObject(refused('notAbsolute'));
    await expect(check(process.env.HOME ?? userInfo().homedir)).rejects.toMatchObject({ details: expect.objectContaining({ broadFolder: expect.any(String) }) });
  });
});

describe('états', () => {
  let folder: string;
  beforeEach(async () => {
    folder = dir('École');
    await attach(project, folder);
  });

  it('introuvable quand il est renommé ; retrouvé à son nouvel endroit sans rien écrire dedans', async () => {
    const moved = join(base, 'École 2026');
    renameSync(folder, moved);
    expect(await state()).toMatchObject({ status: 'missing', cause: 'gone', folder });
    const before = readFileSync(join(moved, PROJECT_FOLDER_MARKER), 'utf8');
    expect(await relocate(moved)).toMatchObject({ status: 'reachable', folder: moved, locatedAt: expect.any(String) });
    expect(readFileSync(join(moved, PROJECT_FOLDER_MARKER), 'utf8')).toBe(before);
  });

  it('« Retrouver » refuse un dossier sans fiche et celui d’un autre projet', async () => {
    await attach(other, dir('Piscine'));
    await expect(relocate(dir('vide'))).rejects.toMatchObject(refused('noMarker'));
    cpSync(join(base, 'Piscine'), join(base, 'copie'), { recursive: true });
    await expect(relocate(join(base, 'copie'))).rejects.toMatchObject(refused('otherProject'));
    expect(await state()).toMatchObject({ status: 'reachable', folder });
  });

  it('fiche effacée : introuvable, puis remise avec le même identifiant ; jamais remplacée quand elle est là', async () => {
    const { folderId } = markerOf(folder);
    await expect(app.call('projectfolder.restoreMarker', { projectId: project })).rejects.toMatchObject(refused('markerPresent'));
    rmSync(join(folder, PROJECT_FOLDER_MARKER));
    expect(await state()).toMatchObject({ status: 'missing', cause: 'noMarker' });
    expect(await app.call('projectfolder.restoreMarker', { projectId: project })).toMatchObject({ status: 'reachable' });
    expect(markerOf(folder).folderId).toBe(folderId);
  });

  it('fiche d’un autre projet, plus récente ou illisible : dit, et laissée telle quelle', async () => {
    await attach(other, dir('Piscine'));
    const path = join(folder, PROJECT_FOLDER_MARKER);
    const cases = [
      [readFileSync(join(base, 'Piscine', PROJECT_FOLDER_MARKER), 'utf8'), 'otherProject', 'otherProject'],
      [JSON.stringify({ format: 'project-os/project-folder', formatVersion: 7 }), 'unreachable', 'markerNewer'],
      ['{', 'unreachable', 'markerDamaged'],
    ] as const;
    for (const [text, status, cause] of cases) {
      writeFileSync(path, text);
      expect(await state()).toMatchObject({ status, cause, message: expect.any(String) });
      await expect(app.call('projectfolder.restoreMarker', { projectId: project })).rejects.toMatchObject(refused('notReachable'));
      expect(readFileSync(path, 'utf8')).toBe(text);
    }
  });

  it('lecture seule : un « .project-os » occupé par un fichier', async () => {
    rmSync(join(folder, '.project-os'), { recursive: true });
    writeFileSync(join(folder, '.project-os'), 'à moi');
    expect(await retry()).toMatchObject({ status: 'readOnly', cause: 'notAFolder' });
    expect(readFileSync(join(folder, '.project-os'), 'utf8')).toBe('à moi');
  });

  // Le compte root écrit partout, et Windows ignore ces droits : cas joué pour un compte ordinaire seulement.
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('lecture seule : un dossier protégé', async () => {
    // Un droit retiré à un dossier l'est aussi, sur un serveur de fichiers, à ses sous-dossiers : c'est là que l'application écrit.
    const all = [folder, ...Object.values(PROJECT_FOLDER_DIRS).map((name) => join(folder, name))];
    for (const path of all) chmodSync(path, 0o555);
    try {
      expect(await retry()).toMatchObject({ status: 'readOnly', cause: 'noWrite' });
    } finally {
      for (const path of all) chmodSync(path, 0o755);
    }
  });

  it('serveur muet : injoignable au bout du délai, l’Espace de travail s’ouvre et un projet rangé ailleurs répond', async () => {
    await attach(other, dir('Piscine'));
    // L'emplacement réel compte, pas le texte : le dossier muet est joué sur un autre serveur que celui de l'autre projet.
    app.requireSession().db.run('UPDATE project_folders SET real_folder = ? WHERE project_id = ?', '/mnt/serveur-coupe/École', project);
    await app.call('projectfolder.accept', { projectId: project });
    SHARED_FOLDER_RULES.probeMs = 40;
    let release: () => void = () => undefined;
    PROBE_HOOKS.before = (f) => (f === folder ? new Promise((done) => (release = done)) : Promise.resolve());
    expect(await state()).toMatchObject({ status: 'unreachable', cause: 'noAnswer' });
    // Délai ordinaire pour la suite : un poste chargé ne doit pas faire passer le dossier sain pour muet.
    SHARED_FOLDER_RULES.probeMs = rules.probeMs;
    const directory = app.currentInfo()!.directory;
    await app.call('workspace.close', {});
    await app.call('workspace.open', { directory });
    expect((await app.call('projects.list', {})).length).toBe(2);
    expect((await app.call('projectfolder.list')).map((s) => [s.projectId, s.status]).sort()).toEqual([[project, 'unreachable'], [other, 'reachable']].sort());
    release();
    delete PROBE_HOOKS.before;
    // Un emplacement muet n'est essayé de nouveau qu'après un moment : écoulé.
    SHARED_FOLDER_RULES.unreachableForMs = 0;
    expect((await app.call('projectfolder.list')).map((s) => s.status)).toEqual(['reachable', 'reachable']);
  });

  it('un autre Espace de travail ne reprend le dossier qu’après accord ; le premier le voit alors comme perdu', async () => {
    const s = app.requireSession();
    // Autre Espace de travail joué par la fiche : même projet, autre rattachement.
    const mine = markerOf(folder);
    const theirs = { ...mine, folderId: '00000000-0000-4000-8000-000000000001', workspaceId: '00000000-0000-4000-8000-000000000002' };
    writeFileSync(join(folder, PROJECT_FOLDER_MARKER), JSON.stringify(theirs));
    expect(await state()).toMatchObject({ status: 'otherProject', cause: 'otherFolder' });
    await expect(relocate(folder)).rejects.toMatchObject({ code: 'CONFLICT', ...refused('otherWorkspace') });
    expect(markerOf(folder)).toEqual(theirs);
    // La marque de l'autre dit qui y a écrit ; celle d'un autre dossier, ou illisible, n'est pas crue.
    const says = (folderId: string) => JSON.stringify({ format: 'project-os/project-holder', formatVersion: 1, folderId, account: 'c.martin', stationTag: '0123456789ab', at: '2026-12-20T10:00:00.000Z' });
    mkdirSync(join(folder, '.project-os'), { recursive: true });
    for (const [text, named] of [[says(theirs.folderId), true], [says(mine.folderId), false], ['{', false]] as const) {
      writeFileSync(join(folder, '.project-os', 'dernier-passage.json'), text);
      const { message } = await relocate(folder).then(() => ({ message: '' }), (e: Error) => e);
      expect(message.includes('« c.martin » y a écrit le 20/12/2026.')).toBe(named);
    }
    expect(await relocate(folder, project, true)).toMatchObject({ status: 'reachable' });
    const now = markerOf(folder);
    expect(now.workspaceId).toBe(s.info.id);
    expect([mine.folderId, theirs.folderId]).not.toContain(now.folderId);
  });

  it('reprise coupée entre la fiche et l’inscription : « Retrouver » au même endroit l’achève', async () => {
    const mine = markerOf(folder);
    writeFileSync(join(folder, PROJECT_FOLDER_MARKER), JSON.stringify({ ...mine, folderId: '00000000-0000-4000-8000-000000000003' }));
    expect(await state()).toMatchObject({ cause: 'otherFolder' });
    expect(await relocate(folder)).toMatchObject({ status: 'reachable' });
    // Ailleurs, c'est un autre dossier du projet : repris seulement après accord.
    const second = dir('École bis');
    writeFileSync(join(second, PROJECT_FOLDER_MARKER), JSON.stringify({ ...mine, folderId: '00000000-0000-4000-8000-000000000004' }));
    await expect(relocate(second)).rejects.toMatchObject({ code: 'CONFLICT', ...refused('otherFolder') });
    expect(await relocate(second, project, true)).toMatchObject({ status: 'reachable', folder: second });
  });

  it('sauvegarde restaurée comme copie ou à l’identique : le projet y est rangé dans l’Espace de travail, l’original garde son dossier', async () => {
    const path = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: path, password: 'essai-sauvegarde-1' });
    const original = app.currentInfo()!.directory;
    for (const mode of ['copy', 'same'] as const) {
      const directory = join(env.workspacesDir, mode);
      await app.call('backup.restore', { path, directory, password: 'essai-sauvegarde-1', ...(mode === 'copy' ? { copy: {} } : {}) });
      await app.call('workspace.open', { directory });
      expect(await state(), mode).toMatchObject({ status: 'workspace', folder: null });
      if (mode === 'copy') await expect(relocate(folder)).rejects.toMatchObject(refused('otherWorkspace'));
    }
    await app.call('workspace.open', { directory: original });
    expect(await state()).toMatchObject({ status: 'reachable', folder });
  });

  it('fiche posée mais jamais inscrite (arrêt au mauvais moment) : « Retrouver » la reprend', async () => {
    app.requireSession().db.run('DELETE FROM project_folders WHERE project_id = ?', project);
    await expect(check(folder)).rejects.toMatchObject(refused('ownFolder'));
    expect(await relocate(folder)).toMatchObject({ status: 'reachable', folder });
  });

  it('le chemin ne va ni au Journal, ni dans un export des données', async () => {
    const events = JSON.stringify(app.requireSession().db.all("SELECT changes, data FROM events WHERE action LIKE 'projectfolder.%'"));
    expect(events).toContain('Projet rangé dans son propre dossier');
    expect(events).not.toContain('partage-voisin');
    const destination = join(env.root, 'export.json');
    await app.call('backup.exportData', { destination, plain: true });
    const text = readFileSync(destination, 'utf8');
    expect(text).toContain('École');
    expect(text).not.toContain('partage-voisin');
  });
});

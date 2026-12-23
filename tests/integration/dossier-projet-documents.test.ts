/**
 * D-485, demande B : documents d'un projet rangés dans son dossier. Déplacement aller et retour, coupures à chaque étape, travail dans le
 * dossier, fichiers renommés ou effacés dans l'Explorateur, sauvegarde, restauration et effacement, sur de vrais dossiers temporaires.
 * Aucun vrai serveur : un dossier retiré ou une erreur du disque jouent les coupures.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FolderAccess } from '../../src/backend/modules/projectfolder/access';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { projectFoldersOf } from '../../src/backend/workspace/project-folders';
import { PROJECT_FOLDER_MARKER, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'essai-dossier-projet';
let env: TestEnv;
let app: BackendApp;
let ws: string;
let base: string;
let folder: string;
let project: string;
const rules = { ...SHARED_FOLDER_RULES };

const source = (name: string, text: string) => {
  const path = join(env.root, 'sources', name);
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  writeFileSync(path, text);
  return path;
};
const addDocument = async (title: string, text: string, projectId = project) => (await app.call('documents.importFile', { projectId, typeKey: 'note', title, sourcePath: source('source.txt', text) })).item.id;
const get = (documentId: string) => app.call('documents.get', { documentId });
const state = (projectId = project) => app.call('projectfolder.state', { projectId });
const move = (folderPath = folder, projectId = project) => app.call('projectfolder.move', { projectId, folderPath });
const back = () => app.call('projectfolder.bringBack', { projectId: project });
const issues = () => app.call('projectfolder.issues', { projectId: project });
const inDocuments = () => readdirSync(join(folder, 'Documents')).sort();
const pathOf = async (documentId: string) => (await app.call('documents.pathToOpen', { documentId })).path;
const contentOf = async (documentId: string) => readFileSync(await pathOf(documentId), 'utf8');
const refused = (reason: string) => ({ details: expect.objectContaining({ reason }) });
const reopen = async () => {
  await app.call('workspace.close', {});
  await app.call('workspace.open', { directory: ws });
};
const forgetProbe = () => new Promise((done) => setTimeout(done, 25));
/** Tous les fichiers sous un dossier, avec leur empreinte. */
const tree = (root: string, at = ''): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!existsSync(join(root, at))) return out;
  for (const e of readdirSync(join(root, at), { withFileTypes: true })) {
    const rel = at ? `${at}/${e.name}` : e.name;
    if (e.isDirectory()) Object.assign(out, tree(root, rel));
    else out[rel] = createHash('sha256').update(readFileSync(join(root, rel))).digest('hex');
  }
  return out;
};
const filesOfWorkspace = () => tree(join(ws, 'files', 'documents'));

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'ws');
  base = join(env.root, 'entreprise');
  folder = join(base, 'École');
  mkdirSync(folder, { recursive: true });
  // Un contrôle vieux de quelques millisecondes est refait : les essais n'attendent pas.
  SHARED_FOLDER_RULES.reachableForMs = 5;
  SHARED_FOLDER_RULES.unreachableForMs = 5;
  await app.call('workspace.create', { password: PASSWORD, rememberOnStation: true, directory: ws, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  project = (await app.call('projects.create', { name: 'École', code: 'ECO', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  delete COPY_HOOKS.step;
  Object.assign(SHARED_FOLDER_RULES, rules);
  env.cleanup();
});

describe('aller et retour', () => {
  it('les documents arrivent sous un nom lisible, les fichiers présents restent, les originaux sont mis de côté', async () => {
    const a = await addDocument('Note de cadrage', 'un');
    const b = await addDocument('Budget prévisionnel', 'deux');
    const nameA = basename((await get(a)).workingPath!);
    mkdirSync(join(folder, 'Documents'));
    writeFileSync(join(folder, 'Documents', nameA.toUpperCase().replace('.TXT', '.txt')), 'à moi');
    const before = filesOfWorkspace();
    expect(await move()).toMatchObject({ status: 'reachable', folder, move: null });
    expect(inDocuments()).toHaveLength(3);
    expect(inDocuments()).toContain(nameA.replace('.txt', ' (2).txt'));
    expect(readFileSync(join(folder, 'Documents', nameA.toUpperCase().replace('.TXT', '.txt')), 'utf8')).toBe('à moi');
    expect(await contentOf(a)).toBe('un');
    expect(await contentOf(b)).toBe('deux');
    expect((await pathOf(a)).startsWith(folder)).toBe(true);
    // Les versions restent dans l'Espace de travail, les copies de travail sont mises de côté, rien n'est effacé.
    const aside = tree(join(ws, 'fichiers-mis-de-cote'));
    expect(Object.keys(aside)).toHaveLength(2);
    expect([...Object.values(filesOfWorkspace()), ...Object.values(aside)].sort()).toEqual(Object.values(before).sort());

    expect(await back()).toMatchObject({ status: 'workspace', move: null });
    expect(filesOfWorkspace()).toEqual(before);
    expect(tree(folder)).toEqual({ [`Documents/${nameA.toUpperCase().replace('.TXT', '.txt')}`]: expect.any(String) });
    expect(existsSync(join(folder, PROJECT_FOLDER_MARKER))).toBe(false);
    expect(await contentOf(a)).toBe('un');
  });

  it('deux documents de même nom, une modification non relevée et un aller-retour : aucun contenu ne change', async () => {
    const a = await addDocument('Compte', 'un');
    writeFileSync(await pathOf(a), 'un, corrigé dans Word');
    await move();
    expect((await get(a)).workingCopy).toBe('modified');
    expect(await contentOf(a)).toBe('un, corrigé dans Word');
    await back();
    expect((await get(a)).workingCopy).toBe('modified');
    expect(await contentOf(a)).toBe('un, corrigé dans Word');
    expect(await app.call('documents.syncExternal', { documentId: a })).toMatchObject([{ version: 2 }]);
  });

  it('un document ouvert dans Word est nommé, à l’aller comme au retour ; rien ne bouge', async () => {
    const a = await addDocument('Note', 'un');
    const lock = (path: string) => join(path, '..', `~$${basename(path).slice(2)}`);
    const here = lock(await pathOf(a));
    writeFileSync(here, '');
    await expect(move()).rejects.toMatchObject({ ...refused('documentOpen'), message: expect.stringContaining('Note') });
    expect(readdirSync(folder)).toEqual([]);
    rmSync(here);
    await move();
    writeFileSync(lock(await pathOf(a)), '');
    await expect(back()).rejects.toMatchObject(refused('documentOpen'));
    expect(await state()).toMatchObject({ status: 'reachable', move: null });
  });

  it('un document enregistré pendant la copie part avec son dernier contenu', async () => {
    const a = await addDocument('Note', 'un');
    const path = await pathOf(a);
    let once = true;
    COPY_HOOKS.step = (name) => {
      if (name === 'verify' && once) {
        once = false;
        writeFileSync(path, 'enregistré pendant la copie');
      }
    };
    await move();
    expect(await contentOf(a)).toBe('enregistré pendant la copie');
    expect(inDocuments()).toHaveLength(1);
  });
});

describe('coupure à chaque étape', () => {
  const disk = (code: string) => Object.assign(new Error(code), { code });
  const cases = [
    ['copy', 'ENOSPC', /plein/],
    ['publish', 'EIO', /absent/],
    ['publish', 'ENOSPC', /plein/],
    ['verify', 'ENOENT', /absent/],
    ['copy', 'EBUSY', /tenu/],
  ] as const;

  for (const [step, code, message] of cases) {
    for (const direction of ['out', 'back'] as const) {
      it(`${direction === 'out' ? 'aller' : 'retour'}, ${step}, ${code} : dit, sans perte ; annulé puis repris`, async () => {
        const ids = [await addDocument('Un', '1'), await addDocument('Deux', '2'), await addDocument('Trois', '3')];
        if (direction === 'back') await move();
        const before = { ws: filesOfWorkspace(), folder: tree(folder) };
        const go = direction === 'out' ? () => move() : back;
        const cut = () => {
          let n = 0;
          COPY_HOOKS.step = (name) => {
            if (name === step && ++n === 2) throw disk(code);
          };
        };
        cut();
        await expect(go()).rejects.toMatchObject({ message: expect.stringMatching(message), details: expect.objectContaining({ moveStarted: true }) });
        delete COPY_HOOKS.step;
        expect((await state()).move).toMatchObject({ direction, step: 'copying', running: false, total: 3 });
        await expect(go()).rejects.toMatchObject(refused('moveStarted'));
        for (const [i, id] of ids.entries()) expect(await contentOf(id)).toBe(String(i + 1));

        expect(await app.call('projectfolder.cancel', { projectId: project })).toMatchObject({ message: null, state: { move: null } });
        expect(tree(folder)).toEqual(before.folder);
        expect(filesOfWorkspace()).toEqual(before.ws);

        cut();
        await expect(go()).rejects.toMatchObject({ details: expect.objectContaining({ moveStarted: true }) });
        delete COPY_HOOKS.step;
        // Arrêt de l'application entre les deux : la reprise repart de ce qui est noté.
        await reopen();
        expect((await state()).move).toMatchObject({ step: 'copying' });
        expect(await app.call('projectfolder.resume', { projectId: project })).toMatchObject({ move: null, status: direction === 'out' ? 'reachable' : 'workspace' });
        for (const [i, id] of ids.entries()) expect(await contentOf(id)).toBe(String(i + 1));
        if (direction === 'out') expect(inDocuments()).toHaveLength(3);
        else expect(tree(folder)).toEqual({});
      });
    }
  }

  it('dossier retiré au milieu de l’aller : l’annulation se fait quand même et le dit ; la reprise marche une fois revenu', async () => {
    const a = await addDocument('Un', '1');
    await addDocument('Deux', '2');
    let n = 0;
    COPY_HOOKS.step = (name) => {
      if (name === 'copy' && ++n === 2) renameSync(folder, `${folder}-parti`);
    };
    await expect(move()).rejects.toMatchObject({ details: expect.objectContaining({ moveStarted: true }) });
    delete COPY_HOOKS.step;
    await expect(app.call('projectfolder.resume', { projectId: project })).rejects.toMatchObject({ message: expect.stringContaining('n’ont pas bougé') });
    expect(await contentOf(a)).toBe('1');
    renameSync(`${folder}-parti`, folder);
    expect(await app.call('projectfolder.resume', { projectId: project })).toMatchObject({ status: 'reachable', move: null });
    expect(inDocuments()).toHaveLength(2);
  });

  it('arrêt après la bascule, avant le rangement des anciens fichiers : achevé à l’ouverture', async () => {
    const a = await addDocument('Un', '1');
    COPY_HOOKS.step = (name) => {
      if (name === 'aside') throw disk('EBUSY');
    };
    expect(await move()).toMatchObject({ status: 'reachable', move: { step: 'switched', total: 1 } });
    delete COPY_HOOKS.step;
    await reopen();
    await expect.poll(async () => (await state()).move).toBeNull();
    expect(await contentOf(a)).toBe('1');
    expect(Object.keys(tree(join(ws, 'fichiers-mis-de-cote')))).toHaveLength(1);
  });

  it('retour : un fichier modifié des deux côtés après la bascule n’est jamais retiré du dossier, et c’est dit', async () => {
    const id = await addDocument('Un', '1');
    await move();
    const [name] = inDocuments();
    COPY_HOOKS.step = (step) => {
      if (step === 'remove') throw disk('EBUSY');
    };
    expect(await back()).toMatchObject({ status: 'workspace', move: { direction: 'back', step: 'switched' } });
    delete COPY_HOOKS.step;
    writeFileSync(join(folder, 'Documents', name!), 'modifié après');
    writeFileSync(await pathOf(id), 'modifié ici aussi');
    await app.call('projectfolder.resume', { projectId: project });
    expect(readFileSync(join(folder, 'Documents', name!), 'utf8')).toBe('modifié après');
    expect(await contentOf(id)).toBe('modifié ici aussi');
    expect((await state()).move).toMatchObject({ step: 'switched', total: 1 });
    await app.call('projectfolder.cancel', { projectId: project });
    expect((await state()).move).toBeNull();
    expect(readFileSync(join(folder, 'Documents', name!), 'utf8')).toBe('modifié après');
  });
});

describe('travail dans le dossier', () => {
  let a: string;
  beforeEach(async () => {
    a = await addDocument('Note', 'un');
    await move();
  });

  it('un document créé ensuite y arrive ; une modification hors application devient une version', async () => {
    const b = await addDocument('Suite', 'deux');
    expect((await pathOf(b)).startsWith(join(folder, 'Documents'))).toBe(true);
    writeFileSync(await pathOf(a), 'un, corrigé');
    expect((await get(a)).workingCopy).toBe('modified');
    expect(await app.call('documents.syncExternal', { projectId: project })).toMatchObject([{ documentId: a, version: 2 }]);
    await app.call('documents.importVersion', { documentId: a, sourcePath: source('v3.txt', 'trois') });
    expect(await contentOf(a)).toBe('trois');
    expect((await get(a)).versions.every((v) => v.intact && v.absolutePath.startsWith(ws))).toBe(true);
    expect(inDocuments()).toHaveLength(2);
  });

  it('dossier absent : ouverture et écriture refusées avec la raison, rien n’est écrit ailleurs', async () => {
    const before = filesOfWorkspace();
    renameSync(folder, `${folder}-parti`);
    await forgetProbe();
    expect((await get(a)).workingCopy).toBe('unreachable');
    await expect(app.call('documents.pathToOpen', { documentId: a })).rejects.toMatchObject({ message: expect.stringContaining('rien n’a été ouvert ni écrit ailleurs') });
    await expect(app.call('documents.importVersion', { documentId: a, sourcePath: source('v2.txt', 'x') })).rejects.toMatchObject({ details: expect.objectContaining({ projectFolder: true }) });
    await expect(addDocument('Neuf', 'x')).rejects.toMatchObject({ details: expect.objectContaining({ projectFolder: true }) });
    await expect(app.call('documents.syncExternal', { documentId: a })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await app.call('documents.syncExternal', { projectId: project, automatic: true })).toEqual([]);
    expect(filesOfWorkspace()).toEqual(before);
    expect(existsSync(folder)).toBe(false);
    // Une version gardée reste lisible, et rien n'est tenu pour perdu.
    expect(readFileSync((await app.call('documents.pathToOpen', { documentId: a, versionId: (await get(a)).versions[0]!.id })).path, 'utf8')).toBe('un');
    await app.call('backup.verifyFiles', {}).catch(() => undefined);
    renameSync(`${folder}-parti`, folder);
    await forgetProbe();
    expect(await contentOf(a)).toBe('un');
  });

  it('dossier repris par un autre Espace de travail juste avant une écriture : rien n’y est écrit', async () => {
    // Le dernier contrôle est tenu pour récent : seule la relecture d'avant l'écriture peut voir le changement.
    SHARED_FOLDER_RULES.reachableForMs = 60_000;
    await pathOf(a);
    const path = join(folder, PROJECT_FOLDER_MARKER);
    const marker = JSON.parse(readFileSync(path, 'utf8')) as ProjectFolderMarker;
    writeFileSync(path, JSON.stringify({ ...marker, folderId: '00000000-0000-4000-8000-000000000001' }));
    const before = { folder: tree(folder), ws: filesOfWorkspace() };
    await expect(addDocument('Neuf', 'x')).rejects.toMatchObject({ details: expect.objectContaining({ cause: 'otherFolder' }) });
    await expect(app.call('documents.importVersion', { documentId: a, sourcePath: source('v2.txt', 'x') })).rejects.toMatchObject({ details: expect.objectContaining({ projectFolder: true }) });
    expect({ folder: tree(folder), ws: filesOfWorkspace() }).toEqual(before);
  });

  it('Espace de travail repris sur un autre poste : plus rien n’est écrit ni retiré dans le dossier, même au milieu d’un retour', async () => {
    const takenOver = () => {
      const lock = join(ws, '.project-os.lock');
      renameSync(join(lock, readdirSync(lock)[0]!), join(lock, '01234567-89ab-cdef-0123-456789abcdef.json'));
    };
    const before = tree(folder);
    COPY_HOOKS.step = async (name) => {
      if (name === 'publish') takenOver();
    };
    await expect(back()).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED' });
    delete COPY_HOOKS.step;
    for (const call of [
      () => app.call('projectfolder.state', { projectId: project, retry: true }),
      () => app.call('projectfolder.cancel', { projectId: project }),
      () => app.call('projectfolder.resume', { projectId: project }),
    ]) await call().catch(() => undefined);
    await forgetProbe();
    expect(tree(folder)).toEqual(before);
  });

  it('lire l’état ou un document n’écrit aucun fichier d’essai dans le dossier', async () => {
    const at = () => readdirSync(join(folder, '.project-os'));
    const { mtimeMs } = (await import('node:fs')).statSync(join(folder, '.project-os'));
    await state();
    await app.call('projectfolder.list');
    await get(a);
    expect((await import('node:fs')).statSync(join(folder, '.project-os')).mtimeMs).toBe(mtimeMs);
    await app.call('projectfolder.state', { projectId: project, retry: true });
    expect((await import('node:fs')).statSync(join(folder, '.project-os')).mtimeMs).not.toBe(mtimeMs);
    expect(at()).toEqual([]);
  });

  it('fichier renommé dans l’Explorateur : introuvable, jamais recréé en silence, retrouvé', async () => {
    const path = await pathOf(a);
    mkdirSync(join(folder, 'Documents', 'Archives'));
    const renamed = join(folder, 'Documents', 'Archives', 'Ma note.txt');
    renameSync(path, renamed);
    expect(await issues()).toMatchObject([{ fileId: a, kind: 'missing', fileName: basename(path) }]);
    expect(await get(a)).toMatchObject({ workingCopy: 'missing', inProjectFolder: true });
    await expect(pathOf(a)).rejects.toMatchObject({ details: expect.objectContaining({ fileMissing: true }) });
    await expect(app.call('documents.importVersion', { documentId: a, sourcePath: source('v2.txt', 'x') })).rejects.toMatchObject({ details: expect.objectContaining({ fileMissing: true }) });
    expect(existsSync(path)).toBe(false);
    await expect(back()).rejects.toMatchObject({ message: expect.stringContaining('introuvables') });

    await expect(app.call('projectfolder.findFile', { fileId: a, filePath: source('ailleurs.txt', 'un') })).rejects.toMatchObject(refused('fileNotInFolder'));
    writeFileSync(join(folder, 'Documents', 'autre.pdf'), 'x');
    await expect(app.call('projectfolder.findFile', { fileId: a, filePath: join(folder, 'Documents', 'autre.pdf') })).rejects.toMatchObject(refused('fileNotInFolder'));
    await app.call('projectfolder.findFile', { fileId: a, filePath: renamed });
    expect(await pathOf(a)).toBe(renamed);
    expect(await issues()).toEqual([]);
    await back();
    expect(await contentOf(a)).toBe('un');
  });

  it('fichier effacé dans l’Explorateur : recréé seulement sur demande', async () => {
    const path = await pathOf(a);
    await expect(app.call('documents.recreateWorkingCopy', { documentId: a })).rejects.toMatchObject({ code: 'CONFLICT' });
    rmSync(path);
    expect(await app.call('documents.recreateWorkingCopy', { documentId: a })).toMatchObject({ workingCopy: 'unchanged' });
    expect(readFileSync(path, 'utf8')).toBe('un');
  });

  it('un lien posé à la place d’un document n’est ni lu, ni suivi, ni remplacé', async () => {
    const path = await pathOf(a);
    const outside = source('secret.txt', 'secret');
    rmSync(path);
    symlinkSync(outside, path);
    await expect(pathOf(a)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('documents.importVersion', { documentId: a, sourcePath: source('v2.txt', 'x') })).rejects.toBeTruthy();
    expect(readFileSync(outside, 'utf8')).toBe('secret');
  });

  it('un projet rangé dans l’Espace de travail n’est pas gêné par le dossier absent d’un autre', async () => {
    const other = (await app.call('projects.create', { name: 'Piscine', code: 'PIS', methodKey: NOTE_METHOD_KEY })).id;
    rmSync(folder, { recursive: true });
    const b = await addDocument('Libre', 'x', other);
    expect((await pathOf(b)).startsWith(ws)).toBe(true);
  });
});

describe('dossier des documents commun (D-33)', () => {
  it('un projet rangé dans le dossier commun en sort et y revient avec les mêmes contrôles ; les autres y restent', async () => {
    const shared = join(env.root, 'commun');
    mkdirSync(shared);
    const other = (await app.call('projects.create', { name: 'Piscine', code: 'PIS', methodKey: NOTE_METHOD_KEY })).id;
    const a = await addDocument('Note', 'un');
    const b = await addDocument('Autre', 'deux', other);
    await app.call('documents.setFolder', { folderPath: shared });
    const before = tree(shared);
    await move();
    expect((await pathOf(a)).startsWith(folder)).toBe(true);
    expect((await pathOf(b)).startsWith(shared)).toBe(true);
    await back();
    expect(tree(shared)).toEqual(before);
    expect(await contentOf(a)).toBe('un');
  });
});

describe('sauvegarde, restauration, effacement', () => {
  const archive = () => join(env.root, 'copie.posbackup');
  const backup = () => app.call('backup.create', { destination: archive(), password: PASSWORD });
  const restore = async (name: string, copy = false) => {
    const directory = join(env.workspacesDir, name);
    await app.call('backup.restore', { path: archive(), directory, password: PASSWORD, ...(copy ? { copy: {} } : {}) });
    await app.call('workspace.open', { directory, password: PASSWORD });
    return directory;
  };
  let a: string;
  beforeEach(async () => {
    a = await addDocument('Note', 'un');
    await move();
  });

  it('la sauvegarde prend les fichiers du dossier ; restaurés dans l’Espace de travail, sans écrire dans le dossier', async () => {
    writeFileSync(await pathOf(a), 'modifié, pas encore relevé');
    const info = await backup();
    expect(info.projectFolders).toEqual([{ projectId: project, name: 'École', taken: true, message: null, missing: [] }]);
    expect((await state()).lastBackup).toMatchObject({ taken: true });
    // La fermeture dépose la copie du projet : l'état du dossier est relevé après.
    await app.call('workspace.close', {});
    const before = tree(folder);
    const directory = await restore('restauré', true);
    expect(await state()).toMatchObject({ status: 'workspace', former: { folderName: 'École', taken: true, absent: [] } });
    expect(await contentOf(a)).toBe('modifié, pas encore relevé');
    expect((await pathOf(a)).startsWith(directory)).toBe(true);
    expect(tree(folder)).toEqual(before);
    // Aucun chemin du dossier dans la base restaurée.
    const db = app.requireSession().db;
    for (const t of db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'project_folder%'")) {
      expect(JSON.stringify(db.all(`SELECT * FROM ${t.name}`)), t.name).not.toContain('entreprise');
    }
  });

  it('dossier absent : nommé, la sauvegarde se fait ; restaurée, l’écran nomme ce qui manque et « Retrouver » rattache sans recopier', async () => {
    writeFileSync(await pathOf(a), 'modifié avant la coupure');
    renameSync(folder, `${folder}-parti`);
    const info = await backup();
    expect(info.projectFolders).toMatchObject([{ name: 'École', taken: false, message: expect.any(String) }]);
    expect((await state()).lastBackup).toMatchObject({ taken: false });
    await restore('restauré');
    expect(await state()).toMatchObject({ status: 'workspace', former: { folderName: 'École', taken: false, absent: [expect.stringContaining('Note')] } });
    renameSync(`${folder}-parti`, folder);
    const before = tree(join(folder, 'Documents'));
    expect(await app.call('projectfolder.relocate', { projectId: project, folderPath: folder })).toMatchObject({ status: 'reachable', move: null, former: null });
    expect(tree(join(folder, 'Documents'))).toEqual(before);
    expect(await contentOf(a)).toBe('modifié avant la coupure');
  });

  it('le dossier et la sauvegarde diffèrent : aucun des deux n’est perdu, les deux sont montrés', async () => {
    writeFileSync(await pathOf(a), 'contenu de la sauvegarde');
    await backup();
    writeFileSync(await pathOf(a), 'contenu du dossier');
    await restore('restauré');
    await app.call('projectfolder.relocate', { projectId: project, folderPath: folder });
    expect(await contentOf(a)).toBe('contenu du dossier');
    const [issue] = await issues();
    expect(issue).toMatchObject({ fileId: a, kind: 'twoContents', other: expect.stringMatching(/^file:.*autre contenu/) });
    expect(readFileSync(join(folder, 'Documents', issue!.other!.slice('file:'.length)), 'utf8')).toBe('contenu de la sauvegarde');
    await app.call('projectfolder.settle', { fileId: a });
    expect(await issues()).toEqual([]);
    expect(inDocuments()).toHaveLength(2);
  });

  const erase = async () => {
    await app.call('projects.delete', { id: project, rev: (await app.call('projects.get', { id: project })).project.rev });
    return app.call('trash.purgeProject', { projectId: project, confirmName: 'École' });
  };

  it('effacement définitif : fiche, « .project-os » et documents suivis retirés ; les fichiers de la personne restent et sont comptés', async () => {
    writeFileSync(join(folder, 'plan.txt'), 'à moi');
    writeFileSync(join(folder, 'Documents', 'photo.txt'), 'à moi');
    expect((await erase()).projectFolder).toMatchObject({ message: null, others: 2 });
    expect(Object.keys(tree(folder)).sort()).toEqual(['Documents/photo.txt', 'plan.txt']);
    expect(existsSync(join(folder, '.project-os'))).toBe(false);
    await expect.poll(() => tree(join(ws, 'fichiers-mis-de-cote'))).toEqual({});
  });

  it('effacement, dossier absent : dit, puis terminé à une ouverture suivante', async () => {
    renameSync(folder, `${folder}-parti`);
    const report = (await erase()).projectFolder;
    expect(report).toMatchObject({ message: expect.stringContaining('n’ont pas été retirés') });
    renameSync(`${folder}-parti`, folder);
    await reopen();
    await expect.poll(() => tree(folder)).toEqual({});
  });

  it('effacement, dossier revenu entre deux retraits : la fiche attend, et le document part aussi', async () => {
    writeFileSync(await pathOf(a), 'modifié à la main');
    renameSync(folder, `${folder}-parti`);
    const access = projectFoldersOf(app.requireSession().db) as FolderAccess;
    const real = access.contact.bind(access);
    // Absent au premier retrait, revenu juste après.
    access.contact = async (...args: Parameters<FolderAccess['contact']>) => {
      const cause = await real(...args);
      if (cause !== null && existsSync(`${folder}-parti`)) renameSync(`${folder}-parti`, folder);
      return cause;
    };
    await erase();
    await access.finishRemovals();
    expect(tree(folder)).toEqual({});
  });

  it('élément effacé de la corbeille : son fichier quitte le dossier, les autres restent', async () => {
    const b = await addDocument('Suite', 'deux');
    await app.call('items.delete', { id: b, rev: (await app.call('items.get', { id: b })).rev });
    await app.call('trash.purge', { projectId: project, targets: [{ kind: 'item', id: b }] });
    await expect.poll(inDocuments).toEqual([basename(await pathOf(a))]);
  });
});

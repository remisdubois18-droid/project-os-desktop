/** D-485, demande C : pièces jointes et comptes rendus validés dans le dossier d'un projet. */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { addDays, localDay } from '../../src/core/domain/dates';
import { minutesFile, olderMinutesFiles } from '../../src/backend/modules/meetings/minutes-export';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { PROBE_HOOKS } from '../../src/backend/shared/folder-probe';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { zoneMarkIo } from '../../src/backend/util/zone-mark';
import { SearchService } from '../../src/backend/modules/search/service';
import { projectFoldersOf } from '../../src/backend/workspace/project-folders';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { pendingWritesOf } from '../../src/backend/workspace/pending-writes';
import { fichierGarde } from '../helpers/magasin';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'essai-dossier-projet';
const rules = { ...SHARED_FOLDER_RULES };
const platform = zoneMarkIo.platform;
let env: TestEnv;
let app: BackendApp;
let ws: string;
let folder: string;
let project: string;
let task: string;
let meeting: string;
let meetingRef: string;

const source = (name: string, text: string) => {
  const path = join(env.root, 'recu', name);
  mkdirSync(join(env.root, 'recu'), { recursive: true });
  writeFileSync(path, text);
  return path;
};
const inDir = (dir: string, at = folder) => (existsSync(join(at, dir)) ? readdirSync(join(at, dir)).sort() : []);
const pieces = () => inDir('Pièces jointes');
const minutes = () => inDir('Comptes rendus');
const cardFiles = async () => (await app.call('cardfile.list', { itemId: task })).files;
const addToCard = async (name: string, text: string) => (await app.call('cardfile.add', { itemId: task, sourcePath: source(name, text) })).files.at(-1)!;
const addToMeeting = (name: string, text: string) => app.call('meetings.addAttachment', { meetingId: meeting, sourcePath: source(name, text) });
const attachment = async (id: string) => (await app.call('meetings.get', { meetingId: meeting })).attachments.find((a) => a.id === id)!;
const state = () => app.call('projectfolder.state', { projectId: project });
const issues = () => app.call('projectfolder.issues', { projectId: project });
const move = () => app.call('projectfolder.move', { projectId: project, folderPath: folder });
const back = () => app.call('projectfolder.bringBack', { projectId: project });
const publish = async (notes: string, reason?: string) => {
  await app.call('meetings.updateNotes', { meetingId: meeting, generalNotes: notes });
  await app.call('meetings.generateMinutes', { meetingId: meeting });
  await app.call('meetings.publishMinutes', { meetingId: meeting, ...(reason ? { reason } : {}) });
};
const erase = async (id: string) => {
  await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
  await app.call('trash.purge', { projectId: project, targets: [{ kind: 'item', id }] });
};
/** Aucun fichier de pièce sous sa place ordinaire dans l'Espace de travail. */
const leftInWorkspace = (at = ws) => ['cards', 'meetings'].flatMap((d) => readdirSync(join(at, 'files'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.parentPath.includes(`${join('files', d)}`)));

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'ws');
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  SHARED_FOLDER_RULES.reachableForMs = 5;
  SHARED_FOLDER_RULES.unreachableForMs = 5;
  await app.call('workspace.create', { password: PASSWORD, rememberOnStation: true, directory: ws, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  project = (await app.call('projects.create', { name: 'École', code: 'ECO', methodKey: NOTE_METHOD_KEY })).id;
  task = (await app.call('items.create', { projectId: project, typeKey: 'action', title: 'Choisir : le lieu ?' })).id;
  const m = (await app.call('meetings.schedule', { projectId: project, title: 'Revue 1', date: '2026-10-10' })).meeting;
  meeting = m.id;
  meetingRef = m.ref;
});
afterEach(() => {
  delete COPY_HOOKS.step;
  delete PROBE_HOOKS.before;
  zoneMarkIo.platform = platform;
  Object.assign(SHARED_FOLDER_RULES, rules);
  env.cleanup();
});

describe('pièces jointes', () => {
  it('déplacées sous un nom qui dit à quoi elles appartiennent, lues, puis ramenées à l’identique', async () => {
    const card = await addToCard('plan.txt', 'plan du lieu');
    const before = card.absolutePath!;
    const joined = await addToMeeting('ordre.txt', 'ordre du jour');
    await move();
    expect(pieces()).toHaveLength(2);
    expect(pieces()).toEqual(expect.arrayContaining([expect.stringMatching(/Choisir.* le lieu.* - plan\.txt$/), `${meetingRef} Revue 1 - ordre.txt`]));
    expect(leftInWorkspace()).toEqual([]);
    const [moved] = await cardFiles();
    expect(moved).toMatchObject({ fileName: 'plan.txt', state: 'available' });
    expect(moved!.absolutePath!.startsWith(join(folder, 'Pièces jointes'))).toBe(true);
    expect(readFileSync(moved!.absolutePath!, 'utf8')).toBe('plan du lieu');
    expect((await attachment(joined.id)).file.state).toBe('available');
    expect((await app.call('backup.verifyFiles', {})) ?? null).toBeDefined();
    await back();
    expect(existsSync(join(folder, 'Pièces jointes'))).toBe(false);
    expect((await cardFiles())[0]!.absolutePath).toBe(before);
    expect(readFileSync(before, 'utf8')).toBe('plan du lieu');
  });

  it('ajoutée dans un projet qui a son dossier : posée dans le dossier, jamais sur un fichier présent ; retirée avec la pièce', async () => {
    await move();
    await addToMeeting('ordre.txt', 'un');
    const name = pieces()[0]!;
    writeFileSync(join(folder, 'Pièces jointes', name.replace('ordre', 'devis')), 'à moi');
    const devis = await addToMeeting('devis.txt', 'reçu');
    expect(pieces()).toHaveLength(3);
    expect(readFileSync(join(folder, 'Pièces jointes', name.replace('ordre', 'devis')), 'utf8')).toBe('à moi');
    expect(readFileSync((await attachment(devis.id)).absolutePath, 'utf8')).toBe('reçu');
    expect(leftInWorkspace()).toEqual([]);
    await app.call('meetings.removeAttachment', { id: devis.id });
    await vi.waitFor(() => expect(pieces()).toHaveLength(2));
    expect(readFileSync(join(folder, 'Pièces jointes', name.replace('ordre', 'devis')), 'utf8')).toBe('à moi');
  });

  it('dossier muet en pleine réunion : les notes s’enregistrent sans attendre, une pièce ajoutée attend', async () => {
    await addToMeeting('ordre.txt', 'ordre');
    const point = (await app.call('meetings.addAgendaPoint', { meetingId: meeting, title: 'Budget' })).id;
    await move();
    await app.call('meetings.get', { meetingId: meeting });
    let probes = 0;
    let answer = () => undefined as void;
    const silent = new Promise<void>((done) => (answer = done));
    PROBE_HOOKS.before = () => (probes++, silent);
    await new Promise((done) => setTimeout(done, 20));
    const detail = await app.call('meetings.updateNotes', { meetingId: meeting, generalNotes: 'dit en séance' });
    expect(detail.attachments).toMatchObject([{ file: { state: 'available' } }]);
    await app.call('meetings.savePrivateNotes', { meetingId: meeting, agendaId: null, text: 'pour moi' });
    await app.call('meetings.updateAgendaPoint', { id: point, title: 'Budget 2027' });
    await app.call('meetings.generateMinutes', { meetingId: meeting });
    expect(probes).toBe(0);
    let added = false;
    const adding = addToMeeting('devis.txt', 'devis').then(() => (added = true));
    await vi.waitFor(() => expect(probes).toBe(1));
    expect(added).toBe(false);
    answer();
    await adding;
    expect(pieces()).toHaveLength(2);
  });

  it('dossier déjà absent : relire la réunion n’attend pas un nouveau contrôle muet', async () => {
    await addToMeeting('ordre.txt', 'ordre');
    await move();
    renameSync(folder, `${folder}-parti`);
    await state();
    await new Promise((done) => setTimeout(done, 20));
    let answer = () => undefined as void;
    PROBE_HOOKS.before = () => new Promise<void>((done) => (answer = done));
    expect((await app.call('meetings.get', { meetingId: meeting })).attachments).toMatchObject([{ file: { state: 'inaccessible' } }]);
    answer();
  });

  it('effacement dans une opération annulée : l’ancien fichier mis de côté reste', async () => {
    await addToCard('plan.txt', 'plan');
    await move();
    const s = app.requireSession();
    const [aside] = s.db.all<{ path: string }>('SELECT path FROM project_folder_asides');
    const at = join(ws, ...aside!.path.split('/'));
    expect(existsSync(at)).toBe(true);
    s.beginBatch();
    projectFoldersOf(s.db)!.discard((s.db.get<{ rel: string }>('SELECT relative_path AS rel FROM card_files'))!.rel, 'x'.repeat(64));
    await new Promise((done) => setTimeout(done, 50));
    s.abortBatch();
    await new Promise((done) => setTimeout(done, 250));
    expect(existsSync(at)).toBe(true);
    expect(pieces()).toHaveLength(1);
  });

  it('un programme reste refusé sur un élément, et rien n’arrive dans le dossier', async () => {
    await move();
    await expect(app.call('cardfile.add', { itemId: task, sourcePath: source('outil.exe', 'MZ') })).rejects.toBeTruthy();
    expect(pieces()).toEqual([]);
  });

  it('dossier absent : pièce dite inaccessible, ajout refusé, rien d’écrit dans l’Espace de travail', async () => {
    const card = await addToCard('plan.txt', 'plan');
    await move();
    renameSync(folder, `${folder}-parti`);
    expect(await state()).toMatchObject({ status: 'missing' });
    expect((await cardFiles())[0]).toMatchObject({ id: card.id, state: 'inaccessible' });
    await expect(addToCard('autre.txt', 'x')).rejects.toMatchObject({ details: expect.objectContaining({ projectFolder: true }) });
    await expect(addToMeeting('autre.txt', 'x')).rejects.toMatchObject({ details: expect.objectContaining({ projectFolder: true }) });
    expect(await cardFiles()).toHaveLength(1);
    expect(leftInWorkspace()).toEqual([]);
    expect(existsSync(folder)).toBe(false);
  });

  it('dossier absent et contenu perdu dans le magasin : la pièce, dont c’est la seule copie, ne se retire pas', async () => {
    const card = await addToCard('plan.txt', 'plan');
    const joined = await addToMeeting('ordre.txt', 'ordre');
    await move();
    for (const text of ['plan', 'ordre']) rmSync(fichierGarde(app.requireSession(), createHash('sha256').update(text).digest('hex')));
    renameSync(folder, `${folder}-parti`);
    await expect(app.call('cardfile.remove', { id: card.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('meetings.removeAttachment', { id: joined.id })).rejects.toBeDefined();
    renameSync(`${folder}-parti`, folder);
    await state();
    expect((await cardFiles())[0]).toMatchObject({ id: card.id, state: 'available' });
    await app.call('cardfile.remove', { id: card.id });
    await app.call('meetings.removeAttachment', { id: joined.id });
    expect((await app.call('trash.list', { projectId: project })).map((t) => t.title).sort()).toEqual(['ordre.txt', 'plan.txt']);
  });

  it('renommée dans l’Explorateur : retrouvée ; effacée : recréée à l’identique', async () => {
    const card = await addToCard('plan.txt', 'plan');
    await move();
    const [name] = pieces() as [string];
    const at = (n: string) => join(folder, 'Pièces jointes', n);
    renameSync(at(name), at('Mon plan.txt'));
    expect(await issues()).toMatchObject([{ of: 'attachment', fileId: card.id, kind: 'missing' }]);
    await app.call('projectfolder.findFile', { fileId: card.id, filePath: at('Mon plan.txt') });
    expect(await issues()).toEqual([]);
    expect(readFileSync((await cardFiles())[0]!.absolutePath!, 'utf8')).toBe('plan');
    rmSync(at('Mon plan.txt'));
    expect(await issues()).toHaveLength(1);
    await app.call('projectfolder.recreateAttachment', { fileId: card.id });
    expect(readFileSync(at('Mon plan.txt'), 'utf8')).toBe('plan');
    await expect(app.call('projectfolder.recreateAttachment', { fileId: card.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('élément effacé pour de bon : sa pièce quitte le dossier, les autres restent', async () => {
    await addToCard('plan.txt', 'plan');
    await addToMeeting('ordre.txt', 'ordre');
    await move();
    await erase(task);
    await vi.waitFor(() => expect(pieces()).toEqual([`${meetingRef} Revue 1 - ordre.txt`]));
  });

  it('marque « venu d’Internet » : posée sur les pièces, au déplacement et à l’ajout', async () => {
    zoneMarkIo.platform = 'win32';
    await addToCard('plan.txt', 'plan');
    await move();
    await addToMeeting('ordre.txt', 'ordre');
    // Sous Windows, la marque est un flux du fichier : la liste du dossier ne la montre pas.
    const posees = pieces().filter((n) => !n.endsWith(':Zone.Identifier'));
    expect(posees).toHaveLength(2);
    for (const n of posees) expect(readFileSync(join(folder, 'Pièces jointes', `${n}:Zone.Identifier`), 'utf8')).toContain('ZoneId=3');
  });

  it('coupure pendant la copie, à chaque étape : rien n’a bougé, puis le déplacement se reprend', async () => {
    const card = await addToCard('plan.txt', 'plan');
    await addToMeeting('ordre.txt', 'ordre');
    for (let fail = 1; ; fail++) {
      let n = 0;
      COPY_HOOKS.step = () => {
        if (++n === fail) throw Object.assign(new Error('coupé'), { code: 'EIO' });
      };
      const outcome = await (fail === 1 ? move() : app.call('projectfolder.resume', { projectId: project })).then((s) => s, () => null);
      delete COPY_HOOKS.step;
      if (outcome !== null && outcome.move === null) break;
      expect(readFileSync((await cardFiles()).find((f) => f.id === card.id)!.absolutePath!, 'utf8')).toBe('plan');
      if (fail > 30) throw new Error('le déplacement n’aboutit jamais');
    }
    expect(pieces()).toHaveLength(2);
    expect(await state()).toMatchObject({ status: 'reachable', move: null });
  });

  it('sauvegarde puis restauration, avec et sans le dossier ; « Retrouver » ne recopie rien', async () => {
    await addToCard('plan.txt', 'plan');
    await addToMeeting('ordre.txt', 'ordre');
    await publish('décision');
    await move();
    await vi.waitFor(() => expect(minutes()).toHaveLength(1));
    const names = [...pieces(), ...minutes()];
    const archive = join(env.root, 'a.posbackup');
    expect((await app.call('backup.create', { destination: archive, password: PASSWORD })).projectFolders).toMatchObject([{ taken: true, missing: [] }]);
    await app.call('workspace.close', {});
    const directory = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory, password: PASSWORD });
    await app.call('workspace.open', { directory, password: PASSWORD });
    const [restored] = await cardFiles();
    expect(restored!.absolutePath!.startsWith(directory)).toBe(true);
    expect(readFileSync(restored!.absolutePath!, 'utf8')).toBe('plan');
    expect(await app.call('projectfolder.relocate', { projectId: project, folderPath: folder })).toMatchObject({ status: 'reachable', move: null });
    await vi.waitFor(async () => expect((await state()).minutesWaiting).toBe(0));
    expect([...pieces(), ...minutes()]).toEqual(names);
  });

  it('texte d’une pièce trouvé par la recherche, même dossier absent', async () => {
    await move();
    await addToMeeting('ordre.txt', 'le géomètre passera');
    renameSync(folder, `${folder}-parti`);
    const service = app.requireSession().service<SearchService>('search', (s) => new SearchService(s));
    const find = () => app.call('search.run', { query: 'géomètre' });
    await find();
    await service.filesSettled();
    expect((await find()).hits.map((h) => h.kind)).toEqual(['file']);
  });

  it('retirée pendant qu’un logiciel la tient, puis ajoutée de nouveau : le retrait en attente ne la touche pas', async () => {
    await move();
    const first = await addToCard('plan.txt', 'plan');
    const [name] = pieces() as [string];
    COPY_HOOKS.step = (step) => {
      if (step === 'remove') throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
    };
    await app.call('cardfile.remove', { id: first.id });
    await vi.waitFor(async () => expect((await state()).removalsPending).toBe(true));
    await projectFoldersOf(app.currentSession!.db)!.finishRemovals();
    delete COPY_HOOKS.step;
    rmSync(join(folder, 'Pièces jointes', name));
    await addToCard('plan.txt', 'plan');
    expect(pieces()).toEqual([name]);
    await projectFoldersOf(app.currentSession!.db)!.finishRemovals();
    expect(pieces()).toEqual([name]);
    expect((await state()).removalsPending).toBe(false);
  });

  it.each(['publish', 'verify'])('ajout coupé (%s) : rien n’en reste dans le dossier', async (at) => {
    await move();
    COPY_HOOKS.step = (step) => {
      if (step === at) throw Object.assign(new Error('coupé'), { code: 'EIO' });
    };
    await expect(addToCard('plan.txt', 'plan')).rejects.toBeTruthy();
    delete COPY_HOOKS.step;
    expect(pieces()).toEqual([]);
    expect(await state()).toMatchObject({ removalsPending: false });
  });

  it('dossier du projet rangé ailleurs pendant qu’une copie coupée attend : son nom y reste réservé', async () => {
    await move();
    const { db } = app.requireSession();
    const row = db.get<{ folder_id: string; real_folder: string }>('SELECT folder_id, real_folder FROM project_folders WHERE project_id = ?', project)!;
    const path = join(folder, 'Pièces jointes', 'plan.txt');
    const writes = pendingWritesOf(app.requireSession());
    const line = writes.begin({ kind: 'attachment', location: row.real_folder, folder, root: { ino: '1', born: '1' }, projectFolder: row.folder_id, files: [{ op: 'put', path, temp: `${path}.project-os-tmp`, sha256: 'x', mark: 'name', old: null, made: null, dirs: [] }] });
    expect(writes.namesIn(join(folder, 'Pièces jointes'))).toEqual(['plan.txt']);
    db.run('UPDATE project_folders SET folder = ? WHERE project_id = ?', `${folder}-rangé`, project);
    expect(writes.namesIn(join(`${folder}-rangé`, 'Pièces jointes'))).toEqual(['plan.txt']);
    writes.forget(line);
  });

  it('copie restée sans réponse, puis même pièce ajoutée de nouveau : seule la première copie est retirée', async () => {
    await move();
    let arret = true;
    COPY_HOOKS.step = (step) => {
      if (step === 'verify' && arret) throw Object.assign(new Error('coupé'), { code: 'EIO' });
      if (step === 'remove') throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
    };
    const writes = pendingWritesOf(app.requireSession());
    // Le dossier se tait juste après la copie : elle reste, et sa ligne aussi.
    const reachable = vi.spyOn(writes, 'reachable').mockReturnValue(false);
    await expect(addToCard('plan.txt', 'plan')).rejects.toBeTruthy();
    arret = false;
    expect(pieces()).toHaveLength(1);
    const { absolutePath } = await addToCard('plan.txt', 'plan');
    delete COPY_HOOKS.step;
    expect(pieces()).toHaveLength(2);
    reachable.mockRestore();
    await writes.settle(true);
    expect(pieces()).toEqual([basename(absolutePath!)]);
    expect((await cardFiles())[0]).toMatchObject({ state: 'available' });
  });

  it('Espace de travail fermé pendant l’ajout : la copie est retirée à l’ouverture suivante', async () => {
    await move();
    // La fermeture pose aussi la copie du projet, qui passe par la même étape : seule la pièce ferme l'Espace de travail.
    COPY_HOOKS.step = async (step, path) => {
      if (step === 'verify' && path.includes('Pièces jointes')) await app.call('workspace.close', {});
    };
    await expect(addToCard('plan.txt', 'plan')).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    delete COPY_HOOKS.step;
    expect(pieces()).toHaveLength(1);
    await app.call('workspace.open', { directory: ws });
    await vi.waitFor(() => expect(pieces()).toEqual([]));
  });

  it('ouvrir une pièce ne contacte que son dossier ; le sien absent, elle est refusée', async () => {
    await move();
    const { absolutePath } = await addToCard('plan.txt', 'plan');
    expect(projectFoldersOf(app.currentSession!.db)!.containing(absolutePath!)).toEqual({ projectId: project, folder });
    expect(await app.call('documents.prepareFileOpen', { path: absolutePath! })).toMatchObject({ activeContent: [] });
    await expect(app.call('documents.prepareFileOpen', { path: join(folder, '..', 'ailleurs.txt') })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    renameSync(folder, `${folder}-parti`);
    await state();
    await expect(app.call('documents.prepareFileOpen', { path: absolutePath! })).rejects.toMatchObject({ details: expect.objectContaining({ projectFolder: true }) });
  });

  it('extension longue : jamais coupée en celle d’un programme', async () => {
    await move();
    await addToMeeting('outil.applicationx', 'x');
    expect(pieces()).toEqual([`${meetingRef} Revue 1 - outil_applicationx.fichier`]);
  });

  it('contenu d’origine abîmé : « Le recréer » n’écrit rien', async () => {
    await move();
    const card = await addToCard('plan.txt', 'plan');
    rmSync(join(folder, 'Pièces jointes', pieces()[0]!));
    const kept = join(ws, 'files', '.contents');
    for (const f of readdirSync(kept)) {
      rmSync(join(kept, f), { force: true });
      writeFileSync(join(kept, f), 'abîmé');
    }
    await expect(app.call('projectfolder.recreateAttachment', { fileId: card.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(pieces()).toEqual([]);
  });

  it('dossier perdu : « Reprendre sans le dossier… » remet les pièces depuis leur contenu gardé', async () => {
    await addToCard('plan.txt', 'plan');
    await move();
    rmSync(folder, { recursive: true });
    await app.call('projectfolder.recover', { projectId: project });
    const [file] = await cardFiles();
    expect(file!.absolutePath!.startsWith(ws)).toBe(true);
    expect(readFileSync(file!.absolutePath!, 'utf8')).toBe('plan');
  });
});

describe('comptes rendus validés', () => {
  it('écrits à la validation, une correction ajoute un fichier ; ni brouillon ni note privée', async () => {
    await move();
    await app.call('meetings.savePrivateNotes', { meetingId: meeting, agendaId: null, text: 'SECRET PERSONNEL' });
    await app.call('meetings.updateNotes', { meetingId: meeting, generalNotes: 'brouillon' });
    await app.call('meetings.generateMinutes', { meetingId: meeting });
    await state();
    expect(minutes()).toEqual([]);
    await app.call('meetings.publishMinutes', { meetingId: meeting });
    await vi.waitFor(() => expect(minutes()).toEqual([`${meetingRef} Revue 1 - Compte rendu v1.docx`]));
    const first = readFileSync(join(folder, 'Comptes rendus', minutes()[0]!));
    await publish('décision corrigée', 'Oubli');
    await vi.waitFor(() => expect(minutes()).toHaveLength(2));
    expect(readFileSync(join(folder, 'Comptes rendus', `${meetingRef} Revue 1 - Compte rendu v1.docx`))).toEqual(first);
    for (const name of minutes()) {
      const read = docxAdapter.read(join(folder, 'Comptes rendus', name));
      expect(read.text).toContain('Compte rendu');
      expect(read.text).not.toContain('SECRET');
    }
  });

  it('identique à l’export Word du même compte rendu', async () => {
    await move();
    await publish('décision');
    await vi.waitFor(() => expect(minutes()).toHaveLength(1));
    const target = join(env.root, 'export.docx');
    await app.call('meetings.exportMinutes', { meetingId: meeting, version: 1, format: 'docx', targetPath: target });
    expect(readFileSync(join(folder, 'Comptes rendus', minutes()[0]!))).toEqual(readFileSync(target));
  });

  it('déjà validés avant le choix du dossier : déposés ; retirés au retour, sauf celui que la personne a modifié', async () => {
    await publish('un');
    await publish('deux', 'Oubli');
    await move();
    await vi.waitFor(() => expect(minutes()).toHaveLength(2));
    const [first] = minutes() as [string];
    writeFileSync(join(folder, 'Comptes rendus', first), 'annoté à la main');
    expect(await back()).toMatchObject({ status: 'workspace', move: null });
    expect(minutes()).toEqual([first]);
  });

  it('dossier absent à la validation : la validation se fait, l’écriture attend et se rattrape', async () => {
    await move();
    renameSync(folder, `${folder}-parti`);
    await publish('décision');
    expect((await app.call('meetings.get', { meetingId: meeting })).minutesVersions).toHaveLength(1);
    expect(await state()).toMatchObject({ status: 'missing', minutesWaiting: 1 });
    expect(existsSync(folder)).toBe(false);
    renameSync(`${folder}-parti`, folder);
    await state();
    await vi.waitFor(() => expect(minutes()).toHaveLength(1));
    expect((await state()).minutesWaiting).toBe(0);
  });

  it('deux validations rapprochées : les deux sont écrites, sans rouvrir la Fiche projet', async () => {
    await move();
    let second: Promise<void> | undefined;
    COPY_HOOKS.step = async (step) => {
      if (step === 'verify') await (second ??= publish('deux', 'Oubli'));
    };
    await publish('un');
    await vi.waitFor(() => expect(minutes()).toHaveLength(2));
  });

  it('copie plus ancienne du dossier retrouvée : le compte rendu qui y manque est réécrit, un renommé ne l’est pas', async () => {
    await move();
    await publish('un');
    await vi.waitFor(() => expect(minutes()).toHaveLength(1));
    const [first] = minutes() as [string];
    const old = join(env.root, 'copie', 'École');
    cpSync(folder, old, { recursive: true });
    renameSync(join(old, 'Comptes rendus', first), join(old, 'Comptes rendus', 'Le premier.docx'));
    await publish('deux', 'Oubli');
    await vi.waitFor(() => expect(minutes()).toHaveLength(2));
    rmSync(folder, { recursive: true });
    await state();
    await app.call('projectfolder.relocate', { projectId: project, folderPath: old });
    await vi.waitFor(() => expect(inDir('Comptes rendus', old)).toEqual(['Le premier.docx', first.replace('v1', 'v2')]));
  });

  it('écrit par une version précédente (tête sans projet ni jour) : reconnu, pas écrit deux fois, retiré au retour', async () => {
    await publish('un');
    const session = app.currentSession!;
    const older = olderMinutesFiles(session, (await app.call('meetings.get', { meetingId: meeting })).minutesVersions[0]!).at(-1)!;
    mkdirSync(join(folder, 'Comptes rendus'));
    const name = `${meetingRef} Revue 1 - Compte rendu v1.docx`;
    writeFileSync(join(folder, 'Comptes rendus', name), older);
    await move();
    await vi.waitFor(async () => expect((await state()).minutesWaiting).toBe(0));
    expect(minutes()).toEqual([name]);
    expect(readFileSync(join(folder, 'Comptes rendus', name))).toEqual(older);
    await back();
    expect(minutes()).toEqual([]);
  });

  it('publié la veille ou le lendemain selon le fuseau, ou daté en temps universel par une version précédente (D-1503) : reconnu', async () => {
    await publish('un');
    const session = app.currentSession!;
    const version = (await app.call('meetings.get', { meetingId: meeting })).minutesVersions[0]!;
    const written = [-1, 0, 1].map((n) => minutesFile(session, { ...version, publishedAt: addDays(localDay(version.publishedAt), n) }));
    expect(written[1]).toEqual(minutesFile(session, version));
    expect(written[0]).not.toEqual(written[1]);
    const known = olderMinutesFiles(session, version);
    expect(written.map((w) => known.some((k) => k.equals(w)))).toEqual([true, true, true]);
  });

  it('résumé d’une IA (D-1249) : écrit avec sa marque ; le même fichier d’avant la marque est reconnu, pas écrit deux fois', async () => {
    await app.call('meetings.setMinutesMode', { meetingId: meeting, mode: 'ia' });
    const draft = await app.call('meetings.generateMinutes', { meetingId: meeting });
    await app.call('meetings.saveMinutesDraft', { meetingId: meeting, rev: draft.rev, sections: [{ key: '_resume_ia', body: 'Le comité retient deux livraisons, la seconde après la recette.' }] });
    await app.call('meetings.publishMinutes', { meetingId: meeting });
    const version = (await app.call('meetings.get', { meetingId: meeting })).minutesVersions[0]!;
    const [plain, marked] = olderMinutesFiles(app.currentSession!, version);
    expect(minutesFile(app.currentSession!, version)).toEqual(marked);
    expect(plain).not.toEqual(marked);
    mkdirSync(join(folder, 'Comptes rendus'));
    const name = `${meetingRef} Revue 1 - Compte rendu v1.docx`;
    writeFileSync(join(folder, 'Comptes rendus', name), plain!);
    await move();
    await vi.waitFor(async () => expect((await state()).minutesWaiting).toBe(0));
    expect(minutes()).toEqual([name]);
    expect(readFileSync(join(folder, 'Comptes rendus', name))).toEqual(plain);
  });

  it('effacé par la personne : jamais récrit ; un fichier du même nom n’est pas remplacé', async () => {
    writeFileSync(join(folder, 'x'), '');
    mkdirSync(join(folder, 'Comptes rendus'));
    const name = `${meetingRef} Revue 1 - Compte rendu v1.docx`;
    writeFileSync(join(folder, 'Comptes rendus', name), 'à moi');
    await publish('décision');
    await move();
    await vi.waitFor(() => expect(minutes()).toHaveLength(2));
    expect(readFileSync(join(folder, 'Comptes rendus', name), 'utf8')).toBe('à moi');
    rmSync(join(folder, 'Comptes rendus', minutes().find((n) => n !== name)!));
    await app.call('workspace.close', {});
    await app.call('workspace.open', { directory: ws });
    await state();
    await projectFoldersOf(app.currentSession!.db)!.finishRemovals();
    expect(minutes()).toEqual([name]);
  });

  it('réunion puis projet effacés pour de bon : comptes rendus et pièces quittent le dossier, le reste non', async () => {
    writeFileSync(join(folder, 'à moi.txt'), 'x');
    await addToCard('plan.txt', 'plan');
    await publish('décision');
    await move();
    await vi.waitFor(() => expect(minutes()).toHaveLength(1));
    await erase(meeting);
    await vi.waitFor(() => expect(minutes()).toEqual([]));
    await app.call('projects.delete', { id: project, rev: (await app.call('projects.get', { id: project })).project.rev });
    const report = await app.call('trash.purgeProject', { projectId: project, confirmName: 'École' });
    expect(report.projectFolder).toMatchObject({ message: null, others: 1 });
    expect(readdirSync(folder)).toEqual(['à moi.txt']);
  });
});

/**
 * Sauvegarde de l'ensemble (D-485, question 6) : un contenu identique n'est écrit qu'une fois (format 2, FSE-10), les sauvegardes déjà
 * faites se restaurent, une sauvegarde coupée ne laisse rien, un dossier lent ou muet ne retient ni la sauvegarde ni l'application, et
 * une copie restaurée n'écrit jamais dans les dossiers de l'original.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createArchive, readArchiveManifest } from '../../src/backend/modules/backup/archive';
import { cleanStaleTemps, MARKER_FILE, releaseTemp, writeMarker } from '../../src/backend/modules/backup/operation';
import { runScheduleTick } from '../../src/backend/modules/backup/schedule';
import { BACKUP_FOLDER_LIMIT } from '../../src/backend/modules/projectfolder/backup';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { PROBE_HOOKS } from '../../src/backend/shared/folder-probe';
import { sharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere } from '../../src/backend/shared/runner';
import { PASSWORD, tree, twoProjects, type TwoProjects } from '../helpers/ensemble';
import { PartageMuet } from '../helpers/partage-muet';

const LIVRES = join(__dirname, '..', 'fixtures', 'espaces-livres');
const limit = BACKUP_FOLDER_LIMIT.ms;
let t: TwoProjects;
beforeEach(async () => {
  t = await twoProjects();
});
afterEach(() => {
  delete COPY_HOOKS.step;
  delete PROBE_HOOKS.before;
  sharedFolders.useProgram(launchHere);
  BACKUP_FOLDER_LIMIT.ms = limit;
  t.cleanup();
});

const backup = (name = 'copie.posbackup') => t.app.call('backup.create', { destination: join(t.dest, name), password: PASSWORD });
const manifest = (name = 'copie.posbackup') => readArchiveManifest(join(t.dest, name), { password: PASSWORD });
const restore = async (name: string, directory: string, copy = false) => {
  await t.app.call('backup.restore', { path: join(t.dest, name), directory, password: PASSWORD, ...(copy ? { copy: {} } : {}) });
  return directory;
};

describe('contenu identique écrit une seule fois', () => {
  it('gros document et pièce jointe à trois places : la sauvegarde n’a que les contenus différents, la restauration rend chaque place', { timeout: 60_000 }, async () => {
    const MIB = 1024 * 1024;
    await t.app.call('documents.importFile', { projectId: t.gym.id, typeKey: 'note', title: 'Gros', sourcePath: t.source('gros.bin', randomBytes(6 * MIB)) });
    const annex = t.source('annexe.bin', randomBytes(4 * MIB));
    for (const itemId of [t.gym.task, t.school.task]) await t.app.call('cardfile.add', { itemId, sourcePath: annex });
    const info = await backup();
    const m = await manifest();
    expect(m.formatVersion).toBe(2);
    // 6 Mio de document (copie de travail et version) et 4 Mio de pièce (deux places et le contenu gardé) : 24 Mio de fichiers, 10 écrits.
    const files = m.entries.filter((e) => e.path.startsWith('files/'));
    expect(files.reduce((n, e) => n + e.size, 0)).toBeGreaterThan(24 * MIB);
    // La base (chiffrée, donc à sa taille) grandit avec chaque table : elle se compte à part.
    const rest = m.entries.filter((e) => !e.path.startsWith('files/')).reduce((n, e) => n + e.size, 0);
    expect(info.size - rest).toBeGreaterThan(9 * MIB);
    expect(info.size - rest).toBeLessThan(11 * MIB);
    expect(info.summary.files).toBe(files.length);

    expect(await t.app.call('backup.inspect', { path: info.path, password: PASSWORD })).toMatchObject({ valid: true });
    const directory = await restore('copie.posbackup', join(t.env.workspacesDir, 'restauré'));
    const restored = tree(directory);
    for (const e of files) expect(restored[e.path], e.path).toBe(e.sha256);
    await t.app.call('workspace.open', { directory, password: PASSWORD });
    expect(await t.app.call('backup.verifyFiles')).toMatchObject({ problems: 0 });
  });

  it('contenu commun abîmé : la sauvegarde est refusée en entier, à la vérification comme à la restauration', async () => {
    const mark = 'contenu commun à deux cartes '.repeat(40);
    const annex = t.source('annexe.txt', randomBytes(64 * 1024).toString('hex') + mark);
    for (const itemId of [t.gym.task, t.school.task]) await t.app.call('cardfile.add', { itemId, sourcePath: annex });
    // Sans mot de passe (copie interne) : l'octet changé touche le contenu lui-même, pas l'enveloppe chiffrée.
    const path = join(t.dest, 'copie.zip');
    await t.app.call('backup.create', { destination: path });
    const entries = (await readArchiveManifest(path)).entries;
    const shared = entries.find((e) => e.sameAs !== undefined && e.size > 100_000)!;
    const bytes = readFileSync(path);
    const at = bytes.indexOf(Buffer.from(shared.sameAs!)) + Buffer.byteLength(shared.sameAs!) + 5000;
    bytes[at]! ^= 0xff;
    writeFileSync(path, bytes);
    await expect(t.app.call('backup.inspect', { path })).rejects.toThrow();
    const directory = join(t.env.workspacesDir, 'abîmé');
    await expect(t.app.call('backup.restore', { path, directory })).rejects.toThrow();
    expect(existsSync(directory)).toBe(false);
  });

  it('copie de sécurité d’avant une mise à jour : toujours en version 1, pour l’application précédente', async () => {
    for (const itemId of [t.gym.task, t.school.task]) await t.app.call('cardfile.add', { itemId, sourcePath: t.source('annexe.txt', 'même contenu') });
    const s = t.app.requireSession();
    const input = { db: s.db, directory: s.info.directory, appVersion: '0', createdBy: null };
    for (const [reason, version] of [['manual', 2], ['before-migration', 1]] as const) {
      const destination = join(t.dest, `${reason}.zip`);
      await createArchive({ ...input, destination, reason });
      const m = await readArchiveManifest(destination);
      expect([reason, m.formatVersion, m.entries.some((e) => e.sameAs !== undefined)]).toEqual([reason, version, version === 2]);
    }
  });

  it('pièce endommagée : remplacée depuis une sauvegarde où elle n’est qu’un renvoi', async () => {
    await backup();
    const shared = new Map((await manifest()).entries.filter((e) => e.sameAs !== undefined).map((e) => [e.path, e]));
    await t.app.call('workspace.close', {});
    for (const path of shared.keys()) rmSync(join(t.ws, ...path.split('/')), { force: true });
    await t.app.call('workspace.open', { directory: t.ws });
    const damaged = (await t.app.call('backup.filesToCheck')).filter((f) => shared.has(f.path));
    expect(damaged.length).toBeGreaterThan(0);
    for (const { path } of damaged) {
      await t.app.call('backup.replaceDamagedFile', { path, from: 'backup', source: join(t.dest, 'copie.posbackup'), password: PASSWORD });
      expect(tree(t.ws)[path]).toBe(shared.get(path)!.sha256);
    }
    expect(await t.app.call('backup.filesToCheck')).toEqual([]);
  });
});

describe('sauvegardes déjà faites', () => {
  it.each([
    ['0.9.0', 'essai-espace-090', 'essai-sauvegarde-090'],
    ['0.9.1', 'essai-espace-091', 'essai-sauvegarde-091'],
  ])('une sauvegarde de la %s se vérifie, se restaure à l’identique et comme copie', { timeout: 60_000 }, async (version, workspacePassword, password) => {
    const path = join(LIVRES, `${version}.posbackup`);
    expect((await readArchiveManifest(path, { password })).formatVersion).toBe(1);
    for (const copy of [false, true]) {
      const directory = join(t.env.workspacesDir, `livré-${copy}`);
      await t.app.call('backup.restore', { path, directory, password, ...(copy ? { copy: {} } : {}) });
      await t.app.call('workspace.open', { directory, password: workspacePassword });
      expect((await t.app.call('projects.list', {})).length).toBeGreaterThan(1);
      expect(await t.app.call('backup.verifyFiles')).toMatchObject({ problems: 0 });
    }
    if (version !== '0.9.1') return;
    // École avait son dossier : ses fichiers sont dans l'Espace de travail restauré.
    const school = (await t.app.call('projects.list', {})).find((p) => p.name === 'École')!;
    expect(await t.app.call('projectfolder.state', { projectId: school.id })).toMatchObject({ status: 'workspace', former: { taken: true, absent: [] } });
  });
});

describe('sauvegarde coupée', () => {
  const leftovers = () => readdirSync(t.dest).filter((n) => n.startsWith('.posbackup-en-cours-'));

  it('support retiré puis revenu : le reste part à la sauvegarde suivante, sans relancer l’application, et lui seul', async () => {
    // Sauvegarde d'une autre application de ce poste, en cours : jamais touchée.
    const other = join(t.dest, '.posbackup-en-cours-autre');
    mkdirSync(other);
    writeFileSync(join(other, MARKER_FILE), JSON.stringify({ pid: process.ppid, host: hostname(), startedAt: new Date().toISOString(), kind: 'sauvegarde' }));
    const unplugged = `${t.dest}-retiree`;
    COPY_HOOKS.step = () => undefined;
    const running = backup();
    running.catch(() => undefined);
    while (leftovers().length < 2) await new Promise((done) => setTimeout(done, 1));
    renameSync(t.dest, unplugged);
    await expect(running).rejects.toThrow();
    renameSync(unplugged, t.dest);
    expect(leftovers()).toHaveLength(2);
    await backup();
    expect(leftovers()).toEqual(['.posbackup-en-cours-autre']);
    expect(existsSync(join(t.dest, 'copie.posbackup'))).toBe(true);
  });

  describe('dossier marqué du numéro de ce programme', () => {
    const PREFIX = '.posbackup-en-cours-';
    const folder = (name: string) => {
      const dir = join(t.dest, `${PREFIX}${name}`);
      mkdirSync(dir);
      return dir;
    };
    const marked = (name: string, startedAt: string) =>
      writeFileSync(join(folder(name), MARKER_FILE), JSON.stringify({ pid: process.pid, host: hostname(), startedAt, kind: 'sauvegarde' }));

    it('marque d’avant le lancement (numéro repris à un programme arrêté) : retiré', () => {
      marked('ancien', new Date(Date.now() - process.uptime() * 1000 - 60_000).toISOString());
      expect(cleanStaleTemps(t.dest, PREFIX)).toEqual([join(t.dest, `${PREFIX}ancien`)]);
      expect(leftovers()).toEqual([]);
    });

    it('marque d’après le lancement ou illisible, dossier inconnu de la liste : gardé', () => {
      marked('recent', new Date().toISOString());
      marked('sans-date', 'date illisible');
      expect(cleanStaleTemps(t.dest, PREFIX)).toEqual([]);
      expect(leftovers()).toHaveLength(2);
    });

    it('opération en cours vue sous un autre nom : gardée ; finie, elle part sous son nom', () => {
      const dir = folder('travail');
      writeMarker(dir, 'sauvegarde');
      const other = `${t.dest}-autre-nom`;
      symlinkSync(t.dest, other, 'junction');
      try {
        expect(cleanStaleTemps(other, PREFIX)).toEqual([]);
        expect(cleanStaleTemps(t.dest, PREFIX)).toEqual([]);
        expect(existsSync(join(dir, MARKER_FILE))).toBe(true);
        releaseTemp(dir);
        expect(cleanStaleTemps(t.dest, PREFIX)).toEqual([dir]);
      } finally {
        rmSync(other, { force: true });
      }
    });
  });
});

describe('dossier lent ou muet', () => {
  /** Dossiers de travail des sauvegardes dans le dossier temporaire du poste. */
  const works = () => readdirSync(tmpdir()).filter((n) => n.startsWith('project-os-dossiers-'));

  it('trop lent : abandonné et nommé, la sauvegarde se fait avec le reste', async () => {
    BACKUP_FOLDER_LIMIT.ms = -1;
    const info = await backup();
    expect(info.projectFolders).toMatchObject([{ name: 'École', taken: false, message: expect.stringContaining('trop lentement'), missing: [] }]);
    expect((await manifest()).entries.filter((e) => e.path.startsWith('files/')).length).toBeGreaterThan(2);
  });

  it('serveur muet au milieu du relevé : le projet est nommé, la sauvegarde se fait, les autres écrans répondent', async () => {
    const server = new PartageMuet(t.folder);
    server.muetA = 'content';
    sharedFolders.useProgram(server.launch);
    Object.assign(SHARED_FOLDER_RULES, { chunkMs: 3_000, probeMs: 1_000 });
    SHARED_FOLDER_RULES.beforeBatchMs = 10;
    const running = t.app.invoke('backup.create', { destination: join(t.dest, 'copie.posbackup'), password: PASSWORD });
    await expect.poll(() => server.muet).toBe(true);
    const started = Date.now();
    // Même une opération en plusieurs étapes s'ouvre : la sauvegarde ne tient pas la file pendant le silence.
    const other = await t.app.invoke('batch.begin', undefined);
    if (!other.ok) throw new Error(other.error.message);
    await t.app.invoke('batch.abort', { id: (other.data as { id: string }).id });
    expect(await t.app.invoke('projects.list', {})).toMatchObject({ ok: true });
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(await running).toMatchObject({ ok: true, data: { projectFolders: [{ name: 'École', taken: false, message: expect.stringContaining('ne répond pas') }] } });
    server.retour();
  });

  it('abandonné : la sauvegarde reprend sa place, une opération d’un autre écran ne s’ouvre qu’après elle', async () => {
    const server = new PartageMuet(t.folder);
    sharedFolders.useProgram(server.launch);
    // Le contrôle répond, la lecture du premier fichier n'aboutit pas dans le temps laissé.
    PROBE_HOOKS.before = async () => void (server.delaiMs = 6_000);
    BACKUP_FOLDER_LIMIT.ms = 1_000;
    SHARED_FOLDER_RULES.beforeBatchMs = 10;
    const running = t.app.invoke('backup.create', { destination: join(t.dest, 'copie.posbackup'), password: PASSWORD });
    await expect.poll(async () => (await t.app.call('backup.progress'))?.phase, { interval: 5 }).toContain('Lecture du dossier');
    await expect.poll(async () => (await t.app.call('backup.progress'))?.phase, { interval: 5, timeout: 5_000 }).not.toContain('Lecture du dossier');
    const other = await t.app.invoke('batch.begin', undefined);
    if (!other.ok) throw new Error(other.error.message);
    // Ouverte pendant l'écriture, elle aurait emporté l'inscription de la sauvegarde au Journal en s'annulant.
    expect(existsSync(join(t.dest, 'copie.posbackup'))).toBe(true);
    await t.app.invoke('batch.abort', { id: (other.data as { id: string }).id });
    expect(await running).toMatchObject({ ok: true, data: { projectFolders: [{ name: 'École', taken: false, message: expect.stringContaining('trop lentement') }] } });
  });

  it('annulée pendant une copie muette : finie tout de suite, copies retirées', async () => {
    const before = works();
    writeFileSync(join(t.folder, 'Documents', readdirSync(join(t.folder, 'Documents'))[0]!), 'modifié dans le dossier');
    const server = new PartageMuet(t.folder);
    server.muetA = 'bring';
    sharedFolders.useProgram(server.launch);
    SHARED_FOLDER_RULES.chunkMs = 4_000;
    const running = backup();
    running.catch(() => undefined);
    await expect.poll(() => server.muet).toBe(true);
    const started = Date.now();
    await t.app.call('backup.cancel', {});
    await expect(running).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(Date.now() - started).toBeLessThan(2_000);
    server.retour();
    await expect.poll(works, { timeout: 10_000 }).toEqual(before);
    expect(readdirSync(t.dest)).toEqual([]);
  });

  it.each(['annulation', 'fermeture'] as const)('muet : l’application répond, et l’%s n’attend pas', async (how) => {
    const before = works();
    writeFileSync(join(t.folder, 'Documents', readdirSync(join(t.folder, 'Documents'))[0]!), 'modifié dans le dossier');
    let release = () => undefined as void;
    let reached = () => undefined as void;
    const silent = new Promise<void>((done) => (release = done));
    const waiting = new Promise<void>((done) => (reached = done));
    COPY_HOOKS.step = (name) => {
      if (name !== 'backup') return undefined;
      reached();
      return silent;
    };
    const running = backup();
    running.catch(() => undefined);
    await waiting;
    expect(await t.app.call('backup.progress')).toMatchObject({ phase: 'Lecture du dossier du projet « École »' });
    expect(await t.app.call('projects.list', {})).toHaveLength(2);
    const started = Date.now();
    await t.app.call(how === 'annulation' ? 'backup.cancel' : 'workspace.close', {});
    await expect(running).rejects.toMatchObject({ code: 'CANCELLED' });
    // Le dossier est toujours muet : l'opération est finie, une autre peut commencer.
    expect(Date.now() - started).toBeLessThan(2000);
    expect(await t.app.call('backup.progress')).toBeNull();
    if (how === 'annulation') {
      // Une autre sauvegarde démarre : le relevé abandonné reste abandonné.
      delete COPY_HOOKS.step;
      expect(await backup('suivante.posbackup')).toMatchObject({ projectFolders: [{ name: 'École', taken: true }] });
      rmSync(join(t.dest, 'suivante.posbackup'));
      await t.app.call('workspace.close', {});
    }
    release();
    // Le relevé abandonné s'arrête et retire ses copies de travail.
    await expect.poll(works).toEqual(before);
    expect(readdirSync(t.dest)).toEqual([]);
  });

  it('sauvegarde programmée, opération d’un autre écran ouverte pendant l’écriture puis annulée : l’inscription reste', async () => {
    await t.schedule(3);
    t.clock.t += 86_400_000;
    let done = false;
    const running = runScheduleTick(t.app).finally(() => (done = true));
    await expect.poll(() => readdirSync(t.dest).some((n) => n.startsWith('.posbackup-en-cours-')), { interval: 2, timeout: 10_000 }).toBe(true);
    const other = await t.app.invoke('batch.begin', undefined);
    if (!other.ok) throw new Error(other.error.message);
    await expect.poll(() => t.copies().length, { timeout: 10_000 }).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(done).toBe(false);
    await t.app.invoke('batch.abort', { id: (other.data as { id: string }).id });
    expect(await running).toBe('ran');
    const db = t.app.currentSession!.db;
    expect(db.get("SELECT COUNT(*) AS n FROM events WHERE action = 'backup.scheduled_created'")).toEqual({ n: 1 });
    expect(db.get('SELECT last_backup_taken AS taken FROM project_folders')).toEqual({ taken: 1 });
  });

  it('sauvegarde programmée : le dossier trop lent est passé, elle réussit et le dit', async () => {
    await t.schedule(3);
    BACKUP_FOLDER_LIMIT.ms = -1;
    expect(await t.nextDay()).toMatchObject({ lastError: null, lastFolders: [{ name: 'École', taken: false }] });
    expect(t.copies()).toHaveLength(1);
  });
});

describe('copie restaurée', () => {
  it('rattachée à aucun dossier : une heure d’utilisation ne change rien dans les dossiers de l’original', { timeout: 60_000 }, async () => {
    const { app } = t;
    const meeting = (await app.call('meetings.schedule', { projectId: t.school.id, title: 'Revue', date: '2026-10-10' })).meeting.id;
    const publish = async (notes: string, reason?: string) => {
      await app.call('meetings.updateNotes', { meetingId: meeting, generalNotes: notes });
      await app.call('meetings.generateMinutes', { meetingId: meeting });
      await app.call('meetings.publishMinutes', { meetingId: meeting, ...(reason ? { reason } : {}) });
    };
    const purge = async (id: string) => {
      await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
      await app.call('trash.purge', { projectId: t.school.id, targets: [{ kind: 'item', id }] });
    };
    await publish('Première version');
    await expect.poll(() => readdirSync(join(t.folder, 'Comptes rendus')).length).toBe(1);
    // Dans l'original, au moment de la sauvegarde : un compte rendu à écrire et des fichiers à retirer, en attente du dossier.
    renameSync(t.folder, `${t.folder}-absent`);
    await publish('Deuxième version', 'Correction');
    await purge(t.school.task);
    const partial = await backup('sans-dossier.posbackup');
    expect(partial.projectFolders).toMatchObject([{ taken: false }]);
    renameSync(`${t.folder}-absent`, t.folder);
    await expect
      .poll(async () => {
        await app.call('projectfolder.state', { projectId: t.school.id });
        return readdirSync(join(t.folder, 'Comptes rendus')).length;
      }, { timeout: 10_000 })
      .toBe(2);
    await backup();
    const root = join(t.env.root, 'entreprise');
    const state = () => ({ files: tree(root), dates: Object.keys(tree(root)).map((f) => statSync(join(root, f)).mtimeMs) });
    await app.call('workspace.close', {});
    // Le compte rendu en attente vient d'être écrit par l'original ; plus rien n'y change ensuite.
    expect(readdirSync(join(t.folder, 'Comptes rendus'))).toHaveLength(2);
    const before = state();

    for (const [name, copy] of [['sans-dossier.posbackup', true], ['copie.posbackup', true], ['copie.posbackup', false]] as const) {
      const directory = await restore(name, join(t.env.workspacesDir, `reprise-${name}-${copy}`), copy);
      await app.call('workspace.open', { directory, password: PASSWORD });
      const documents = await app.call('documents.list', { projectId: t.school.id });
      for (let minute = 0; minute < 60; minute += 5) {
        t.clock.t += 5 * 60_000;
        await app.call('projectfolder.list');
        await app.call('projectfolder.state', { projectId: t.school.id });
        await runScheduleTick(app);
      }
      await publish(`Version de ${name}`, 'Correction');
      const task = (await app.call('items.create', { projectId: t.school.id, typeKey: 'action', title: 'Nouvelle' })).id;
      await app.call('cardfile.add', { itemId: task, sourcePath: t.source('ajout.txt', 'ajouté dans la copie') });
      await app.call('documents.importFile', { projectId: t.school.id, typeKey: 'note', title: 'Ajout', sourcePath: t.source('ajout.txt', 'ajouté dans la copie') });
      await purge(task);
      expect(documents.length).toBeGreaterThan(0);
      if (name === 'copie.posbackup') await purge(documents[0]!.item.id);
      await backup(`de-${copy}-${name}`);
      await app.call('workspace.close', {});
      expect(state(), `${name}, ${copy ? 'copie' : 'identique'}`).toEqual(before);
    }
  });
});

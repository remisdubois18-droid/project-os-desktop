/**
 * Contenus gardés par l'application, chiffrés (D-500), à travers l'application : rien de lisible dans l'Espace de travail, clé changée,
 * effacement, sauvegardes, contenu abîmé, copies prêtées. Le format seul est essayé dans `magasin-chiffre.test.ts`.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs, { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readArchiveManifest } from '../../src/backend/modules/backup/archive';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { LENT_PREFIX } from '../../src/backend/util/private-dir';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fichierGarde, lire } from '../helpers/magasin';

const PW = randomUUID();
const NEW_PW = randomUUID();
const TITLE = 'Fermeture-Zorglub';
const TEXT = 'Le site de Zorglub fermera au printemps, décision encore confidentielle.';
const SHA = createHash('sha256').update(TEXT).digest('hex');

let env: TestEnv;
let app: BackendApp;
let dir: string;

const source = (name: string, text: string | Buffer) => {
  mkdirSync(join(env.root, 'recu'), { recursive: true });
  const path = join(env.root, 'recu', name);
  writeFileSync(path, text);
  return path;
};
const kept = (a = app) => fichierGarde(a.requireSession(), SHA);
const read = (a = app, sha256 = SHA) => lire(keptContentsOf(a.requireSession().db)!, { sha256 });
const store = () => readdirSync(join(dir, 'files', '.contents')).sort();
/** Projet avec une pièce jointe de réunion. */
async function project(name: string, text: string | Buffer = TEXT, a = app) {
  const id = (await a.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
  const { meeting } = await a.call('meetings.schedule', { projectId: id, title: 'Copil', date: '2026-10-12' });
  const piece = await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: source(`${TITLE}.txt`, text) });
  return { id, name, meetingId: meeting.id, piece };
}
/** La pièce disparaît de sa place, puis revient du contenu gardé. */
async function comesBack(id: string, a = app): Promise<string> {
  const [piece] = (await a.call('meetings.get', { meetingId: id })).attachments;
  rmSync(piece!.absolutePath, { force: true });
  await a.call('meetings.restoreAttachmentFile', { id: piece!.id });
  return readFileSync(piece!.absolutePath, 'utf8');
}
async function erase(p: { id: string; name: string }) {
  await app.call('projects.delete', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev });
  await app.call('trash.purgeProject', { projectId: p.id, confirmName: p.name });
}
/** Change le dernier octet, à taille égale. */
function damage(path: string) {
  const bytes = readFileSync(path);
  bytes[bytes.length - 1]! ^= 1;
  chmodSync(path, 0o644);
  writeFileSync(path, bytes);
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'espace');
  await app.call('workspace.create', { directory: dir, name: 'Espace', password: PW });
});
afterEach(() => env.cleanup());

describe('rien de lisible', () => {
  it('pièces rangées dans le dossier du projet : ni titre, ni texte, ni empreinte dans aucun fichier ni nom de l’Espace de travail', async () => {
    const p = await app.call('projects.create', { name: 'École', methodKey: 'builtin.simple' });
    const folder = join(env.root, 'entreprise', 'École');
    mkdirSync(folder, { recursive: true });
    await app.call('projectfolder.move', { projectId: p.id, folderPath: folder });
    const { meeting } = await app.call('meetings.schedule', { projectId: p.id, title: 'Copil', date: '2026-10-12' });
    const piece = await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: source(`${TITLE}.txt`, TEXT) });
    expect(piece.absolutePath.startsWith(folder)).toBe(true);
    expect(store()).toHaveLength(1);
    expect(store()[0]).toMatch(/^[0-9a-f]{64}\.project-os$/);
    expect(read()).toBe(TEXT);
    const look = () => {
      let files = 0;
      const wanted = [TITLE, TEXT, 'Zorglub', SHA, Buffer.from(SHA, 'hex').toString('base64')].map((t) => Buffer.from(t));
      wanted.push(Buffer.from(SHA, 'hex'));
      for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
        expect(e.name).not.toMatch(new RegExp(`Zorglub|${SHA}`));
        if (!e.isFile()) continue;
        files += 1;
        const bytes = readFileSync(join(e.parentPath, e.name));
        for (const [i, w] of wanted.entries()) expect(bytes.includes(w), `${e.name}, recherche ${i}`).toBe(false);
      }
      expect(files).toBeGreaterThan(3);
    };
    look();
    await app.call('workspace.close');
    look();
  });

  it('une copie prêtée est privée, hors de l’Espace de travail, et part avec le geste, même s’il échoue ; la fermeture emporte tout', async () => {
    let ctx: ModuleContext | null = null;
    const modules = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (c: ModuleContext) => ((ctx ??= c), m.createHandlers!(c)) } : m));
    app = env.makeApp({ modules, settingsDir: join(env.root, 'autre') });
    dir = join(env.workspacesDir, 'prets');
    await app.call('workspace.create', { directory: dir, name: 'Prêts', password: PW });
    const { piece } = await project('École');
    const lentDirs = () => readdirSync(tmpdir()).filter((n) => n.startsWith(LENT_PREFIX));
    const ref = { sha256: SHA, size: Buffer.byteLength(TEXT), fileName: piece.fileName };
    const seen: string[] = [];
    await ctx!.files.lend(ref, async (path) => seen.push(path, readFileSync(path, 'utf8')));
    expect(seen[1]).toBe(TEXT);
    expect(seen[0]!.startsWith(dir)).toBe(false);
    expect(existsSync(seen[0]!)).toBe(false);
    await expect(ctx!.files.lend(ref, async (path) => (seen.push(path), Promise.reject(new Error('geste coupé'))))).rejects.toThrow('geste coupé');
    expect(existsSync(seen[2]!)).toBe(false);
    const full = vi.spyOn(fs, 'mkdtempSync').mockImplementation(() => {
      throw Object.assign(new Error('plein'), { code: 'ENOSPC' });
    });
    await expect(ctx!.files.lend(ref, async () => 'lu')).rejects.toMatchObject({ code: 'STORAGE', message: expect.stringContaining('dossier temporaire') as unknown });
    full.mockRestore();
    const before = lentDirs().length;
    await app.call('workspace.close');
    expect(lentDirs().length).toBe(before - 1);
  });
});

it('mot de passe changé, clé renouvelée, clé de secours refaite : les contenus se lisent toujours, sans être réécrits', async () => {
  const p = await project('École');
  const bytes = readFileSync(kept());
  const reopen = async (password: string) => {
    await app.call('workspace.close');
    app = env.makeApp({ settingsDir: join(env.root, randomUUID()) });
    await app.call('workspace.open', { directory: dir, password });
    expect(await comesBack(p.meetingId)).toBe(TEXT);
    expect(readFileSync(kept()).equals(bytes)).toBe(true);
  };
  await app.call('workspace.setPassword', { current: PW, password: NEW_PW });
  await reopen(NEW_PW);
  await app.call('workspace.setPassword', { current: NEW_PW, password: PW, renewKey: true });
  await reopen(PW);
  for (let i = 0; i < 2; i += 1) {
    const s = await app.call('workspace.recoveryPrepare', { password: PW });
    await app.call('workspace.recoveryConfirm', { mark: s.mark });
    await reopen(PW);
  }
});

it('effacement d’un projet : ses contenus partent, ceux qu’un autre projet cite restent', async () => {
  const a = await project('École');
  const b = await project('Structure');
  const OWN = 'texte propre à l’école';
  await app.call('meetings.addAttachment', { meetingId: a.meetingId, sourcePath: source('propre.txt', OWN) });
  expect(store()).toHaveLength(2);
  await erase(a);
  expect(store()).toHaveLength(1);
  expect(existsSync(kept())).toBe(true);
  expect(await comesBack(b.meetingId)).toBe(TEXT);
  await erase(b);
  expect(store()).toEqual([]);
});

describe('sauvegardes', () => {
  const entries = async (path: string, password = PW) => (await readArchiveManifest(path, { password })).entries;

  it('le contenu est dans la sauvegarde une seule fois ; restaurée, à l’identique ou comme copie, la pièce revient', async () => {
    const p = await project('École');
    const archive = join(env.root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const same = (await entries(archive)).filter((e) => e.sha256 === SHA);
    expect(same.map((e) => e.path)).toEqual(expect.arrayContaining([`files/.contents/${SHA}`]));
    expect(same.filter((e) => e.sameAs === undefined)).toHaveLength(1);
    for (const copy of [undefined, {}]) {
      const other = env.makeApp({ settingsDir: join(env.root, randomUUID()) });
      const directory = join(env.root, 'restaure', randomUUID());
      await other.call('backup.restore', { path: archive, password: PW, directory, ...(copy ? { copy } : {}) });
      await other.call('workspace.open', { directory, password: PW });
      expect(read(other)).toBe(TEXT);
      expect(await comesBack(p.meetingId, other)).toBe(TEXT);
      // La sauvegarde d'un Espace de travail restauré est complète elle aussi.
      const again = join(env.root, `${randomUUID()}.posbackup`);
      await other.call('backup.create', { destination: again, password: PW });
      expect((await entries(again)).map((e) => e.path)).toContain(`files/.contents/${SHA}`);
    }
  });

  it('un contenu abîmé n’est jamais rendu ni sauvegardé, il est gardé, nommé, et la sauvegarde aboutit', async () => {
    const p = await project('École');
    damage(kept());
    expect(() => read()).toThrow(expect.objectContaining({ code: 'WORKSPACE_INVALID', message: 'Ce contenu est abîmé dans l’Espace de travail : il n’est pas rendu.' }));
    const archive = join(env.root, 'sauvegarde.posbackup');
    expect((await app.call('backup.create', { destination: archive, password: PW })).damagedOriginals).toEqual([`${TITLE}.txt`]);
    // Le Journal n'en garde que le nombre : un nom y survivrait à l'effacement de la pièce.
    const [event] = await app.call('history.list', { limit: 1 });
    expect(event).toMatchObject({ action: 'backup.created', data: { damagedOriginals: 1 } });
    expect(JSON.stringify(event!.data)).not.toContain(TITLE);
    expect((await entries(archive)).map((e) => e.path)).not.toContain(`files/.contents/${SHA}`);
    expect(existsSync(kept())).toBe(true);
    // Ajoutée de nouveau, la même pièce répare le contenu.
    await app.call('meetings.addAttachment', { meetingId: p.meetingId, sourcePath: source('encore.txt', TEXT) });
    expect(read()).toBe(TEXT);
    // Coupé, il est abîmé aussi, jamais dit absent.
    chmodSync(kept(), 0o644);
    writeFileSync(kept(), readFileSync(kept()).subarray(0, -20));
    expect(() => read()).toThrow(expect.objectContaining({ code: 'WORKSPACE_INVALID' }));
    expect((await app.call('backup.create', { destination: join(env.root, 'autre.posbackup'), password: PW })).damagedOriginals?.sort()).toEqual([`${TITLE}.txt`, 'encore.txt']);
  });

  it('projet rangé dans son dossier, original abîmé : la pièce vient du dossier, la sauvegarde aboutit et se restaure', async () => {
    const id = (await app.call('projects.create', { name: 'École', methodKey: 'builtin.simple' })).id;
    const folder = join(env.root, 'entreprise', 'École');
    mkdirSync(folder, { recursive: true });
    await app.call('projectfolder.move', { projectId: id, folderPath: folder });
    const { meeting } = await app.call('meetings.schedule', { projectId: id, title: 'Copil', date: '2026-10-12' });
    await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: source(`${TITLE}.txt`, TEXT) });
    damage(kept());
    const archive = join(env.root, 'sauvegarde.posbackup');
    const info = await app.call('backup.create', { destination: archive, password: PW });
    expect(info.damagedOriginals).toEqual([`${TITLE}.txt`]);
    expect(info.projectFolders).toMatchObject([{ taken: true, missing: [] }]);
    const other = env.makeApp({ settingsDir: join(env.root, randomUUID()) });
    const directory = join(env.root, 'restaure');
    await other.call('backup.restore', { path: archive, password: PW, directory });
    await other.call('workspace.open', { directory, password: PW });
    const [piece] = (await other.call('meetings.get', { meetingId: meeting.id })).attachments;
    expect(readFileSync(piece!.absolutePath, 'utf8')).toBe(TEXT);
  });

  it('un contenu d’avant, en clair et abîmé, réparé par un nouvel ajout : c’est le bon qui est sauvegardé, le clair est parti', async () => {
    const p = await project('École');
    rmSync(kept(), { force: true });
    writeFileSync(join(dir, 'files', '.contents', SHA), `${TEXT.slice(0, -1)}!`, { mode: 0o400 });
    const archive = join(env.root, 'abime.posbackup');
    expect((await app.call('backup.create', { destination: archive, password: PW })).damagedOriginals).toHaveLength(1);
    await app.call('meetings.addAttachment', { meetingId: p.meetingId, sourcePath: source('encore.txt', TEXT) });
    expect(store()).toEqual([basename(kept())]);
    const good = join(env.root, 'bon.posbackup');
    expect((await app.call('backup.create', { destination: good, password: PW })).damagedOriginals).toBeUndefined();
    expect((await entries(good)).find((e) => e.path === `files/.contents/${SHA}`)?.sha256).toBe(SHA);
  });

  it('Espace de travail fermé à tout moment de la sauvegarde : elle aboutit, contenus compris', async () => {
    const big = randomBytes(5 * 1024 * 1024);
    await project('École', big);
    const sha = createHash('sha256').update(big).digest('hex');
    for (const turns of [0, 3, 12, 40]) {
      const archive = join(env.root, `fermee-${turns}.posbackup`);
      const running = app.call('backup.create', { destination: archive, password: PW });
      for (let i = 0; i < turns; i += 1) await new Promise((r) => setImmediate(r));
      await app.call('workspace.close');
      await running;
      expect((await entries(archive)).find((e) => e.path === `files/.contents/${sha}`)?.sha256, `${turns} tours`).toBe(sha);
      await app.call('workspace.open', { directory: dir, password: PW });
    }
  });

  it('la copie faite avant un changement de version contient les contenus', async () => {
    await project('École');
    await app.call('workspace.close');
    const demo: BackendModule = { id: 'demo', migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }] };
    app = env.makeApp({ modules: [...BACKEND_MODULES, demo] });
    await app.call('workspace.open', { directory: dir, password: PW });
    const [auto] = await app.call('backup.listAutomatic');
    expect((await app.call('backup.inspect', { path: auto!.path })).reason).toBe('before-migration');
    expect(auto!.valid).toBe(true);
    const directory = join(env.root, 'avant');
    await app.call('backup.restore', { path: auto!.path, directory });
    expect(readFileSync(join(directory, 'files', '.contents', SHA), 'utf8')).toBe(TEXT);
  });
});

it('Espace de travail d’avant : un contenu en clair se lit encore, se sauvegarde, et part à l’effacement', async () => {
  const p = await project('École');
  rmSync(kept(), { force: true });
  const clear = join(dir, 'files', '.contents', SHA);
  writeFileSync(clear, TEXT, { mode: 0o400 });
  expect(await comesBack(p.meetingId)).toBe(TEXT);
  const archive = join(env.root, 'sauvegarde.posbackup');
  await app.call('backup.create', { destination: archive, password: PW });
  expect((await readArchiveManifest(archive, { password: PW })).entries.map((e) => e.path)).toContain(`files/.contents/${SHA}`);
  await erase(p);
  expect(store()).toEqual([]);
});

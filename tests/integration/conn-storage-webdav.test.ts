/** D-587 — Documents d'un dossier Nextcloud ou WebDAV, par l'API réelle du backend, contre un serveur WebDAV simulé local. */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { zoneMarkIo } from '../../src/backend/util/zone-mark';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedWebdav, type SimulatedWebdav } from '../helpers/simulated/webdav-server';

const PASSWORD = 'mot-de-passe-application';
const BASE = '/remote.php/dav/files/camille/';
let dav: SimulatedWebdav;
let env: TestEnv;
let app: BackendApp;
let secrets: MemorySecretStore;
let projectId: string;
const io = { ...zoneMarkIo };

beforeEach(async () => {
  dav = await startSimulatedWebdav({ auth: `basic:camille:${PASSWORD}` });
  for (const f of ['', 'Projets/', 'Projets/Été 100%/']) dav.folder(`${BASE}${f}`);
  dav.put(`${BASE}notes.txt`, 'notes');
  dav.put(`${BASE}Projets/a & b.txt`, 'a et b');
  secrets = new MemorySecretStore();
  env = testEnv();
  app = env.makeApp({ secrets });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  Object.assign(zoneMarkIo, io);
  env.cleanup();
  await dav.close();
});

const create = (appPassword = PASSWORD) => app.call('connectors.storageCreate', { label: 'Nuage', url: `${dav.url}${BASE.slice(0, -1)}`, username: 'camille', appPassword });
const at = (id: string) => ({ kind: 'webdav' as const, id, placeId: 'dossier' });
async function documentOf(content = 'Note de cadrage'): Promise<string> {
  const dir = join(env.root, 'sources');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'cadrage.txt'), content);
  return (await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'cadrage.txt'), title: 'Note de cadrage' })).item.id;
}
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });

describe('Dossier Nextcloud ou WebDAV', () => {
  it('se relie et se teste ; le mot de passe reste au coffre, et disparaît au retrait', async () => {
    const a = await create();
    expect(a).toMatchObject({ secret: 'ok', mine: true, url: `${dav.url}${BASE}` });
    expect(await app.call('connectors.storageTest', { id: a.id })).toMatchObject({ ok: true });
    expect(JSON.stringify(a)).not.toContain(PASSWORD);
    for (const f of filesUnder(env.root)) expect(readFileSync(f).toString('latin1').includes(PASSWORD)).toBe(false);
    await app.call('connectors.storageArchive', { id: a.id, rev: a.rev });
    expect(secrets.keys('connectors/')).toEqual([]);
    await expect(app.call('connectors.storageBrowse', at(a.id))).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });

  it('refuse une adresse non chiffrée hors du poste', async () => {
    await expect(app.call('connectors.storageCreate', { label: 'x', url: 'http://nuage.exemple.org/dav/', username: 'camille', appPassword: PASSWORD })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(secrets.keys('connectors/')).toEqual([]);
  });

  it('mot de passe refusé, puis remplacé ; redirection jamais suivie', async () => {
    const a = await create('mauvais-mot-de-passe');
    const test = await app.call('connectors.storageTest', { id: a.id });
    expect(test.ok).toBe(false);
    expect(test.error).toContain('refusé par le serveur');
    await app.call('connectors.storageSetSecret', { id: a.id, appPassword: PASSWORD });
    expect((await app.call('connectors.storageTest', { id: a.id })).ok).toBe(true);
    dav.set({ redirect: true });
    await expect(app.call('connectors.storageBrowse', at(a.id))).rejects.toThrow(/jamais suivie/);
  });

  it('parcourt les dossiers, accents et signes compris, sans sortir du dossier déclaré', async () => {
    const a = await create();
    const root = await app.call('connectors.storageBrowse', at(a.id));
    expect(root).toMatchObject({ name: 'Nuage', parentId: null });
    expect(root.entries.map((e) => [e.name, e.folder, e.size])).toEqual([['Projets', true, null], ['notes.txt', false, 5]]);
    const sub = await app.call('connectors.storageBrowse', { ...at(a.id), folderId: root.entries[0]!.id });
    expect(sub.entries.map((e) => e.name)).toEqual(['Été 100%', 'a & b.txt']);
    const deep = await app.call('connectors.storageBrowse', { ...at(a.id), folderId: sub.entries[0]!.id });
    expect(deep).toMatchObject({ name: 'Été 100%', parentId: 'Projets/', entries: [] });
    const before = dav.log.length;
    for (const folderId of ['../autre/', 'Projets/../../autre/', '/etc/']) await expect(app.call('connectors.storageBrowse', { ...at(a.id), folderId })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(dav.log).toHaveLength(before);
  });

  it('dépose après aperçu et accord, sans jamais remplacer', async () => {
    const a = await create();
    const input = { ...at(a.id), folderId: 'Projets/', projectId, documentId: await documentOf() };
    const preview = await app.call('connectors.storageDepositPreview', input);
    expect(preview).toMatchObject({ fileName: 'Note de cadrage.txt', folderName: 'Projets', nameTaken: false });
    expect(dav.log.some((l) => l.method === 'PUT')).toBe(false);
    const done = await app.call('connectors.storageDepositSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    expect(done).toMatchObject({ warning: null, traced: true });
    expect(dav.text(`${BASE}Projets/Note de cadrage.txt`)).toBe('Note de cadrage');
    expect(dav.log.find((l) => l.method === 'PUT')!.headers['if-none-match']).toBe('*');

    // Nom pris entre l'aperçu et l'envoi, puis entre la relecture et l'écriture.
    const other = { ...input, remoteName: 'Autre.txt' };
    const p2 = await app.call('connectors.storageDepositPreview', other);
    dav.set({ hooks: { PUT: () => dav.put(`${BASE}Projets/Autre.txt`, 'à garder') } });
    await expect(app.call('connectors.storageDepositSend', { ...other, fingerprint: p2.fingerprint, consent: true })).rejects.toThrow(/existe déjà/);
    expect(dav.text(`${BASE}Projets/Autre.txt`)).toBe('à garder');
    expect((await app.call('connectors.storageDepositPreview', other)).nameTaken).toBe(true);
  });

  it('projet clos : dépôt refusé avant tout échange', async () => {
    const a = await create();
    const input = { ...at(a.id), folderId: 'root', projectId, documentId: await documentOf() };
    const p = await app.call('connectors.storageDepositPreview', input);
    const { project } = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const before = dav.log.length;
    await expect(app.call('connectors.storageDepositSend', { ...input, fingerprint: p.fingerprint, consent: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(dav.log).toHaveLength(before);
  });

  it('serveur qui remplace malgré tout : dit à la personne', async () => {
    const a = await create();
    dav.set({ ignoreNoneMatch: true, hooks: { PUT: () => dav.put(`${BASE}Pris.txt`, 'ancien') } });
    const input = { ...at(a.id), folderId: 'root', projectId, documentId: await documentOf(), remoteName: 'Pris.txt' };
    const p = await app.call('connectors.storageDepositPreview', input);
    expect((await app.call('connectors.storageDepositSend', { ...input, fingerprint: p.fingerprint, consent: true })).warning).toContain('Vérifiez ce fichier');
  });

  it('dépôt coupé : issue inconnue ; place insuffisante : rien n’est parti, et l’accord resert', async () => {
    const a = await create();
    const input = { ...at(a.id), folderId: 'root', projectId, documentId: await documentOf() };
    const p = await app.call('connectors.storageDepositPreview', input);
    const send = { ...input, fingerprint: p.fingerprint, consent: true as const };
    dav.set({ failNext: { PUT: 507 } });
    await expect(app.call('connectors.storageDepositSend', send)).rejects.toThrow(/place insuffisante/);
    dav.set({ failNext: { PUT: 'reset' } });
    await expect(app.call('connectors.storageDepositSend', send)).rejects.toThrow(/a pu aboutir/);
    await expect(app.call('connectors.storageDepositSend', send)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(dav.log.filter((l) => l.method === 'PUT')).toHaveLength(2);
    expect(app.requireSession().db.all("SELECT action FROM events WHERE entity_kind = 'storage_file'")).toEqual([{ action: 'deposit_unknown' }]);
  });

  it('reprend un fichier hors de l’espace, avec la marque « venu d’Internet »', async () => {
    const a = await create();
    const marks: string[] = [];
    Object.assign(zoneMarkIo, { platform: 'win32', read: () => { throw new Error('absent'); }, write: (path: string, text: string) => void marks.push(`${path} ${text}`) });
    const targetPath = join(env.root, 'repris.txt');
    const got = await app.call('connectors.storageFetch', { ...at(a.id), itemId: 'Projets/a & b.txt', targetPath });
    expect(got).toMatchObject({ fileName: 'a & b.txt', size: 6, replaced: false });
    expect(readFileSync(targetPath, 'utf8')).toBe('a et b');
    expect(marks.some((m) => m.startsWith(`${targetPath}:Zone.Identifier`) && m.includes('ZoneId=3'))).toBe(true);
    await expect(app.call('connectors.storageFetch', { ...at(a.id), itemId: 'notes.txt', targetPath })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(targetPath, 'utf8')).toBe('a et b');
    expect(await app.call('connectors.storageFetch', { ...at(a.id), itemId: 'notes.txt', targetPath, overwrite: true })).toMatchObject({ replaced: true });
    const missing = join(env.root, 'absent.txt');
    await expect(app.call('connectors.storageFetch', { ...at(a.id), itemId: 'absent.txt', targetPath: missing })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(existsSync(missing)).toBe(false);
  });
});

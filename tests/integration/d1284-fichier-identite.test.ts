/**
 * D-1284 — `project-os-workspace.json` absent ou abîmé ne ferme plus un Espace de travail dont les données sont là : la personne peut le
 * faire refaire d'après elles. Jamais d'office, jamais sans la clé, jamais dans un dossier de restauration incomplet.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { KEY_COPY_FILE, KEY_FILE } from '../../src/backend/workspace/keys';
import { DB_FILE, LOCK_FILE, MANIFEST_FILE, MANIFEST_PARTIAL_FILE, OPERATION_MARKER_FILE } from '../../src/backend/workspace/layout';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-essai';
let env: TestEnv;
let dir: string;
let words: string[];
let original: string;
const manifest = () => join(dir, MANIFEST_FILE);
const station = (name: string): BackendApp => env.makeApp({ settingsDir: join(env.root, name) });

beforeEach(async () => {
  env = testEnv();
  dir = join(env.workspacesDir, 'dsi');
  const app = station('poste-a');
  await app.call('workspace.create', { directory: dir, name: 'Espace DSI', password: PW, rememberOnStation: true });
  const sheet = await app.call('workspace.recoveryPrepare', { password: PW });
  await app.call('workspace.recoveryConfirm', { mark: sheet.mark });
  words = sheet.words;
  await app.call('projects.create', { name: 'Projet gardé', methodKey: 'builtin.simple' });
  app.dispose();
  original = readFileSync(manifest(), 'utf8');
});
afterEach(() => env.cleanup());

const content = () => Object.fromEntries(readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()).map((f) => [f, readFileSync(join(dir, f)).toString('base64')]));
const refused = (app: BackendApp, more: Record<string, unknown> = {}) =>
  app.call('workspace.open', { directory: dir, ...more }).then(
    () => Promise.reject(new Error('ouverture acceptée')),
    (e: { code: string; message: string; details: Record<string, unknown> }) => e,
  );

const losses: [string, () => void][] = [
  ['absent', () => rmSync(manifest())],
  ['vide', () => truncateSync(manifest(), 0)],
  ['coupé', () => writeFileSync(manifest(), original.slice(0, 40))],
  ['sans rapport', () => writeFileSync(manifest(), '{"bonjour":true}')],
];

describe('fichier d’identité refait à la demande', () => {
  it.each(losses)('%s : proposé sans rien écrire, puis refait à l’identique, projets retrouvés, inscrit au Journal', async (_, lose) => {
    lose();
    const before = content();
    const app = station('poste-a');
    const e = await refused(app);
    expect(e).toMatchObject({ code: 'WORKSPACE_INVALID', details: { file: MANIFEST_FILE, restore: true, rebuild: true, directory: dir } });
    expect(e.message).toContain('peut le refaire d’après vos données');
    expect(content()).toEqual(before);

    expect(await app.call('workspace.open', { directory: dir, rebuildManifest: true })).toMatchObject({ name: 'Espace DSI' });
    expect(readFileSync(manifest(), 'utf8')).toBe(original);
    if (process.platform !== 'win32') expect(statSync(manifest()).mode & 0o777).toBe(0o600);
    expect((await app.call('projects.list', {})).map((p) => p.name)).toContain('Projet gardé');
    expect((await app.call('history.list', { limit: 20 })).map((x) => x.action)).toContain('manifest_rebuilt');
  });

  it('ouverture refusée après la réfection (documents absents de ce poste) : inscrit au Journal dès l’ouverture suivante, une seule fois', async () => {
    const app = station('poste-a');
    await app.call('workspace.open', { directory: dir });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await app.call('projects.create', { name: 'Avec documents', methodKey: NOTE_METHOD_KEY })).id;
    mkdirSync(join(env.root, 'partage'));
    await app.call('documents.setFolder', { folderPath: join(env.root, 'partage') });
    writeFileSync(join(env.root, 'note.txt'), 'texte');
    await app.call('documents.importFile', { projectId, typeKey: 'note', title: 'Note', sourcePath: join(env.root, 'note.txt') });
    app.dispose();
    rmSync(manifest());
    const other = station('poste-b');
    await refused(other, { password: PW, rebuildManifest: true });
    expect(readFileSync(manifest(), 'utf8')).toBe(original);
    const noted = async () => (await other.call('history.list', { limit: 30 })).filter((x) => x.action === 'manifest_rebuilt').length;
    for (let i = 0; i < 2; i++) {
      await other.call('workspace.open', { directory: dir, password: PW, withoutMissingDocuments: true });
      expect(await noted()).toBe(1);
      await other.call('workspace.close');
    }
  });

  it('fichier lisible : la demande ne change rien et n’inscrit rien', async () => {
    const app = station('poste-a');
    await app.call('workspace.open', { directory: dir, rebuildManifest: true });
    expect(readFileSync(manifest(), 'utf8')).toBe(original);
    expect((await app.call('history.list', { limit: 20 })).map((x) => x.action)).not.toContain('manifest_rebuilt');
  });

  it('poste sans la clé : mot de passe demandé, un mauvais refusé, rien d’écrit ; le bon refait le fichier', async () => {
    rmSync(manifest());
    const before = content();
    const app = station('poste-b');
    expect(await refused(app, { rebuildManifest: true })).toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true, wrongPassword: false } });
    expect(await refused(app, { rebuildManifest: true, password: 'pas-le-bon-mot-de-passe' })).toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongPassword: true } });
    expect(content()).toEqual(before);
    expect(existsSync(join(dir, LOCK_FILE))).toBe(false);
    await app.call('workspace.open', { directory: dir, rebuildManifest: true, password: PW });
    expect(readFileSync(manifest(), 'utf8')).toBe(original);
  });

  it('feuille de secours : elle refait aussi le fichier', async () => {
    rmSync(manifest());
    const app = station('poste-b');
    await app.call('workspace.openWithRecovery', { directory: dir, passphrase: words.join(' '), rebuildManifest: true });
    expect(readFileSync(manifest(), 'utf8')).toBe(original);
  });

  it('ouvert sur un autre poste : refusé sans rien écrire ; repris après confirmation', async () => {
    const other = station('poste-c');
    await other.call('workspace.open', { directory: dir, password: PW });
    const token = join(dir, LOCK_FILE, readdirSync(join(dir, LOCK_FILE))[0]!);
    const info = JSON.parse(readFileSync(token, 'utf8')) as { since: string };
    writeFileSync(token, JSON.stringify({ ...info, host: 'autre-poste' }));
    rmSync(manifest());
    const app = station('poste-a');
    expect(await refused(app, { rebuildManifest: true })).toMatchObject({ code: 'WORKSPACE_LOCKED' });
    expect(existsSync(manifest())).toBe(false);
    await app.call('workspace.open', { directory: dir, rebuildManifest: true, takeOverLock: { host: 'autre-poste', since: info.since } });
    expect(readFileSync(manifest(), 'utf8')).toBe(original);
    expect((await app.call('history.list', { limit: 20 })).map((x) => x.action)).toEqual(expect.arrayContaining(['manifest_rebuilt', 'lock_taken_over']));
  });
});

describe('fichier d’identité jamais refait', () => {
  it.each([OPERATION_MARKER_FILE, MANIFEST_PARTIAL_FILE])('restauration arrêtée en route (%s) : dit incomplet, refusé même à la demande', async (left) => {
    rmSync(manifest());
    writeFileSync(join(dir, left), '{}');
    for (const more of [{}, { rebuildManifest: true }]) {
      const e = await refused(station('poste-a'), more);
      expect(e).toMatchObject({ code: 'WORKSPACE_INVALID', details: { restore: true } });
      expect(e.details.rebuild).toBeUndefined();
      expect(e.message).toContain('restauration arrêtée en route');
    }
    expect(existsSync(manifest())).toBe(false);
  });

  it('données vides, en clair ou illisibles : jamais refait', async () => {
    rmSync(manifest());
    const kept = join(env.root, 'gardée');
    renameSync(join(dir, DB_FILE), kept);
    const attempts: [string, () => void][] = [
      ['vide', () => writeFileSync(join(dir, DB_FILE), '')],
      ['en clair', () => {
        rmSync(join(dir, DB_FILE));
        const plain = new SqliteDb(join(dir, DB_FILE));
        plain.exec("CREATE TABLE workspace_meta (key TEXT PRIMARY KEY, value TEXT); INSERT INTO workspace_meta VALUES ('id', 'x'), ('created_at', '2026-01-01T00:00:00.000Z')");
        plain.close();
      }],
      ['illisible', () => writeFileSync(join(dir, DB_FILE), Buffer.alloc(8192, 7))],
    ];
    for (const [what, put] of attempts) {
      put();
      if (what === 'vide') expect((await refused(station('poste-a'))).message).toContain('endommagée ou illisible');
      expect(await refused(station('poste-a'), { rebuildManifest: true }), what).toMatchObject({ code: 'WORKSPACE_INVALID', details: { restore: true } });
      expect(existsSync(manifest()), what).toBe(false);
      expect(existsSync(join(dir, LOCK_FILE)), what).toBe(false);
    }
  });

  it.each(['perdu', 'abîmé'])('fichier de clé %s aussi : la clé du poste suffit ; sans elle, refusé et dit', async (what) => {
    rmSync(manifest());
    for (const f of [KEY_FILE, KEY_COPY_FILE]) (what === 'perdu' ? rmSync : truncateSync)(join(dir, f));
    const e = await refused(station('poste-b'), { rebuildManifest: true });
    expect(e).toMatchObject({ code: 'WORKSPACE_INVALID', details: { restore: true } });
    expect(e.message).toContain(KEY_FILE);
    expect(existsSync(manifest())).toBe(false);
    await station('poste-a').call('workspace.open', { directory: dir, rebuildManifest: true });
    expect(readFileSync(manifest(), 'utf8')).toBe(original);
  });
});

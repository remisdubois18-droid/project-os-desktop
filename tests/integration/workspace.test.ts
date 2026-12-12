import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { DB_FILE, LOCK_FILE, MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('espace de travail local (UC-02)', () => {
  it('crée un espace, le ferme, puis le rouvre avec ses données après redémarrage', async () => {
    const app = env.makeApp();
    const dir = await app.call('workspace.suggestDirectory', { name: 'Espace DSI' });
    const ws = await app.call('workspace.create', { directory: dir, name: 'Espace DSI' });
    expect(ws.name).toBe('Espace DSI');
    expect(existsSync(join(dir, MANIFEST_FILE))).toBe(true);
    expect(existsSync(join(dir, DB_FILE))).toBe(true);
    expect(existsSync(join(dir, LOCK_FILE))).toBe(true);

    const project = await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const action = await app.call('items.create', {
      projectId: project.id,
      typeKey: 'action',
      title: 'Recenser les besoins',
      fields: { echeance: '2026-10-15' },
    });
    expect(action.ref).toBe('A-1');
    app.dispose();
    expect(existsSync(join(dir, LOCK_FILE))).toBe(false);

    // « Redémarrage » : nouvelle instance, mêmes réglages du poste.
    const app2 = env.makeApp();
    const reopened = await app2.reopenLast();
    expect(reopened.error).toBeNull();
    expect(reopened.info?.id).toBe(ws.id);
    const projects = await app2.call('projects.list');
    expect(projects.map((p) => p.name)).toEqual(['Refonte intranet']);
    expect(projects[0]!.methodKey).toBe('builtin.simple');
    expect(projects[0]!.methodVersion).toBe('1.7.0');
    const items = await app2.call('items.list', { projectId: project.id });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: action.id, ref: 'A-1', title: 'Recenser les besoins', state: 'a_faire' });
    expect(items[0]!.fields.echeance).toBe('2026-10-15');
    expect(items[0]!.fields.priorite).toBe('normale');
  });

  it('refuse de créer un espace dans un dossier non vide', async () => {
    const app = env.makeApp();
    const dir = join(env.root, 'occupe');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'autre.txt'), 'x');
    await expect(app.call('workspace.create', { directory: dir, name: 'X' })).rejects.toMatchObject({ code: 'WORKSPACE_EXISTS' });
    expect(app.currentInfo()).toBeNull();
  });

  it('refuse un dossier qui n’est pas un espace sans le modifier', async () => {
    const app = env.makeApp();
    const dir = join(env.root, 'pas-un-espace');
    mkdirSync(dir, { recursive: true });
    await expect(app.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(join(dir, LOCK_FILE))).toBe(false);
  });

  it('refuse une base endommagée', async () => {
    const app = env.makeApp();
    const dir = join(env.workspacesDir, 'abime');
    await app.call('workspace.create', { directory: dir, name: 'Abîmé' });
    await app.call('workspace.close');
    writeFileSync(join(dir, DB_FILE), 'ceci n’est pas une base SQLite');
    await expect(app.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(join(dir, LOCK_FILE))).toBe(false);
  });

  it('refuse un espace ouvert par une autre instance active', async () => {
    const dir = join(env.workspacesDir, 'partage');
    const a = env.makeApp();
    await a.call('workspace.create', { directory: dir, name: 'Partagé' });
    // Verrou tenu par un autre processus vivant : on simule avec le PID du processus parent.
    a.dispose();
    const nonce = randomUUID();
    mkdirSync(join(dir, LOCK_FILE));
    writeFileSync(join(dir, LOCK_FILE, `${nonce}.json`), JSON.stringify({ nonce, pid: process.ppid, host: (await import('node:os')).hostname(), since: 'x', appVersion: 'x' }));
    const b = env.makeApp();
    await expect(b.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED' });
  });

  it('reprend un verrou orphelin laissé par un arrêt brutal', async () => {
    const dir = join(env.workspacesDir, 'orphelin');
    const a = env.makeApp();
    await a.call('workspace.create', { directory: dir, name: 'Orphelin' });
    a.dispose();
    const nonce = randomUUID();
    mkdirSync(join(dir, LOCK_FILE));
    writeFileSync(join(dir, LOCK_FILE, `${nonce}.json`), JSON.stringify({ nonce, pid: 999_999_999, host: (await import('node:os')).hostname(), since: 'x', appVersion: 'x' }));
    const b = env.makeApp();
    await expect(b.call('workspace.open', { directory: dir })).resolves.toMatchObject({ name: 'Orphelin' });
  });

  it('refuse un espace créé par une version plus récente (migration inconnue)', async () => {
    const dir = join(env.workspacesDir, 'futur');
    const a = env.makeApp();
    await a.call('workspace.create', { directory: dir, name: 'Futur' });
    a.dispose();
    const db = new SqliteDb(join(dir, DB_FILE));
    db.run(`INSERT INTO _migrations (id, module, description, applied_at, app_version) VALUES ('core.9999_futur', 'core', 'x', 'x', '9.0.0')`);
    db.close();
    const b = env.makeApp();
    await expect(b.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW' });
  });

  it('mémorise les espaces récents et le profil local', async () => {
    const app = env.makeApp();
    const d1 = join(env.workspacesDir, 'un');
    const d2 = join(env.workspacesDir, 'deux');
    await app.call('workspace.create', { directory: d1, name: 'Un' });
    await app.call('workspace.create', { directory: d2, name: 'Deux' });
    const recent = await app.call('workspace.recent');
    expect(recent.map((r) => r.name)).toEqual(['Deux', 'Un']);
    expect(recent.every((r) => r.available)).toBe(true);
    const profile = await app.call('profile.update', { name: 'Camille' });
    expect(profile.name).toBe('Camille');
    await app.call('projects.create', { name: 'P', methodKey: 'builtin.blank' });
    const history = await app.call('history.list');
    expect(history[0]).toMatchObject({ actorName: 'Camille', entityKind: 'project', action: 'created' });
  });

  it('refuse les appels métier sans espace ouvert et les paramètres invalides', async () => {
    const app = env.makeApp();
    await expect(app.call('projects.list')).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    const r = await app.invoke('projects.create', { name: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('VALIDATION');
    const unknown = await app.invoke('inconnu.methode', {});
    expect(unknown.ok).toBe(false);
  });
});

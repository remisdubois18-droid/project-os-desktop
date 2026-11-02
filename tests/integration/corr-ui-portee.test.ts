/**
 * CORR-UI-PORTEE (D-114 ; UC-36, UC-42) : les préférences d'interface (`ui_preferences`, favoris et récents de T9a)
 * ne sont servies qu'au compte désigné par `account_key` ; la ligne `local` n'est servie à personne ; le point garde tout.
 * Un compte à lecture partielle n'apprend jamais l'identifiant d'un projet favori d'un autre compte.
 */
import { mkdirSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { reduceToScope } from '../../src/backend/modules/sync/reduced';
import { scopedTables } from '../../src/backend/modules/sync/scopes';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

const app = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: [...BACKEND_MODULES] });

const http = (url: string, method: string, path: string, token: string, body?: unknown) =>
  fetch(`${url}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });

const doc = (favorites: string[]) => JSON.stringify({ format: 'project-os/ui-projects', version: 1, favorites, recent: [] });

/** Équipe : Camille (administratrice, favori = Beta) et Lou (lectrice d'Alpha seulement, favori = Alpha). */
async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(root, 'point'), archive);
  // Lignes de préférences posées directement au point : Camille (Beta), Lou (Alpha), espace individuel `local` (Beta).
  const pdb = p.requireSession().db;
  const ins = (key: string, favs: string[]) => pdb.run("INSERT INTO ui_preferences (account_key, scope, data, rev, updated_at) VALUES (?, 'projects', ?, 1, '2026-01-01T00:00:00.000Z')", key, doc(favs));
  ins(camille.id, [beta]);
  ins(lou.id, [alpha]);
  ins('local', [beta]);
  const authority = new PointAuthority(p, join(root, 'point'));
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  const token = (accountId: string) => http(url, 'POST', '/v1/tokens', BOOT, { accountId }).then((r) => r.json() as Promise<{ token: string }>);
  return { a, p, pdb, url, alpha, beta, camille, lou, louToken: (await token(lou.id)).token, camilleToken: (await token(camille.id)).token };
}

async function served(s: Awaited<ReturnType<typeof setup>>, token: string, name: string): Promise<SqliteDb> {
  const res = await http(s.url, 'GET', '/v1/snapshot?reduced=1', token);
  expect(res.status).toBe(200);
  const file = join(root, `${name}.zip`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const copy = join(root, 'espaces', name);
  await s.a.call('backup.restore', { path: file, directory: copy });
  return new SqliteDb(join(copy, 'workspace.sqlite'));
}

const keys = (db: Pick<SqliteDb, 'all'> | { all<T>(sql: string, ...p: unknown[]): T[] }) => db.all<{ account_key: string }>('SELECT account_key FROM ui_preferences ORDER BY account_key').map((r) => r.account_key);

describe('CORR-UI-PORTEE : `ui_preferences` à portée `account`', () => {
  it('la table déclare la portée `account` sur `account_key`, `local` ne désignant aucun compte', () => {
    expect(scopedTables(BACKEND_MODULES).get('ui_preferences')?.scope).toEqual({ kind: 'account', column: 'account_key', noAccountValues: ['local'] });
  });

  it('état initial réduit de Lou (lecture partielle) : sa ligne seulement ; ni celle de Camille (favori Beta), ni `local`', async () => {
    const s = await setup();
    const db = await served(s, s.louToken, 'copie-lou');
    try {
      expect(keys(db)).toEqual([s.lou.id]);
      expect(JSON.stringify(db.all('SELECT data FROM ui_preferences'))).not.toContain(s.beta);
    } finally {
      db.close?.();
    }
  });

  it('état initial réduit de Camille : sa ligne seulement (jamais celle de Lou ni `local`)', async () => {
    const s = await setup();
    const db = await served(s, s.camilleToken, 'copie-camille');
    try {
      expect(keys(db)).toEqual([s.camille.id]);
    } finally {
      db.close?.();
    }
  });

  it('le point garde toutes les lignes', async () => {
    const s = await setup();
    await served(s, s.louToken, 'copie-garde');
    expect(keys(s.pdb)).toEqual([s.camille.id, s.lou.id, 'local'].sort());
  });

  it('`reduceToScope` : compte les lignes `local` (sans compte) et retire celles des autres comptes', async () => {
    const s = await setup();
    const copy = join(root, 'espaces', 'direct');
    mkdirSync(copy, { recursive: true });
    const file = join(root, 'direct.zip');
    await s.a.call('backup.create', { destination: file });
    await s.a.call('backup.restore', { path: file, directory: copy });
    const db = new SqliteDb(join(copy, 'workspace.sqlite'));
    for (const [k, f] of [[s.camille.id, s.beta], [s.lou.id, s.alpha], ['local', s.beta]] as const) db.run("INSERT OR REPLACE INTO ui_preferences (account_key, scope, data, rev, updated_at) VALUES (?, 'projects', ?, 1, '2026-01-01T00:00:00.000Z')", k, doc([f]));
    db.close?.();
    const removed = await reduceToScope(copy, BACKEND_MODULES, { accountId: s.lou.id, readableProjects: new Set([s.alpha]) }, () => null);
    const after = new SqliteDb(join(copy, 'workspace.sqlite'));
    try {
      expect(keys(after)).toEqual([s.lou.id]);
    } finally {
      after.close?.();
    }
    expect(removed.noAccount).toBe(1);
    expect(removed.tables['ui_preferences']).toBeGreaterThanOrEqual(1);
  });

  it('`ui.adoptTemplate(local)` fonctionne toujours en équipe', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Solo');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'S'), name: 'Solo' });
    const pid = (await a.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
    await a.call('ui.setPreferences', { scope: 'projects', data: { format: 'project-os/ui-projects' as const, version: 1 as const, favorites: [pid], recent: [] } });
    const status = await a.call('access.enableTeam', { confirm: true });
    expect((await a.call('ui.adoptTemplate', { from: 'local' })).scopes).toContain('projects');
    const prefs = await a.call('ui.getPreferences');
    expect(prefs.accountKey).toBe(status.currentAccount!.id);
    expect(prefs.entries.find((e) => e.scope === 'projects')).toMatchObject({ data: { favorites: [pid] } });
  });
});

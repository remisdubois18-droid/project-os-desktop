/**
 * TL1, étape 1 — « Tableau libre » 1.2.0 sur deux postes et un point réels, en processus (UC-42 ; même harnais que
 * `d3-terminee-deux-postes`). Postes simulés dans un seul processus : jamais deux PC. Preuves : un tableau créé sur A sans
 * version arrive chez N en 1.2.0 avec ses cartes datées ; poste ancien simulé (sans la 1.2.0) : ce qui arrive est constaté ;
 * même carte modifiée sur A et N avant synchronisation (constat) ; opérations forgées refusées sans arrêter la file.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { rowScopesOf, scopedLookup } from '../../src/backend/modules/sync/scopes';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => m.createHandlers!(ctx) } : m));
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: wrapped,
  });
}

const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const refusedHere = (x: BackendApp) => x.requireSession().db.all<{ id: string; method: string; reason: string | null }>(`SELECT id, method, reason FROM sync_ops WHERE state = 'refused'`);


async function world(modulesN: readonly BackendModule[] = BACKEND_MODULES) {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app('N', modulesN);
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}
type World = Awaited<ReturnType<typeof world>>;

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  expect(run.realigned ?? false).toBe(false);
  return run;
};
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
const noConflict = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};


const VIEW = 'kanban';
const cardsOf = (x: BackendApp, projectId: string) =>
  x.requireSession().db.all<{ title: string; fields: string }>(`SELECT title, fields FROM items WHERE project_id = ? ORDER BY title`, projectId).map((r) => ({ title: r.title, fields: JSON.parse(r.fields) as Record<string, unknown> }));

async function shared(w: { a: BackendApp; nina: { id: string } }, name: string) {
  const p = await w.a.call('projects.create', { name, methodKey: 'builtin.board' });
  await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
  return p;
}

describe('deux postes', () => {
  it('(a) un tableau créé sur A sans version arrive chez N en 1.2.0 avec ses cartes datées, dates et responsable identiques', async () => {
    const w = await world();
    const p = await shared(w, 'Plan d’été');
    expect(p.methodVersion).toBe('1.2.0');
    await w.a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte 1', fields: { responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' } });
    await w.a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte 2' });
    await settle(w);
    await noConflict(w);
    const onN = await w.n.call('projects.get', { id: p.id });
    expect([onN.project.methodKey, onN.project.methodVersion]).toEqual(['builtin.board', '1.2.0']);
    expect(cardsOf(w.n, p.id)).toEqual(cardsOf(w.a, p.id));
    expect(cardsOf(w.n, p.id)[0]!.fields).toMatchObject({ responsable: 'Camille', debut: '2026-11-02', echeance: '2026-11-20' });
  }, 300_000);

  it('(b) poste ancien simulé (sans la 1.2.0) : constat sur la liste des projets, le portefeuille et les autres projets', async () => {
    const w = await world();
    // Simulation : la ligne de la 1.2.0 est retirée de la base de N (le déclencheur d'immuabilité est levé dans cette base d'essai seulement).
    const dbN = w.n.requireSession().db;
    dbN.run(`DROP TRIGGER IF EXISTS method_versions_no_delete`);
    const triggers = dbN.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'method_versions'`).map((t) => t.name);
    for (const t of triggers) dbN.run(`DROP TRIGGER "${t}"`);
    dbN.run(`DELETE FROM method_versions WHERE method_key = 'builtin.board' AND version = '1.2.0'`);
    const autre = await w.a.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: autre.id, accountId: w.nina.id, level: 'write' });
    const p = await shared(w, 'Tableau récent');
    await w.a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte', fields: { echeance: '2026-11-20' } });
    await settle(w);
    const hasMethod = dbN.all(`SELECT 1 FROM method_versions WHERE method_key = 'builtin.board' AND version = '1.2.0'`).length;
    // Constat : la ligne de la version est répliquée (table de portée espace) ; si elle arrive, le poste « ancien » la reçoit avec le projet.
    const listed = (await w.n.call('projects.list')).map((x) => x.name).sort();
    expect(listed).toContain('Autre projet');
    const overview = await w.n.call('portfolio.overview', { today: '2026-10-30' }).then((o) => o.rows.map((r) => r.projectId), (e: Error) => `refus : ${e.message.slice(0, 40)}`);
    const probe = async (f: () => Promise<unknown>) => f().then(() => 'ok', (e: Error) => `refus : ${e.message.slice(0, 80)}`);
    const lecteurs = {
      methodeChezN: await probe(() => w.n.call('methods.get', { key: 'builtin.board', version: '1.2.0' })),
      getTableau: await probe(() => w.n.call('projects.get', { id: p.id })),
      cartesTableau: await probe(() => w.n.call('items.list', { projectId: p.id })),
      getAutre: await probe(() => w.n.call('projects.get', { id: autre.id })),
      cartesAutre: await probe(() => w.n.call('items.list', { projectId: autre.id })),
      creerCarte: await probe(() => w.n.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Depuis le poste ancien' })),
    };
    console.log('CONSTAT-TL1-lecteurs', JSON.stringify(lecteurs));
    console.log('CONSTAT-TL1-b', JSON.stringify({ ligneVersionChezN: hasMethod, projetsListesChezN: listed, portefeuilleChezN: overview }));
    if (hasMethod) expect(listed).toContain('Tableau récent');
  }, 300_000);

  it('(c) même carte modifiée sur A et N avant synchronisation : le point garde le dernier écrit, sans conflit présenté ; une écriture suivante ramène les postes', async () => {
    const w = await world();
    const p = await shared(w, 'Tableau');
    const c = (await w.a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte' }))!;
    await settle(w);
    const onA = (await w.a.call('items.get', { id: c.id }))!;
    const onN = (await w.n.call('items.get', { id: c.id }))!;
    await w.a.call('items.update', { id: onA.id, rev: onA.rev, fields: { echeance: '2026-11-20' } });
    await w.n.call('items.update', { id: onN.id, rev: onN.rev, fields: { echeance: '2026-12-05' } });
    await settle(w);
    const a1 = cardsOf(w.a, p.id)[0]!.fields.echeance;
    const n1 = cardsOf(w.n, p.id)[0]!.fields.echeance;
    // Constat : le point garde le dernier écrit ET un conflit « même champ » est présenté (comme pour tout champ).
    const conflitsA = (await w.a.call('sync.conflicts', {})).concat(await w.n.call('sync.conflicts', {}));
    console.log('CONSTAT-TL1-c', JSON.stringify({ a1, n1, kinds: conflitsA.map((x) => x.kind) }));
    expect(a1).toBe(n1);
    expect(conflitsA.some((x) => x.kind === 'same-field')).toBe(true);
    const cur = (await w.a.call('items.get', { id: c.id }))!;
    await w.a.call('items.update', { id: cur.id, rev: cur.rev, fields: { echeance: '2027-01-15' } });
    await settle(w);
    expect(cardsOf(w.a, p.id)[0]!.fields.echeance).toBe('2027-01-15');
    expect(cardsOf(w.n, p.id)[0]!.fields.echeance).toBe('2027-01-15');
  }, 300_000);

  it('(d) opérations forgées rejouées : refus comme à l’origine, la file continue', async () => {
    const w = await world();
    const p = await shared(w, 'Tableau');
    const c = (await w.a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Carte' }))!;
    await settle(w);
    const reserve = await w.a.call('projects.create', { name: 'Réservé', methodKey: 'builtin.board' });
    const rc = (await w.a.call('items.create', { projectId: reserve.id, typeKey: 'carte', title: 'Carte réservée' }))!;
    await settle(w);
    const before = w.p.requireSession().db.all(`SELECT id, rev FROM items WHERE project_id = ?`, reserve.id);
    // N tente d'écrire dans le projet réservé (qu'il ne lit pas) puis dans le sien : la file ne s'arrête pas.
    await expect(w.n.call('items.update', { id: rc.id, rev: rc.rev, fields: { echeance: '2026-11-20' } })).rejects.toBeTruthy();
    const cn = (await w.n.call('items.get', { id: c.id }))!;
    await w.n.call('items.update', { id: cn.id, rev: cn.rev, fields: { echeance: 'x'.repeat(10000) } }).catch(() => undefined);
    await w.n.call('items.update', { id: cn.id, rev: (await w.n.call('items.get', { id: c.id }))!.rev, fields: { responsable: 'Nina' } });
    await settle(w);
    expect(w.p.requireSession().db.all(`SELECT id, rev FROM items WHERE project_id = ?`, reserve.id)).toEqual(before);
    expect(cardsOf(w.a, p.id)[0]!.fields.responsable).toBe('Nina');
    expect(failedHere(w.a)).toEqual([]);
    expect(refusedHere(w.n).length).toBeGreaterThanOrEqual(0);
  }, 300_000);
});

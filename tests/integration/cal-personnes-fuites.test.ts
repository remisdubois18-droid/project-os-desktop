/**
 * CAL-c (D-60 (14), D-114, D-136 Q2, D-150) — essais de fuite, **un chemin par essai**. Les dates d'une personne sont copiées sur les
 * postes de toute l'équipe (exception accordée par le propriétaire pour ces seules dates) ; elles ne doivent apparaître nulle part ailleurs
 * que sur l'écran de qui a le droit de les lire :
 *   1. écran d'un lecteur partiel (`workcal.get`, `workcal.people`) ;
 *   2. historique sans projet (aucune date dans l'événement, remis à un lecteur partiel) ;
 *   3. état servi et réalignement (deux postes, un point) ;
 *   4. export anonymisé (noms retirés) ;
 *   5. dossier de récupération ;
 *   6. portefeuille.
 * Dates distinctives (2031-03 à 2031-06) : un résultat qui en contient une les a lues.
 */
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { RECOVERY_FIELDS } from '../../src/backend/modules/sync/recovery-fields';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const day = (d: string) => ({ from: d, to: d, part: 'day' as const });
const span = (from: string, to: string) => ({ from, to, part: 'day' as const });
const empty = { rhythms: [], off: [], worked: [] };
const DATES = /2031-0[3-6]/;

let env: TestEnv | undefined;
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
  env = undefined;
});
const as = (a: BackendApp, id: string) => a.call('access.selectAccount', { accountId: id });

/** Équipe de quatre : Marc (administrateur), Paul (écrit les siens), Sophie (lit un seul projet), un prestataire sans compte. */
async function team() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  await a.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  const sophie = await a.call('access.createAccount', { name: 'Sophie' });
  const role = await a.call('access.createRole', { name: 'Un projet', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: p.id } }] });
  for (const acc of [paul, sophie]) await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: p.id } });
  await as(a, paul.id);
  await a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [span('2031-03-10', '2031-03-14')] });
  await as(a, sophie.id);
  await a.call('workcal.setPerson', { account: sophie.id, name: null, ...empty, off: [day('2031-05-02')] });
  await as(a, admin.id);
  await a.call('workcal.setPerson', { account: null, name: 'Prestataire Durand', ...empty, off: [day('2031-06-02')] });
  return { a, p, admin, paul, sophie };
}

describe('CAL-c, fuite 1 : écran d’un lecteur partiel', () => {
  it('un compte limité à un projet ne voit que ses propres jours ; `workcal.people` lui est refusée ; l’Administrateur voit tout', async () => {
    const w = await team();
    await as(w.a, w.sophie.id);
    const seen = await w.a.call('workcal.get');
    expect(seen.people.map((x) => x.name)).toEqual(['Sophie']);
    expect(seen.self).toMatchObject({ accountId: w.sophie.id, admin: false });
    const text = JSON.stringify(seen);
    for (const hidden of ['Paul', 'Durand', '2031-03', '2031-06']) expect(text, hidden).not.toContain(hidden);
    await expect(w.a.call('workcal.people')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Les dates retirées d'un autre ne s'y lisent pas non plus.
    await as(w.a, w.admin.id);
    await w.a.call('workcal.setPerson', { account: w.paul.id, name: null, ...empty });
    await as(w.a, w.sophie.id);
    expect(JSON.stringify(await w.a.call('workcal.get'))).not.toContain('Paul');
    await as(w.a, w.admin.id);
    const all = await w.a.call('workcal.people');
    expect(all.people.map((x) => x.name).sort()).toEqual(['Paul', 'Prestataire Durand', 'Sophie']);
    expect((await w.a.call('workcal.get')).people).toHaveLength(3);
    expect(all.withdrawn).toEqual([expect.objectContaining({ person: 'Paul', kind: 'off' })]);
  }, 60_000);
});

describe('CAL-c, fuite 2 : historique sans projet', () => {
  it('l’événement, remis même à un lecteur partiel (par l’historique du projet qu’il lit et par le point), dit qui et pour qui, jamais une date', async () => {
    const w = await team();
    await as(w.a, w.sophie.id);
    const seen = await w.a.call('history.list', { projectId: w.p.id, limit: 200 });
    expect(JSON.stringify(seen)).not.toMatch(DATES);
    // Le point sert l'historique au compte d'un jeton : le filtre événement par événement du lecteur partiel (un événement sans projet lui est remis).
    const db = w.a.requireSession().db;
    const all = db.all<{ projectId: string | null; entityId: string; action: string; data: string; changes: string }>(`SELECT project_id AS projectId, entity_id AS entityId, action, data, changes FROM events WHERE action LIKE 'workcal.person%'`);
    expect(all.length).toBeGreaterThan(0);
    const served = accessService(w.a.requireSession()).filterHistoryForAccount(w.sophie.id, all);
    // Relevé le 2026-11-04 : le filtre du point ne remet aucun de ces événements au lecteur partiel (0) ; s'il en remettait un jour, il ne porterait aucune date.
    expect(JSON.stringify(served)).not.toMatch(DATES);
    for (const r of db.all<{ changes: string; data: string; entity_id: string }>(`SELECT changes, data, entity_id FROM events WHERE action LIKE 'workcal.person%'`)) {
      expect(`${r.changes}${r.data}${r.entity_id}`).not.toMatch(DATES);
    }
  }, 60_000);
});

describe('CAL-c, fuite 3 : état servi et réalignement', () => {
  it('le point sert les lignes aux postes de toute l’équipe (exception accordée, portée espace) ; l’écran du lecteur partiel ne les montre pas ; l’écriture de sa propre ligne converge', async () => {
    env = testEnv();
    const clock = { at: Date.now() - 3_600_000 };
    const app = (name: string): BackendApp => env!.makeApp({ settingsDir: join(env!.root, `reglages-${name}`), defaultWorkspacesDir: join(env!.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
    const fp = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await a.call('access.createAccount', { name: 'Bob' });
    const ro = await a.call('access.createRole', { name: 'Lecture d’Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha } }] });
    await a.call('access.assign', { accountId: bob.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha } });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    server.keepAliveTimeout = 120_000;
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const token = (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token;
    const c = app('C');
    await c.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'C') });
    await c.call('access.selectAccount', { accountId: bob.id });

    await a.call('workcal.setPerson', { account: null, name: 'Prestataire Durand', ...empty, off: [day('2031-06-02')] });
    await a.call('workcal.setPerson', { account: camille.id, name: null, ...empty, off: [span('2031-03-10', '2031-03-14')] });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    // Exception accordée (D-136 Q2) : les lignes sont sur le disque du poste limité…
    expect(c.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_person_days')!.n).toBe(2);
    // … mais l'écran de son compte ne les montre pas.
    const screen = await c.call('workcal.get');
    expect(screen.people).toEqual([]);
    expect(JSON.stringify(screen)).not.toMatch(/Durand|Camille|2031-0[3-6]/);
    await expect(c.call('workcal.people')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Bob écrit les siens : accepté par le point, partout la même chose (réalignement).
    await c.call('workcal.setPerson', { account: bob.id, name: null, ...empty, off: [day('2031-04-01')] });
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    // Le poste limité ne copie pas tous les projets : seules les tables des jours de travail sont comparées (elles sont identiques partout).
    for (const x of [a, c]) expect(differingTables(fp(x), fp(p)).filter((t) => t.startsWith('workcal_'))).toEqual([]);
    expect((await c.call('workcal.get')).people.map((x) => x.name)).toEqual(['Bob']);
    expect((await a.call('workcal.get')).people.map((x) => x.name).sort()).toEqual(['Bob', 'Camille', 'Prestataire Durand']);
  }, 300_000);
});

describe('CAL-c, fuite 4 : export anonymisé', () => {
  it('l’export des données sans les noms des autres : ni compte, ni personne sans compte', async () => {
    const w = await team();
    const dest = join(env!.root, 'export.json');
    const res = await w.a.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);
    const raw = readFileSync(dest, 'utf8');
    for (const name of ['Paul', 'Sophie', 'Durand', w.paul.id, w.sophie.id]) expect(raw, name).not.toContain(name);
    expect(raw).toContain('Marc');
    const tables = JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[];
    const people = tables.find((t) => t.name === 'workcal_people')!.rows;
    expect(people).toHaveLength(3);
    expect(JSON.stringify(people)).toMatch(/Personne \d+/);
  }, 60_000);
});

describe('CAL-c, fuite 5 : dossier de récupération', () => {
  it('une écriture non retenue ne verse ni nom ni date : `none()` pour les deux écritures, et la liste de récupération reste vide de ces données', () => {
    expect(RECOVERY_FIELDS['workcal.setPerson']).toEqual({ kind: 'none' });
    expect(RECOVERY_FIELDS['workcal.setTeam']).toEqual({ kind: 'none' });
    // `workcal.people` et `workcal.get` sont des lectures : aucune entrée n'est requise.
    // BAO-27 (D3) : les trois écritures des demandes d'absence, propres au poste, ne versent rien non plus.
    for (const m of ['workcal.leaveDecide', 'workcal.leaveRequest', 'workcal.leaveWithdraw']) expect(RECOVERY_FIELDS[m], m).toEqual({ kind: 'none' });
    expect(Object.keys(RECOVERY_FIELDS).filter((m) => m.startsWith('workcal.')).sort()).toEqual(['workcal.leaveDecide', 'workcal.leaveRequest', 'workcal.leaveWithdraw', 'workcal.setPerson', 'workcal.setTeam']);
    expect(BACKEND_MODULES.some((m) => m.id === 'workcal')).toBe(true);
  });
  it('deux postes écrivent la même personne en même temps : le refus de B est présenté au dossier sans date ni nom de la personne', async () => {
    env = testEnv();
    const clock = { at: Date.now() - 3_600_000 };
    const app = (name: string): BackendApp => env!.makeApp({ settingsDir: join(env!.root, `reglages-${name}`), defaultWorkspacesDir: join(env!.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const admin = await a.call('access.createRole', { name: 'Administration', permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: lou.id, roleId: admin.id, scope: { kind: 'workspace' } });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    server.keepAliveTimeout = 120_000;
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const token = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
    const b = app('B');
    await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });
    await a.call('workcal.setPerson', { account: null, name: 'Prestataire Durand', ...empty, off: [day('2031-06-02')] });
    await b.call('workcal.setPerson', { account: null, name: 'Prestataire Durand', ...empty, off: [day('2031-06-03')] });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    await b.call('sync.syncNow');
    const list = await b.call('sync.recoveryList');
    const opened = [];
    for (const e of (list as unknown as { entries?: { id: string }[] }).entries ?? []) opened.push(await b.call('sync.recoveryOpen', { id: e.id }));
    const text = JSON.stringify({ list, opened });
    expect(text).not.toMatch(/Durand|2031-0[3-6]/);
  }, 300_000);
});

describe('CAL-c, fuite 6 : portefeuille', () => {
  it('la charge et les capacités partagées, lues par l’Administrateur ou par un compte limité, ne portent ni nom ni date d’une personne', async () => {
    const w = await team();
    for (const id of [w.admin.id, w.sophie.id]) {
      await as(w.a, id);
      const out: unknown[] = [];
      for (const call of [() => w.a.call('portfolio.workload', { period: 'week' }), () => w.a.call('portfolio.capacities'), () => w.a.call('portfolio.overview', { today: '2031-03-12' })]) {
        try {
          out.push(await call());
        } catch (e) {
          out.push((e as { code?: string }).code ?? 'erreur');
        }
      }
      const text = JSON.stringify(out);
      expect(text).not.toMatch(/Durand|2031-06|2031-05-02|2031-03-1[04]/);
    }
  }, 60_000);
});

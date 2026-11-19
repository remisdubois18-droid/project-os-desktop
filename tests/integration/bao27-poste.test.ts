/**
 * BAO-27 étape 1 (D-259, « Sans motif, sur un poste ») — **rien de la demande ne part du poste**. Montage réel : un poste inscrit à un point,
 * un second poste qui rejoint. Après une demande, un retrait, un refus et une validation : aucune opération `workcal.leave*` au journal de
 * synchronisation ; la table des demandes est vide dans l'état initial chargé par le point, dans les états servis (complet et réduit) et dans
 * un espace rejoint ; la seule opération captée est l'ordinaire `workcal.setPerson` de l'absence inscrite, identique à une saisie directe.
 * Dates écrites en dur ; l'horloge des postes est injectée.
 */
import { mkdtempSync, readFileSync, unlinkSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { stationDataOf } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { recordParamsWithLeave } from '../../src/core/domain/leave';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const TABLE = 'workcal_leave_requests';
const LEAVE_METHODS = ['workcal.leaveDecide', 'workcal.leaveRequest', 'workcal.leaveWithdraw', 'workcal.leaves'];
/** Dates que seules des demandes portent (jamais inscrites) : elles ne doivent exister nulle part hors du poste. */
const BEFORE_POINT = '2031-07-07';
const WITHDRAWN = '2031-08-11';
const REFUSED = '2031-09-15';
/** Date de la demande validée puis inscrite : elle, et elle seule, voyage (par `workcal.setPerson`). */
const APPROVED = '2031-10-20';
const span = (d: string, part: 'day' | 'am' | 'pm' = 'day') => ({ from: d, to: d, part });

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

const clock = { at: Date.now() - 3_600_000 };
const app = (name: string): BackendApp =>
  env!.makeApp({ settingsDir: join(env!.root, `reglages-${name}`), defaultWorkspacesDir: join(env!.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
const as = (a: BackendApp, id: string) => a.call('access.selectAccount', { accountId: id });
const count = (a: BackendApp) => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${TABLE}`)!.n;

/** Une base lue en lecture seule : lignes de la table des demandes et présence, en octets, des dates que seules des demandes portent. */
function inspect(dbPath: string): { rows: number; dates: string[] } {
  const db = new SqliteDb(dbPath, { readOnly: true });
  let rows = -1;
  try {
    rows = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${TABLE}`)?.n ?? -1;
  } finally {
    db.close();
  }
  const bytes = readFileSync(dbPath);
  return { rows, dates: [BEFORE_POINT, WITHDRAWN, REFUSED].filter((d) => bytes.includes(Buffer.from(d))) };
}

async function chain() {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const a = app('Marc');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const marie = await a.call('access.createAccount', { name: 'Marie' });
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  const zoe = await a.call('access.createAccount', { name: 'Zoé' });
  const admin = await a.call('access.createRole', { name: 'Administration', permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] });
  const ro = await a.call('access.createRole', { name: 'Lecture d’Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha } }] });
  await a.call('access.assign', { accountId: paul.id, roleId: admin.id, scope: { kind: 'workspace' } });
  for (const acc of [marie, zoe]) await a.call('access.assign', { accountId: acc.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha } });
  // Une demande existe déjà sur le poste avant que le point ne charge l'état initial.
  await as(a, marie.id);
  await a.call('workcal.leaveRequest', span(BEFORE_POINT));
  await as(a, marc.id);
  expect(count(a)).toBe(1);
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
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: marc.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const joinAs = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name);
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(env!.root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return x;
  };
  return { a, p, marc, marie, paul, zoe, joinAs };
}

async function servedTo(accountId: string, name: string, reduced: boolean) {
  const served = await authority!.snapshot({ accountId, accountName: name, active: true }, reduced ? { reduced: true } : {});
  const dir = join(mkdtempSync(join(env!.root, 'servi-')), 'espace');
  try {
    await env!.makeApp({ settingsDir: join(env!.root, `reglages-servi-${name}-${reduced ? 'r' : 'c'}`), defaultWorkspacesDir: join(env!.root, 'espaces') }).call('backup.restore', { path: served.file, directory: dir });
  } finally {
    unlinkSync(served.file);
  }
  return inspect(workspacePaths(dir).db);
}

describe('BAO-27 étape 1 : déclarations', () => {
  it('la table est propre au poste, jamais répliquée ni de portée déclarée ; chaque méthode nouvelle est déclarée non captée par son nom exact', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'workcal')!;
    expect(mod.replication?.stationTables).toEqual([TABLE]);
    expect([...(mod.replication?.uncapturedMethods ?? [])].sort()).toEqual(LEAVE_METHODS);
    expect(mod.replication?.replicatedTables).not.toContain(TABLE);
    expect(mod.replication?.unservedTables).not.toContain(TABLE);
    expect(Object.keys(mod.tableScopes ?? {})).not.toContain(TABLE);
    expect(stationDataOf(BACKEND_MODULES).tables).toContain(TABLE);
    // Les écritures des jours de travail restent captées : aucun motif large ne les couvre.
    for (const m of mod.replication?.uncapturedMethods ?? []) expect(m).not.toContain('*');
    expect(mod.replication?.uncapturedMethods).not.toContain('workcal.setPerson');
    expect(mod.replication?.uncapturedMethods).not.toContain('workcal.setTeam');
  });
});

describe('BAO-27 étape 1 : rien de la demande ne part du poste', () => {
  it('demande, retrait, refus, validation : aucune opération `workcal.leave*` ; table vide au point, dans les états servis et dans un espace rejoint ; seule l’absence inscrite voyage, par `workcal.setPerson`', async () => {
    const s = await chain();
    const { a } = s;
    // État initial chargé par le point : la demande d'avant n'y est pas (ni ligne, ni octets).
    expect(inspect(s.p.requireSession().db.path)).toEqual({ rows: 0, dates: [] });

    // Marie demande puis retire ; demande, Marc (Administrateur, compte du jeton de ce poste) refuse ; demande, Marc valide.
    await as(a, s.marie.id);
    let mine = (await a.call('workcal.leaveRequest', span(WITHDRAWN))).requests;
    const toWithdraw = mine.find((r) => r.from === WITHDRAWN)!;
    await a.call('workcal.leaveWithdraw', { id: toWithdraw.id, rev: toWithdraw.rev });
    await a.call('workcal.leaveRequest', span(REFUSED, 'am'));
    mine = (await a.call('workcal.leaveRequest', span(APPROVED, 'pm'))).requests;
    await as(a, s.marc.id);
    const seen = (await a.call('workcal.leaves')).requests;
    const refused = seen.find((r) => r.from === REFUSED)!;
    const approved = seen.find((r) => r.from === APPROVED)!;
    await a.call('workcal.leaveDecide', { id: refused.id, rev: refused.rev, decision: 'refuse' });
    const after = (await a.call('workcal.leaveDecide', { id: approved.id, rev: approved.rev, decision: 'approve' })).requests;
    expect(after.find((r) => r.id === approved.id)).toMatchObject({ status: 'approved', recorded: false });
    // Jusqu'ici, rien n'a été capté : ni opération, ni événement.
    const db = a.requireSession().db;
    const ops = () => db.all<{ method: string; params: string | null }>('SELECT method, params FROM sync_ops ORDER BY local_seq');
    expect(ops().filter((o) => o.method.startsWith('workcal.'))).toEqual([]);
    const eventsBefore = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

    // Second temps : l'Administrateur inscrit l'absence validée par l'écrivain d'aujourd'hui, après relecture de l'état.
    const state = await a.call('workcal.get');
    const params = recordParamsWithLeave(s.marie.id, state.people.find((x) => x.account === s.marie.id) ?? null, span(APPROVED, 'pm'));
    await a.call('workcal.setPerson', params);
    expect((await a.call('workcal.leaves')).requests.find((r) => r.id === approved.id)).toMatchObject({ status: 'approved', recorded: true });

    const workcalOps = ops().filter((o) => o.method.startsWith('workcal.'));
    expect(workcalOps.map((o) => o.method)).toEqual(['workcal.setPerson']);
    // Identique à une saisie directe : les paramètres ordinaires, sans rien qui dise « demande » ou « validation ».
    expect(JSON.parse(workcalOps[0]!.params!)).toEqual({ account: s.marie.id, name: null, rhythms: [], off: [span(APPROVED, 'pm')], worked: [] });
    expect(ops().some((o) => /leave/i.test(o.method) || /leave|approved|pending|refus/i.test(o.params ?? ''))).toBe(false);
    // Un seul événement de plus : l'ordinaire `workcal.person_set`, sans date ; aucun événement de demande, de retrait, de refus ni de validation.
    const events = db.all<{ action: string; entity_kind: string; changes: string; data: string }>('SELECT action, entity_kind, changes, data FROM events ORDER BY seq');
    expect(events.length).toBe(eventsBefore + 1);
    expect(events.at(-1)).toMatchObject({ action: 'workcal.person_set', entity_kind: 'workcal_person', changes: '[]' });
    expect(events.at(-1)!.data).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(JSON.stringify(events)).not.toMatch(/leave|demande d.absence/i);
    expect(count(a)).toBe(4);

    // Le point reçoit l'absence inscrite, et rien de la demande.
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    const pointDb = s.p.requireSession().db;
    expect(pointDb.all<{ from_day: string; part: string }>(`SELECT from_day, part FROM workcal_person_days WHERE removed_at IS NULL`)).toEqual([{ from_day: APPROVED, part: 'pm' }]);
    expect(count(s.p)).toBe(0);

    // États servis par le point (complet et réduit, compte entier et compte limité) : table vide, aucune date de demande.
    expect(await servedTo(s.paul.id, 'Paul', false)).toEqual({ rows: 0, dates: [] });
    expect(await servedTo(s.paul.id, 'Paul', true)).toEqual({ rows: 0, dates: [] });
    expect(await servedTo(s.zoe.id, 'Zoé', true)).toEqual({ rows: 0, dates: [] });

    // Espace rejoint : l'absence inscrite est là, aucune demande ; la lecture des demandes y est vide, même pour l'Administrateur.
    const b = await s.joinAs('B', s.paul.id);
    expect(inspect(b.requireSession().db.path)).toEqual({ rows: 0, dates: [] });
    expect((await b.call('workcal.leaves')).requests).toEqual([]);
    expect((await b.call('workcal.get')).people.find((x) => x.account === s.marie.id)?.off).toEqual([span(APPROVED, 'pm')]);
    // Vue d'un autre poste, l'absence validée ne se distingue pas d'une absence saisie.
    expect(JSON.stringify(b.requireSession().db.all(`SELECT * FROM workcal_person_days`))).not.toMatch(/leave|approved/);
    // Le poste d'origine garde ses quatre demandes.
    expect(count(a)).toBe(4);
  }, 300_000);
});

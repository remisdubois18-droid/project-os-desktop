/**
 * Mandat D-288, tranche jalons-suites (suite de j4a, relance 1, et de j4b, R1) : le relevé d'une absence (titulaire, délégataires prévus)
 * est **calculé au poste d'origine** et ajouté aux paramètres journalisés de `phases.assignRole` (clé `absenceRecord` de
 * `JOURNAL_ADDABLE_KEYS`) ; jamais pris de l'appelant, jamais recalculé au point ni au rejeu reçu. Chaîne réelle « poste → point →
 * poste », en processus (forme de `mandat-j4a-deux-postes.test.ts`). Deux postes Windows : hors V1 (D-289 Q4) ; preuve d'intégration.
 * - déclarée sans relevé envoyé : l'opération journalisée porte le relevé calculé ;
 * - Suppléant changé sur l'autre poste avant la réception, dans les deux ordres : relevé d'origine (Luc) partout, tables identiques ;
 * - opération d'avant cette tranche (relevé dans `absence`) : toujours rejouée telle quelle.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;
const POINT = 'pt_arbitrage';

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

/** Horloge des postes ; le point a la sienne, décalée (une trace écrite d'après l'horloge du point y différerait). */
const clock = { at: Date.now(), point: Date.now() };
function app(name: string): BackendApp {
  const own = name === 'Point' ? () => new Date(clock.point) : () => new Date(clock.at);
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: own });
}

function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.jalons_suites_deux_postes',
    version: '1.0.0',
    name: 'Aménagement (relevé à l’origine)',
    formatVersion: 2,
    projectRoles: [
      { key: 'resp_budget', label: 'Responsable du budget' },
      { key: 'suppleant', label: 'Suppléant' },
    ],
    phases: d.phases.map((p, i) =>
      i === 0 ? { ...p, points: [{ id: POINT, label: 'Arbitrage budgétaire', level: 'info', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] }] } : p,
    ),
  } as MethodDefinition;
}

const today = () => toIsoDate(new Date(clock.at));

async function chain(opts: { bAs?: 'lou' | 'nina' } = {}) {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  clock.point = clock.at;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: methode() });
  const gamma = (await a.call('projects.create', { name: 'Square des Tilleuls', methodKey: 'user.jalons_suites_deux_postes', methodVersion: '1.0.0' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Luc Petit' });
  const marie = await a.call('access.createAccount', { name: 'Marie Martin' });
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  const valideurs = await a.call('access.createRole', { name: 'Valideurs', fromPreset: 'valideur' });
  for (const x of [lou, marie, nina]) {
    await a.call('access.assign', { accountId: x.id, roleId: rw.id, scope: { kind: 'workspace' } });
    await a.call('access.assign', { accountId: x.id, roleId: valideurs.id, scope: { kind: 'workspace' } });
  }
  await a.call('phases.assignRole', { projectId: gamma, roleKey: 'resp_budget', person: 'Marie Martin', accountId: marie.id });
  await a.call('phases.assignRole', { projectId: gamma, roleKey: 'suppleant', person: 'Luc Petit', accountId: lou.id });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  // Poste B : Lou (« Suppléant ») par défaut ; Nina (aucun rôle du projet) quand B déclare une absence (le délégataire ne la déclare pas, C7).
  const bAccount = opts.bAs === 'nina' ? nina : lou;
  const token = (await a.call('sync.issueAccountToken', { accountId: bAccount.id, bootstrapToken: BOOT })).token;
  const b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: bAccount.id });
  return { a, b, p, gamma, camille, lou, marie };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
}
const rolesText = (x: BackendApp, id: string) => x.requireSession().db.get<{ r: string | null }>('SELECT role_assignments AS r FROM projects WHERE id = ?', id)?.r ?? null;
const absences = async (x: BackendApp, id: string): Promise<Json[]> => ((await x.call('phases.overview', { projectId: id })) as Json).roles.find((r: Json) => r.key === 'resp_budget').absences ?? [];
/** Relevé que l'écran du poste d'origine montre et envoie : il voyage avec l'opération (relance 1, C1 à C3). */
const releve = (s: { marie: { id: string }; lou: { id: string } }, suppleant: { person: string | null; accountId: string | null } = { person: 'Luc Petit', accountId: s.lou.id }) => ({
  holder: { person: 'Marie Martin', accountId: s.marie.id },
  delegates: [{ roleKey: 'suppleant', label: 'Suppléant', ...suppleant }],
});
const declare = (x: BackendApp, id: string, absence: unknown) => x.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence } as never) as Promise<Json>;
const journaled = (x: BackendApp): Json[] =>
  x.requireSession().db.all<{ params: string }>(`SELECT params FROM sync_ops WHERE method = 'phases.assignRole'`).map((r) => JSON.parse(r.params) as Json).filter((p) => p.absence && 'from' in p.absence);

describe('jalons-suites — relevé de l’absence calculé à l’origine, porté par l’opération', () => {
  it('déclarée sans relevé envoyé : l’opération journalisée porte le relevé calculé ; le point et B l’écrivent tel quel', async () => {
    const s = await chain();
    const period = { from: addDays(today(), 1), to: addDays(today(), 5) };
    await declare(s.a, s.gamma, period);
    const ops = journaled(s.a);
    expect(ops).toHaveLength(1);
    // Paramètres de l'appel repris à l'identique ; seule la clé du relevé est ajoutée.
    expect(ops[0]!.absence).toEqual(period);
    expect(ops[0]!.absenceRecord).toEqual(releve(s));
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const z of [s.p, s.a, s.b]) expect((await absences(z, s.gamma))[0]).toMatchObject({ ...period, ...releve(s) });
  });

  for (const order of ['A-puis-B', 'B-puis-A'] as const) {
    it(`Suppléant changé sur B avant la réception (${order}) : relevé d’origine (Luc) partout, jamais recalculé au rejeu`, async () => {
      const s = await chain();
      await declare(s.a, s.gamma, { from: addDays(today(), 1), to: addDays(today(), 5) });
      await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Paul Durand' });
      const [x, y] = order === 'A-puis-B' ? [s.a, s.b] : [s.b, s.a];
      expect(await x.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
      expect(await y.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
      await x.call('sync.syncNow');
      identical(s.p, s.a, s.b);
      expect(new Set([s.p, s.a, s.b].map((z) => rolesText(z, s.gamma))).size).toBe(1);
      for (const z of [s.p, s.a, s.b]) {
        const list = await absences(z, s.gamma);
        expect(list).toHaveLength(1);
        expect(list[0]!.delegates).toEqual([{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: s.lou.id }]);
      }
    });
  }

  it('absence déclarée sur B (sans relevé envoyé) pendant que A change le Suppléant : relevé de B partout', async () => {
    const s = await chain({ bAs: 'nina' });
    await declare(s.b, s.gamma, { from: addDays(today(), 2), to: addDays(today(), 6) });
    expect(journaled(s.b)[0]!.absenceRecord).toEqual(releve(s));
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Paul Durand' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const z of [s.p, s.a, s.b]) expect((await absences(z, s.gamma))[0]!.delegates).toEqual([{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: s.lou.id }]);
  });

  it('forme d’avant (relevé envoyé dans `absence`) : acceptée, journalisée avec le relevé calculé, la même partout', async () => {
    const s = await chain();
    const period = { from: addDays(today(), 1), to: addDays(today(), 3) };
    await declare(s.a, s.gamma, { ...period, ...releve(s) });
    expect(journaled(s.a)[0]!.absenceRecord).toEqual(releve(s));
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
  });

  it('titulaire faux dans `absenceRecord`, délégataires justes, sur le poste A inscrit : CONFLICT, rien d’écrit, aucune ligne ajoutée à `sync_ops`', async () => {
    const s = await chain();
    const db = s.a.requireSession().db;
    const state = () => ({
      ops: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')!.n,
      events: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', s.gamma)!.n,
      roles: rolesText(s.a, s.gamma),
    });
    // Le poste journalise bien : une écriture ordinaire ajoute une ligne (l'attente ci-dessous n'est pas vraie d'office).
    const start = state().ops;
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Luc Petit', accountId: s.lou.id });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Luc Petit', accountId: null });
    expect(state().ops).toBeGreaterThan(start);
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Luc Petit', accountId: s.lou.id });
    const before = state();
    const faux = { holder: { person: 'Paul Durand', accountId: null }, delegates: releve(s).delegates };
    await expect(
      s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', absence: { from: addDays(today(), 1), to: addDays(today(), 3) }, absenceRecord: faux } as never),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(state()).toEqual(before);
    expect(await absences(s.a, s.gamma)).toEqual([]);
  });

  it('opération sans titulaire ni délégataires (mal formée) : refusée au point, rien d’écrit au point ni sur B', async () => {
    const s = await chain();
    await declare(s.a, s.gamma, { from: addDays(today(), 1), to: addDays(today(), 4) });
    const db = s.a.requireSession().db;
    const row = db.get<{ id: string; params: string }>(`SELECT id, params FROM sync_ops WHERE method = 'phases.assignRole' AND params LIKE '%absenceRecord%'`)!;
    const { absenceRecord: _r, ...bare } = JSON.parse(row.params) as Json;
    db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify(bare), row.id);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    // Le message du point n'est jamais gardé au poste (`sync/recovery.ts`) : le refus seul est vérifiable ici.
    await s.b.call('sync.syncNow');
    expect(await absences(s.p, s.gamma)).toEqual([]);
    expect(await absences(s.b, s.gamma)).toEqual([]);
  });

  for (const order of ['A-puis-B', 'B-puis-A'] as const) {
    it(`opération d’avant cette tranche (j4a : relevé dans \`absence\`, sans \`absenceRecord\`) rejouée telle quelle, Suppléant changé sur B (${order})`, async () => {
      const s = await chain();
      const period = { from: addDays(today(), 1), to: addDays(today(), 4) };
      await declare(s.a, s.gamma, { ...period, ...releve(s) });
      // Journal ramené à la forme qu'écrivait j4a : relevé dans `absence`, aucune clé `absenceRecord`.
      const db = s.a.requireSession().db;
      const row = db.get<{ id: string; params: string }>(`SELECT id, params FROM sync_ops WHERE method = 'phases.assignRole' AND params LIKE '%absenceRecord%'`)!;
      const { absenceRecord: _r, ...j4a } = JSON.parse(row.params) as Json;
      expect(j4a.absence).toEqual({ ...period, ...releve(s) });
      db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify(j4a), row.id);
      expect(journaled(s.a)[0]!.absenceRecord).toBeUndefined();
      await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Paul Durand' });
      const [x, y] = order === 'A-puis-B' ? [s.a, s.b] : [s.b, s.a];
      expect(await x.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
      expect(await y.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
      await x.call('sync.syncNow');
      identical(s.p, s.a, s.b);
      expect(new Set([s.p, s.a, s.b].map((z) => rolesText(z, s.gamma))).size).toBe(1);
      for (const z of [s.p, s.a, s.b]) {
        const list = await absences(z, s.gamma);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ ...period, holder: { person: 'Marie Martin', accountId: s.marie.id }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: s.lou.id }] });
      }
    });
  }
});

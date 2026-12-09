/**
 * Mandat D-288, tranche j4a (S04-b ; D-297, D-289 Q4) : l'absence datée du titulaire voyage avec `projects` (opération
 * `phases.assignRole`). Chaîne réelle « poste → point → poste », en processus (forme de `sync-roles-conflits.test.ts`) : poste A
 * (Camille, chef de projet), poste B (Lou, compte qui tient « Suppléant »), point sur l'archive de A. Deux postes Windows restent hors
 * V1 (D-289 Q4) : preuve d'intégration seulement.
 * - absence enregistrée sur A : connue de B, même vue partout, même identifiant, tables répliquées identiques ;
 * - retrait sur B : marqué partout ;
 * - deux postes qui écrivent l'absence du même rôle : conflit présenté sur le poste refusé (clé `absences.<rôle>`), arbitré ;
 * - décision du point par délégation sur B pendant l'absence : la trace la cite, identique au point (heure de l'opération d'origine,
 *   jamais l'horloge du point).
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
    key: 'user.j4a_deux_postes',
    version: '1.0.0',
    name: 'Aménagement (deux postes)',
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
  const gamma = (await a.call('projects.create', { name: 'Square des Tilleuls', methodKey: 'user.j4a_deux_postes', methodVersion: '1.0.0' })).id;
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
const absent = (x: BackendApp, id: string, absence: unknown) => x.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence } as never) as Promise<Json>;

describe('j4a — absence répliquée, deux postes et un point', () => {
  it('absence enregistrée sur A : connue de B, même vue et même texte partout ; retrait sur B marqué partout', async () => {
    const s = await chain();
    const from = addDays(today(), -2);
    const to = addDays(today(), 5);
    const v = await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', accountId: s.marie.id, absence: { from, to, ...releve(s) } } as never);
    const id = ((v as Json).roles as Json[]).find((r) => r.key === 'resp_budget')!.absences[0].id as string;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    expect(new Set([s.p, s.a, s.b].map((x) => rolesText(x, s.gamma))).size).toBe(1);
    const onB = await absences(s.b, s.gamma);
    expect(onB).toEqual(await absences(s.a, s.gamma));
    expect(onB[0]).toMatchObject({ id, from, to, state: 'current', holder: { person: 'Marie Martin', accountId: s.marie.id }, delegates: [{ person: 'Luc Petit', accountId: s.lou.id }] });
    // Retrait sur B (Lou, droit d'écrire) : marqué partout, rien d'effacé.
    clock.at += 60_000;
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', accountId: s.marie.id, absence: { withdraw: id } } as never);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    for (const x of [s.a, s.b]) expect((await absences(x, s.gamma))[0]).toMatchObject({ id, state: 'withdrawn', withdrawnAt: new Date(clock.at).toISOString() });
  });

  it('deux absences différentes du même rôle, écrites sur deux postes : aucune gêne, les deux partout, même texte', async () => {
    const s = await chain({ bAs: 'nina' });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', accountId: s.marie.id, absence: { from: addDays(today(), 1), to: addDays(today(), 10), ...releve(s) } } as never);
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', accountId: s.marie.id, absence: { from: addDays(today(), 20), to: addDays(today(), 22), ...releve(s) } } as never);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    identical(s.p, s.a, s.b);
    expect(new Set([s.p, s.a, s.b].map((x) => rolesText(x, s.gamma))).size).toBe(1);
    for (const x of [s.a, s.b]) expect((await absences(x, s.gamma)).map((a) => a.from)).toEqual([addDays(today(), 1), addDays(today(), 20)]);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  it('les mêmes dates déclarées sur deux postes (C2) : deux absences d’identifiants tirés à l’origine, les mêmes partout, aucun conflit', async () => {
    const s = await chain({ bAs: 'nina' });
    const period = { from: addDays(today(), 3), to: addDays(today(), 8) };
    // A déclare puis retire ; B déclare les mêmes dates sans avoir rien reçu.
    const v = await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...period, ...releve(s) } } as never);
    const first = ((v as Json).roles as Json[]).find((r) => r.key === 'resp_budget')!.absences[0].id as string;
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', absence: { withdraw: first } } as never);
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', absence: { ...period, ...releve(s) } } as never);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 2 });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    const onA = await absences(s.a, s.gamma);
    expect(onA.map((a) => a.state).sort()).toEqual(['upcoming', 'withdrawn']);
    expect(await absences(s.b, s.gamma)).toEqual(onA);
    expect(await absences(s.p, s.gamma)).toEqual(onA);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
  });

  for (const order of ['A-puis-B', 'B-puis-A'] as const) {
    it(`absence déclarée sur A pendant que B change le titulaire (C1, ${order}) : la même absence partout, sans effet pour Paul, jamais perdue`, async () => {
      const s = await chain();
      await absent(s.a, s.gamma, { from: addDays(today(), 1), to: addDays(today(), 5), ...releve(s) });
      await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Paul Durand' });
      const [x, y] = order === 'A-puis-B' ? [s.a, s.b] : [s.b, s.a];
      expect(await x.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
      expect(await y.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
      await x.call('sync.syncNow');
      identical(s.p, s.a, s.b);
      for (const z of [s.p, s.a, s.b]) {
        const list = await absences(z, s.gamma);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ holder: { person: 'Marie Martin' }, state: 'stale' });
      }
    });

    it(`absence déclarée sur A pendant que B change le Suppléant (C3, ${order}) : délégataire relevé à l’origine (Luc) partout`, async () => {
      const s = await chain();
      await absent(s.a, s.gamma, { from: addDays(today(), 1), to: addDays(today(), 5), ...releve(s) });
      await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Paul Durand' });
      const [x, y] = order === 'A-puis-B' ? [s.a, s.b] : [s.b, s.a];
      expect(await x.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
      expect(await y.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
      await x.call('sync.syncNow');
      identical(s.p, s.a, s.b);
      const ref = await absences(s.p, s.gamma);
      expect(ref[0]!.delegates).toEqual([{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: s.lou.id }]);
      for (const z of [s.a, s.b]) expect(await absences(z, s.gamma)).toEqual(ref);
    });
  }

  it('la même absence retirée sur deux postes : conflit présenté sur le poste refusé, arbitré ; la marque retenue au point partout', async () => {
    const s = await chain();
    const v = await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', accountId: s.marie.id, absence: { from: addDays(today(), 3), to: addDays(today(), 8), ...releve(s) } } as never);
    const id = ((v as Json).roles as Json[]).find((r) => r.key === 'resp_budget')!.absences[0].id as string;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    clock.at += 60_000;
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', absence: { withdraw: id } } as never);
    clock.at += 60_000;
    const kept = new Date(clock.at).toISOString();
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'resp_budget', person: 'Marie Martin', absence: { withdraw: id } } as never);
    // B envoie le premier : le point retient son retrait ; celui de A, concurrent sur la même absence, est refusé et présenté sur A.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    identical(s.p, s.a, s.b);
    for (const x of [s.a, s.b]) expect((await absences(x, s.gamma))[0]).toMatchObject({ id, state: 'withdrawn', withdrawnAt: kept });
    const conflicts = (await s.a.call('sync.conflicts')) as Json[];
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.fields.map((f: Json) => f.key)).toEqual([`absences.resp_budget.${id}`]);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    expect(conflicts[0]!.choices).toContain('acknowledge');
    expect(await s.a.call('sync.resolveConflict', { id: conflicts[0]!.id, choice: 'acknowledge' })).toMatchObject({ state: 'resolved' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    identical(s.p, s.a, s.b);
  });

  it('décision du point par délégation sur B pendant l’absence : trace citée, identique au point malgré son horloge décalée', async () => {
    const s = await chain();
    // Sans `accountId` : l'appel d'une absence n'écrit que l'absence, le compte associé au rôle est gardé.
    await absent(s.a, s.gamma, { from: addDays(today(), -1), to: addDays(today(), 1), ...releve(s) });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    const point = ((await s.b.call('phases.overview', { projectId: s.gamma })) as Json).points.find((x: Json) => x.key === POINT);
    expect(point.approval).toMatchObject({ canDecide: true, as: 'delegate', holderAbsence: { holder: 'Marie Martin', delegates: [{ person: 'Luc Petit' }] } });
    // Le point vit quatre jours plus tard : hors de l'absence d'après sa propre horloge.
    clock.point = clock.at + 4 * 86_400_000;
    const rev = (await s.b.call('projects.get', { id: s.gamma })).project.rev;
    await s.b.call('phases.decide', { projectId: s.gamma, rev, phaseKey: phasesMethod.phases[0]!.key, pointKey: POINT, kind: 'approved', comment: 'Marie absente, arbitrage urgent' });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) {
      const row = x.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'milestone_decided' ORDER BY seq DESC LIMIT 1`)!;
      const data = JSON.parse(row.data) as Json;
      expect(data.summary).toContain('décidé par délégation (rôle « Suppléant ») à la place de Marie Martin');
      expect(data.summary).toContain(`pendant l’absence de Marie Martin du `);
      expect(data.reservedApproval.holderAbsence).toMatchObject({ from: addDays(today(), -1), to: addDays(today(), 1) });
    }
  });
});

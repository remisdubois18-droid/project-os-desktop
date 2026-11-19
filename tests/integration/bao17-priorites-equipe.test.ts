/**
 * BAO-17 (D-259), étape 2 — priorités en équipe (UC-42 en contrainte) : `portfolio_criteria` (portée espace) et
 * `portfolio_scores` (portée projet) répliquées. Chaîne réelle « poste → point → poste » (applications backend réelles,
 * `PointAuthority` et serveur HTTP en boucle locale), forme de `sync-capacites-equipe.test.ts` :
 * - critère et notes écrits sur A, lus sur B après synchronisation ; note modifiée sur B, lue sur A ; critère mis de
 *   côté sur A, hors du score sur B ; trois espaces identiques (empreintes des tables répliquées) ;
 * - copie réduite (compte qui ne lit qu'Alpha) : notes de Beta absentes de l'état initial et du tirage ; critères
 *   (portée espace) présents ;
 * - opérations captées : identifiant du critère créé par l'application et imposé au rejeu.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { differingTables, replicatedFingerprints, replicatedTablesOf } from '../../src/backend/modules/sync/concordance';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: WS },
  { grant: { kind: 'nature', nature: 'write' }, scope: WS },
] as const;
const RO = [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }] as const;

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

/** Horloge avancée d'une seconde après chaque comparaison (même raison que `sync-capacites-equipe.test.ts`). */
const clock = { at: Date.now() };
const app = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
  clock.at += 1000;
}
const scoresOf = (x: BackendApp) => x.requireSession().db.all<{ project_id: string; score: number; updated_by: string }>('SELECT project_id, score, updated_by FROM portfolio_scores ORDER BY project_id');

async function chain() {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  // Note posée avant le passage en équipe : dans l'état initial (copie réduite : jamais celle de Beta).
  const avant = await a.call('portfolio.saveCriterion', { name: 'Urgence', weight: 2, direction: 'higher_better', position: 0 });
  await a.call('portfolio.setScore', { projectId: beta, criterionId: avant.id, score: 4 });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  const ro = await a.call('access.createRole', { name: 'Lecture', permissions: [...RO] });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: WS });
  await a.call('access.assign', { accountId: bob.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha } });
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
  const joinAs = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name);
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return x;
  };
  const b = await joinAs('B', lou.id);
  return { a, b, p, alpha, beta, bob, avant, joinAs };
}

describe('BAO-17 — priorités en équipe (deux postes et un point)', () => {
  it('note écrite sur un poste, lue sur l’autre ; critère mis de côté suivi ; copie réduite sans les notes d’un projet non lu', async () => {
    const s = await chain();
    // Concordance : les deux tables sont comparées entre postes et point (sinon « identiques » ne les couvrirait pas).
    expect(replicatedTablesOf(s.a.modules)).toEqual(expect.arrayContaining(['portfolio_criteria', 'portfolio_scores']));
    identical(s.p, s.a, s.b);
    expect(scoresOf(s.b)).toEqual([{ project_id: s.beta, score: 4, updated_by: 'Camille' }]);

    // A : critère créé (identifiant imposé au rejeu) et deux notes.
    const valeur = await s.a.call('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 1 });
    await s.a.call('portfolio.setScore', { projectId: s.alpha, criterionId: valeur.id, score: 5 });
    await s.a.call('portfolio.setScore', { projectId: s.beta, criterionId: valeur.id, score: 2 });
    await s.a.call('portfolio.setScore', { projectId: s.alpha, criterionId: s.avant.id, score: 3 });
    const ops = s.a.requireSession().db.all<{ method: string; created_ids: string; state: string }>(`SELECT method, created_ids, state FROM sync_ops WHERE method LIKE 'portfolio.%' ORDER BY local_seq`);
    expect(ops.map((o) => [o.method, JSON.parse(o.created_ids), o.state])).toEqual([
      ['portfolio.saveCriterion', [valeur.id], 'pending'],
      ['portfolio.setScore', [], 'pending'],
      ['portfolio.setScore', [], 'pending'],
      ['portfolio.setScore', [], 'pending'],
    ]);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 4, refused: 0 });
    identical(s.p, s.a);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 4, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    // Lu sur B : Alpha (Valeur 5, Urgence 3) = (3×1 + 2×0,5) / 5 × 100 = 80 ; Beta (2, 4) = (3×0,25 + 2×0,75) / 5 × 100 = 45.
    const onB = await s.b.call('portfolio.priorities', {});
    expect(onB.rows.map((r) => [r.name, r.score, r.rank])).toEqual([
      ['Alpha', 80, 1],
      ['Beta', 45, 2],
    ]);

    // B (Lou) modifie une note ; A la lit.
    await s.b.call('portfolio.setScore', { projectId: s.beta, criterionId: valeur.id, score: 5 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    // Beta (Valeur 5, Urgence 4) = (3×1 + 2×0,75) / 5 × 100 = 90 : devant Alpha (80).
    expect((await s.a.call('portfolio.priorities', {})).rows.find((r) => r.name === 'Beta')).toMatchObject({ score: 90, rank: 1 });

    // A met « Urgence » de côté : hors du score sur B.
    await s.a.call('portfolio.archiveCriterion', { id: s.avant.id, archived: true });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    expect((await s.b.call('portfolio.priorities', {})).rows.map((r) => [r.name, r.score, r.rank, r.tied])).toEqual([
      ['Alpha', 100, 1, true],
      ['Beta', 100, 1, true],
    ]);

    // Copie réduite : Bob ne lit qu'Alpha. Ni la note de Beta de l'état initial, ni celles du tirage ; critères présents.
    const c = await s.joinAs('C', s.bob.id);
    const db = c.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_scores WHERE project_id <> ?', s.alpha)!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_scores WHERE project_id = ?', s.alpha)!.n).toBe(2);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_criteria')!.n).toBe(2);
    await s.a.call('portfolio.setScore', { projectId: s.beta, criterionId: valeur.id, score: 1 });
    await s.a.call('portfolio.setScore', { projectId: s.alpha, criterionId: valeur.id, score: 4 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_scores WHERE project_id <> ?', s.alpha)!.n).toBe(0);
    expect(db.get<{ score: number }>('SELECT score FROM portfolio_scores WHERE project_id = ? AND criterion_id = ?', s.alpha, valeur.id)!.score).toBe(4);
    expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'portfolio.score_set' AND project_id = ?`, s.beta)!.n).toBe(0);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
  }, 180_000);
});

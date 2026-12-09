/**
 * Mandat D-288, tranche j4b (S04-c ; D-297, D-298 ; D-289 Q4) : visa par délégation et rôle gardé au moment du visa, sur deux postes
 * et un point réels, en processus (forme de `bao21-visa-deux-postes.test.ts` et `mandat-j4a-deux-postes.test.ts`). Deux postes Windows
 * restent hors V1 (D-289 Q4) : preuve d'intégration seulement.
 * - Poste A : Camille, chef de projet, déclare l'absence de Marie Martin et ouvre le circuit au nom du compte de Luc Petit ;
 * - poste B : Luc Petit (compte, « Suppléant ») pose son visa ; le service de B calcule le rôle tenu et le porte dans l'opération
 *   journalisée (relance 1, R1 : l'écran n'envoie rien) ;
 * - partout (A, B, point) : même relevé gardé, même verdict du jalon, tables répliquées identiques (`replicatedFingerprints`) ;
 * - visa reçu daté, inscrit sur A, quand l'horloge du point retarde : la date déclarée, contrôlée au poste d'origine seulement, est
 *   portée telle quelle au point et au rejeu (même date partout) ;
 * - « Suppléant » changé sur A pendant que Luc vise sur B (deux ordres) : le relevé reste celui du poste d'origine (jamais recalculé au
 *   point ni au rejeu reçu) ; le délégataire relevé dans l'absence (A+) fait encore compter le visa.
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
import { visaStandingOf } from '../../src/core/domain/obligations';
import { phasesMethod } from '../../src/core/methods/builtin';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;
const KEY = 'user.j4b_deux_postes';
const POINT = 'pt_arbitrage';
const CHECK = 'Documents obligatoires fournis';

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

/** Horloge des postes ; le point a la sienne, décalée de quatre jours (un relevé ou un jour recalculé au point y différerait). */
const clock = { at: Date.now(), point: Date.now() };
function app(name: string): BackendApp {
  const own = name === 'Point' ? () => new Date(clock.point) : () => new Date(clock.at);
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: own });
}

function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: KEY, version: '1.0.0', name: 'Aménagement (deux postes)', formatVersion: 2 });
  d.projectRoles = [
    { key: 'resp_budget', label: 'Responsable du budget' },
    { key: 'suppleant', label: 'Suppléant' },
  ];
  d.workflows.push({ key: 'delib', label: 'Cycle des délibérations', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'adoptee', label: 'Adoptée', category: 'done' }] });
  d.objectTypes.push({ key: 'delib', label: 'Délibération', pluralLabel: 'Délibérations', refPrefix: 'DEL', traits: ['document'], workflow: 'delib', fields: [] });
  const point = { id: POINT, label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] };
  d.phases = d.phases.map((ph: Souple, i: number) => (i === 0 ? { ...ph, points: [point] } : ph));
  d.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: d.phases[0].key, point: POINT, typeKey: 'delib', obligation: 'required', evidence: { level: 'visa', visaRoles: ['resp_budget'] } }];
  return d as MethodDefinition;
}

const today = () => toIsoDate(new Date(clock.at));

async function chain(opts: { extra?: boolean } = {}) {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  clock.point = clock.at + 4 * 86_400_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Aménagement (deux postes)', definition: methode() });
  await a.call('methods.publish', { key: KEY, version: '1.0.0' });
  const gamma = (await a.call('projects.create', { name: 'Square des Tilleuls', methodKey: KEY })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const luc = await a.call('access.createAccount', { name: 'Luc Petit' });
  const marie = await a.call('access.createAccount', { name: 'Marie Martin' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  for (const x of [luc, marie]) await a.call('access.assign', { accountId: x.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('phases.assignRole', { projectId: gamma, roleKey: 'resp_budget', person: 'Marie Martin', accountId: marie.id });
  await a.call('phases.assignRole', { projectId: gamma, roleKey: 'suppleant', person: 'Luc Petit', accountId: luc.id });
  // Absence de Marie (j4a) : du jour d'avant-hier à dans cinq jours ; délégataire relevé : Luc (compte).
  await a.call('phases.assignRole', {
    projectId: gamma,
    roleKey: 'resp_budget',
    person: 'Marie Martin',
    accountId: marie.id,
    absence: { from: addDays(today(), -2), to: addDays(today(), 5), holder: { person: 'Marie Martin', accountId: marie.id }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: luc.id }] },
  } as never);
  // Délibération en versions 1 et 2, version 2 adoptée ; circuit sur la version 2, relecteur : le compte de Luc.
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(root, 'Modele.docx'), para('Délibération'), 'DEL'), name: 'Délibération', methodKey: KEY, typeKey: 'delib' });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const doc = (await a.call('items.create', { projectId: gamma, typeKey: 'delib', title: 'Délibération budgétaire', methodElement: 'doc_delib' } as never)) as Json;
  await a.call('documents.generate', { projectId: gamma, templateId: t.id, documentId: doc.id });
  await a.call('documents.importVersion', { documentId: doc.id, sourcePath: writeDocx(join(root, 'V2.docx'), para('Délibération corrigée'), 'DEL') });
  const it = (await a.call('items.get', { id: doc.id })) as Json;
  await a.call('items.transition', { id: doc.id, rev: it.rev, to: 'adoptee' });
  const v2 = (await a.call('documents.get', { documentId: doc.id })).versions.find((v) => v.version === 2)!;
  const opened = await a.call('docReview.open', { documentId: doc.id, versionId: v2.id, version: 2, reviewers: [{ accountId: luc.id, name: 'Luc Petit' }, ...(opts.extra ? [{ accountId: null, name: 'Jean Moreau' }] : [])] });
  const reviewerId = opened.circuits[0]!.reviewers[0]!.id;
  const extraId = opened.circuits[0]!.reviewers[1]?.id ?? '';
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
  const token = (await a.call('sync.issueAccountToken', { accountId: luc.id, bootstrapToken: BOOT })).token;
  const b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: luc.id });
  return { a, b, p, gamma, luc, marie, doc, reviewerId, extraId };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
}
const failed = (x: BackendApp) => x.requireSession().db.all<Json>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const givenAs = (x: BackendApp): string | null => x.requireSession().db.get<{ g: string | null }>('SELECT given_as AS g FROM doc_review_reviewers')?.g ?? null;
const check = async (x: BackendApp, id: string): Promise<Json> => (((await x.call('phases.overview', { projectId: id })) as Json).points as Json[]).find((pt) => pt.key === POINT)!.checks.find((c: Json) => c.message === CHECK);
/** Ce que l'écran de B envoie avec le visa de Luc : relevé d'après les rôles que B lit (règle unique). */
const releveSurB = async (s: Awaited<ReturnType<typeof chain>>) => visaStandingOf({ accountId: s.luc.id, name: 'Luc Petit' }, ((await s.b.call('phases.overview', { projectId: s.gamma })) as Json).roles, today());
const LUC = (from: string, to: string) => ({
  roles: [{ key: 'suppleant', label: 'Suppléant' }],
  delegations: [{ roleKey: 'resp_budget', label: 'Responsable du budget', holder: 'Marie Martin', from, to, asKey: 'suppleant', asLabel: 'Suppléant' }],
});

describe('j4b — visa par délégation, deux postes et un point', () => {
  it('Luc vise sur B : même relevé, même verdict, tables répliquées identiques partout', async () => {
    const s = await chain();
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const vu = await releveSurB(s);
    expect(vu).toEqual(LUC(addDays(today(), -2), addDays(today(), 5)));
    await s.b.call('docReview.giveVisa', { reviewerId: s.reviewerId, verdict: 'favorable', givenAs: vu });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(failed(s.a)).toEqual([]);
    identical(s.p, s.a, s.b);
    expect(new Set([s.p, s.a, s.b].map(givenAs))).toEqual(new Set([JSON.stringify(vu)]));
    for (const x of [s.a, s.b]) expect(await check(x, s.gamma), x === s.a ? 'A' : 'B').toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
  });

  for (const order of ['A-puis-B', 'B-puis-A'] as const) {
    it(`« Suppléant » passé à Paul sur A pendant que Luc vise sur B (${order}) : relevé de B gardé partout, visa compté (A+)`, async () => {
      const s = await chain();
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
      const vu = await releveSurB(s);
      await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'suppleant', person: 'Paul Durand' });
      // L'écran n'envoie rien (relance 1, R1) : B calcule le rôle et le porte dans l'opération journalisée.
      await s.b.call('docReview.giveVisa', { reviewerId: s.reviewerId, verdict: 'favorable' });
      const journal = s.b.requireSession().db.get<{ params: string }>(`SELECT params FROM sync_ops WHERE method = 'docReview.giveVisa'`)!;
      expect(JSON.parse(journal.params).givenAs).toEqual(vu);
      const [x, y] = order === 'A-puis-B' ? [s.a, s.b] : [s.b, s.a];
      expect(await x.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
      expect(await y.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
      await x.call('sync.syncNow');
      expect(failed(s.a)).toEqual([]);
      expect(failed(s.b)).toEqual([]);
      identical(s.p, s.a, s.b);
      // Le relevé est celui du poste d'origine (Luc tenait « Suppléant ») : jamais recalculé, même là où Paul tient le rôle.
      for (const z of [s.p, s.a, s.b]) expect(JSON.parse(givenAs(z)!)).toEqual(vu);
      for (const z of [s.a, s.b]) expect((await check(z, s.gamma)).ok).toBe(true);
    });
  }

  it('visa reçu daté du jour, inscrit sur A ; horloge du point en retard de quatre jours : accepté au point, même date partout', async () => {
    const s = await chain({ extra: true });
    clock.point = clock.at - 4 * 86_400_000;
    await s.a.call('docReview.inscribeVisa', { reviewerId: s.extraId, verdict: 'favorable', source: 'courriel de Jean', receivedOn: today() });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    identical(s.p, s.a, s.b);
    for (const z of [s.p, s.a, s.b]) expect(z.requireSession().db.get<{ d: string }>('SELECT received_on AS d FROM doc_review_reviewers WHERE id = ?', s.extraId)!.d).toBe(today());
  });
});

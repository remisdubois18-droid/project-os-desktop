/**
 * Mandat D-288, tranche J3 (EXT-A-9) : l'approbation réservée vaut à tous les points d'entrée, y compris le point de synchronisation et
 * le rejeu d'une opération reçue (même garde, celle du service, comme les visas de BAO-21). Deux postes et un point réels, en
 * processus (forme de `bao21-visa-deux-postes`) : A (Paul, chef de projet), N (Marie, Sponsor titulaire du Go MEP), point réel.
 *
 * Preuves : une décision forgée sous le compte de Paul (Go MEP « validé ») est refusée au point et n'est distribuée nulle part ; la
 * décision de Marie, prise sur son poste, arrive à l'identique partout, au nom de son compte, avec la trace `reservedApproval` ; au
 * rejeu d'une opération reçue, un autre compte que la titulaire est refusé, la titulaire passe. La réattribution concurrente du
 * rôle entre deux postes n'est pas éprouvée ici (Q12).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { phasesMethod } from '../../src/core/methods/builtin';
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

const contexts = new Map<BackendApp, Map<string, ModuleContext>>();
function app(name: string): BackendApp {
  const mine = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (mine.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules });
  contexts.set(x, mine);
  return x;
}

const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const failedHere = (x: BackendApp) => q<{ method: string; error: string }>(x, `SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
/** Décisions de jalon sans leur colonne d'heure. */
const DECISIONS = (x: BackendApp) => q<{ kind: string; decided_by: string }>(x, 'SELECT id, project_id, phase_key, point_key, kind, comment, reserves, decided_by FROM milestone_decisions ORDER BY id');
const DECIDED = (x: BackendApp) =>
  q<{ actor_id: string; actor_name: string; data: string }>(x, `SELECT entity_id, action, actor_id, actor_name, data FROM events WHERE action = 'milestone_decided' ORDER BY seq`).map((e) => ({ ...e, data: JSON.parse(e.data) as Record<string, unknown> }));

/** Go MEP : point « pour information » de la première étape, approbation réservée au Sponsor. */
function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.go_mep_rejeu',
    version: '1.0.0',
    name: 'Go MEP strict',
    formatVersion: 2,
    projectRoles: [{ key: 'sponsor', label: 'Sponsor' }],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, points: [{ id: 'pt_go', label: 'Go MEP', level: 'info', deciderRole: 'sponsor', approval: 'reserved', checks: [] }] } : p)),
  } as MethodDefinition;
}

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: methode() });
  const paul = (await a.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
  const marie = await a.call('access.createAccount', { name: 'Marie Martin' });
  const valideurs = await a.call('access.createRole', { name: 'Valideurs', fromPreset: 'valideur' });
  await a.call('access.assign', { accountId: marie.id, roleId: valideurs.id, scope: { kind: 'workspace' } });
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
  const paulToken = (await a.call('sync.issueAccountToken', { accountId: paul.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token: paulToken });
  await a.call('sync.register');
  const marieToken = (await a.call('sync.issueAccountToken', { accountId: marie.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token: marieToken, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: marie.id });
  const project = await a.call('projects.create', { name: 'Mise en production', code: 'MEP', methodKey: 'user.go_mep_rejeu', methodVersion: '1.0.0' });
  await a.call('access.shareProject', { projectId: project.id, accountId: marie.id, level: 'write' });
  await a.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Marie Martin', accountId: marie.id });
  const sync = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(failedHere(x)).toEqual([]);
  };
  const settle = async () => {
    for (let i = 0; i < 3; i++) for (const x of [a, n]) await sync(x);
  };
  await settle();
  expect(q(n, 'SELECT id FROM projects WHERE id = ?', project.id)).toHaveLength(1);
  const phaseKey = phasesMethod.phases[0]!.key;
  return { a, n, p, paul, marie, project, phaseKey, settle };
}

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => q<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
/** Opération forgée : copie d'une opération réelle de ce poste (même compte), autre méthode, autres paramètres. */
function forge(x: BackendApp, from: OpRow, id: string, method: string, params: unknown, createdIds: string[] = []): void {
  x.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, ?, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id, method, JSON.stringify(params), JSON.stringify(createdIds), from.id,
  );
}
const stateOf = (x: BackendApp, id: string) => {
  const r = q<{ state: string; error: string | null }>(x, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string; message: string }) : undefined } : undefined;
};
const revOf = (x: BackendApp, id: string) => q<{ rev: number }>(x, 'SELECT rev FROM projects WHERE id = ?', id)[0]!.rev;

describe('approbation réservée sur deux postes et un point', () => {
  it('opération forgée sous le compte de Paul (Go MEP validé) : refusée au point, distribuée nulle part ; la décision de Marie arrive à l’identique partout', async () => {
    const w = await world();
    const before = DECISIONS(w.p);
    expect(before).toEqual([]);
    // Paul enregistre un refus (ouvert à qui a le droit) : une vraie opération `phases.decide` de son poste, acceptée partout.
    await w.a.call('phases.decide', { projectId: w.project.id, rev: revOf(w.a, w.project.id), phaseKey: w.phaseKey, pointKey: 'pt_go', kind: 'rejected', comment: 'Dossier incomplet' });
    await w.settle();
    const refusal = DECISIONS(w.p);
    expect(refusal.map((r) => [r.kind, r.decided_by])).toEqual([['rejected', 'Paul']]);
    // Forgée : même compte (Paul), même méthode, genre « validé ».
    const paulOp = opsOf(w.a, 'phases.decide').at(-1)!;
    forge(w.a, paulOp, 'f-go-par-paul', 'phases.decide', { projectId: w.project.id, rev: revOf(w.a, w.project.id), phaseKey: w.phaseKey, pointKey: 'pt_go', kind: 'approved', comment: 'PIRATE go' });
    await w.a.call('sync.syncNow');
    await w.settle();
    expect(stateOf(w.a, 'f-go-par-paul')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN', message: expect.stringContaining('réservée à Marie Martin') } });
    for (const x of [w.a, w.n, w.p]) {
      expect(DECISIONS(x)).toEqual(refusal);
      expect(JSON.stringify(DECIDED(x))).not.toContain('PIRATE');
    }

    // Marie, sur son poste : le Go MEP validé, au nom de son compte ; même ligne partout.
    expect((await w.n.call('phases.overview', { projectId: w.project.id })).points![0]!.approval).toMatchObject({ canDecide: true, as: 'holder' });
    await w.n.call('phases.decide', { projectId: w.project.id, rev: revOf(w.n, w.project.id), phaseKey: w.phaseKey, pointKey: 'pt_go', kind: 'approved', comment: 'Go' });
    await w.settle();
    const end = DECISIONS(w.p);
    expect(end.map((r) => [r.kind, r.decided_by])).toEqual(expect.arrayContaining([['rejected', 'Paul'], ['approved', 'Marie Martin']]));
    for (const x of [w.a, w.n]) expect(DECISIONS(x)).toEqual(end);
    for (const x of [w.a, w.n, w.p]) {
      const go = DECIDED(x).find((e) => (e.data as { kind?: string }).kind === 'approved')!;
      expect([go.actor_id, go.actor_name]).toEqual([w.marie.id, 'Marie Martin']);
      expect(go.data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'holder', holder: 'Marie Martin' });
      expect(failedHere(x)).toEqual([]);
    }
  }, 240_000);
});

describe('rejeu d’une opération reçue (`capture.replay`, source `received`)', () => {
  it('la garde joue au rejeu : un autre compte que la titulaire est refusé, la titulaire passe', async () => {
    const w = await world();
    const replay = (params: Record<string, unknown>, account: { id: string; name: string }) =>
      contexts.get(w.a)!.get('sync')!.capture.replay({ id: newId(), method: 'phases.decide', params, createdIds: [newId()], accountId: account.id, accountName: account.name, source: 'received' });
    const params = () => ({ projectId: w.project.id, rev: revOf(w.a, w.project.id), phaseKey: w.phaseKey, pointKey: 'pt_go', kind: 'approved', comment: 'Reçu' });
    expect(await replay(params(), w.paul)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(DECISIONS(w.a)).toEqual([]);
    expect(await replay(params(), w.marie)).toMatchObject({ ok: true });
    expect(DECISIONS(w.a).map((r) => [r.kind, r.decided_by])).toEqual([['approved', 'Marie Martin']]);
  }, 240_000);
});

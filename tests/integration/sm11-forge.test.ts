/**
 * SM-11 (R2-5) — Opérations FORGÉES de `methods.createDraft`, `methods.restoreDraft` et `methods.archiveDraft` : refusées en
 * entier au point (envoyées par A) et chez un second poste (rejeu direct), rien d'écrit, la file continue, messages fixes sans la
 * valeur reçue. Modèle : `corr-version-projet-forge.test.ts`. Postes simulés, jamais deux PC.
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
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';
import { brouillon } from '../helpers/sm24-non-vide';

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

function app(name: string): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const wrapped: BackendModule[] = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: wrapped });
  return { x, contexts };
}

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const rw = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: nina.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const n = app('N');
  await n.x.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, ctxN: n.contexts, camille };
}
type World = Awaited<ReturnType<typeof world>>;
const sync = async (x: BackendApp) => expect((await x.call('sync.syncNow')).ok).toBe(true);
const settle = async (w: World) => {
  for (const x of [w.n, w.a, w.n, w.a]) await sync(x);
};
const rowsOf = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const counts = (x: BackendApp) => ({
  versions: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM method_versions')[0]!.n,
  archives: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM method_draft_archive')[0]!.n,
  events: rowsOf<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM events')[0]!.n,
});
const forge = (a: BackendApp, modelId: string, id: string, method: string, params: unknown, createdIds: string[]): void => {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, ?, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    method,
    JSON.stringify(params),
    JSON.stringify(createdIds),
    modelId,
  );
};
const stateOf = (a: BackendApp, id: string) => rowsOf<{ state: string; error: string | null }>(a, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
const received = (w: World, id: string, method: string, params: unknown, createdIds: string[]) =>
  w.ctxN.get('sync')!.capture.replay({ id, method, params, createdIds, accountId: w.camille.id, accountName: w.camille.name, at: new Date().toISOString(), source: 'received' } as never);

const UID_A = '0192f3b0-0000-7000-8000-00000000000a';
const UID_B = '0192f3b0-0000-7000-8000-00000000000b';

/** Une méthode publiée (1.0.0), un brouillon 1.1.0 archivé, tout synchronisé. */
async function seeded() {
  const w = await world();
  const m = await brouillon(w.a, { name: 'Base' });
  await w.a.call('methods.publish', { key: m.key, version: '1.0.0' });
  const d = await w.a.call('methods.createDraft', { from: { key: m.key, version: '1.0.0' } });
  const arch = await w.a.call('methods.archiveDraft', { key: m.key, version: d.version, checksum: d.checksum });
  await settle(w);
  const modelId = rowsOf<{ id: string }>(w.a, `SELECT id FROM sync_ops WHERE method = 'methods.createDraft' ORDER BY rowid`)[0]!.id;
  const uid = rowsOf<{ method_uid: string | null }>(w.a, 'SELECT method_uid FROM method_versions WHERE method_key = ? LIMIT 1', m.key)[0]!.method_uid!;
  return { w, key: m.key, uid, arch, modelId, checksum: d.checksum, live: null as null | { checksum: string; version: string } };
}

/** Cas : [titre, méthode, fabrique de paramètres, identifiants imposés]. */
const cases: Array<[string, string, (s: Awaited<ReturnType<typeof seeded>>) => unknown, (s: Awaited<ReturnType<typeof seeded>>) => string[]]> = [
  ['methodUid hors forme', 'methods.createDraft', () => ({ name: 'Forgé', key: 'user.forge1', methodUid: 'pas-un-uuid' }), () => []],
  ['methodUid d’une autre clé pour une clé nouvelle', 'methods.createDraft', (s) => ({ name: 'Forgé', key: 'user.forge2', methodUid: s.uid }), () => []],
  ['nouvelle version avec un uid différent de celui de sa clé', 'methods.createDraft', (s) => ({ from: { key: s.key, version: '1.0.0' }, version: '1.5.0', methodUid: UID_B }), () => []],
  ['nouvelle version sans uid alors que la clé en a un', 'methods.createDraft', (s) => ({ from: { key: s.key, version: '1.0.0' }, version: '1.6.0' }), () => []],
  ['restoreDraft : version mal formée', 'methods.restoreDraft', (s) => ({ id: s.arch.id, version: '1.1' }), () => []],
  ['restoreDraft : version prise', 'methods.restoreDraft', (s) => ({ id: s.arch.id, version: '1.0.0' }), () => []],
  ['restoreDraft : version non supérieure à la dernière diffusée', 'methods.restoreDraft', (s) => ({ id: s.arch.id, version: '0.9.0' }), () => []],
  ['restoreDraft : archive absente', 'methods.restoreDraft', () => ({ id: newId(), version: '1.8.0' }), () => []],
  ['archiveDraft : identifiant imposé déjà employé', 'methods.archiveDraft', (s) => ({ key: s.key, version: s.live!.version, checksum: s.live!.checksum }), (s) => [s.arch.id]],
  ['archiveDraft : empreinte différente', 'methods.archiveDraft', (s) => ({ key: s.key, version: s.live!.version, checksum: 'f'.repeat(64) }), () => [newId()]],
];

describe('opérations de versions forgées : refusées en entier au point et chez un second poste', () => {
  it.each(cases)('%s : rien d’écrit, la file continue, message fixe', async (_title, method, params, ids) => {
    const s = await seeded();
    const { w } = s;
    // Pour « archiveDraft : empreinte différente » il faut un brouillon 1.1.0 vivant.
    if (method === 'methods.archiveDraft') {
      s.live = await w.a.call('methods.createDraft', { from: { key: s.key, version: '1.0.0' } });
      await settle(w);
    }
    const before = { p: counts(w.p), n: counts(w.n) };
    forge(w.a, s.modelId, 'op-forgee', method, params(s), ids(s));
    await sync(w.a);
    const st = stateOf(w.a, 'op-forgee');
    expect(st?.state, JSON.stringify(st)).toBe('refused');
    const message = JSON.parse(st!.error!).message as string;
    // eslint-disable-next-line no-console
    console.log(`CONSTAT SM-11 forgée « ${_title} » : ${message}`);
    expect(message).not.toContain(s.key);
    expect(message).not.toContain(UID_B);
    expect(message).not.toContain('pas-un-uuid');
    await settle(w);
    expect(counts(w.p)).toEqual(before.p);
    expect(counts(w.n)).toEqual(before.n);
    const r = await received(w, 'op-forgee-n', method, params(s), ids(s));
    expect(r.ok).toBe(false);
    expect(counts(w.n)).toEqual(before.n);
    // La file continue : une opération saine passe ensuite.
    await brouillon(w.a, { name: 'Suite saine' });
    await settle(w);
    expect(rowsOf(w.p, `SELECT 1 FROM method_versions WHERE name = 'Suite saine'`)).toHaveLength(1);
  }, 300_000);

  it('constat 7 — une ancienne deleteDraft dont l’identifiant d’opération n’a pas la forme UUID est refusée en entier (sinon l’archive ne serait pas restaurable)', async () => {
    const s = await seeded();
    const { w } = s;
    const live = await w.a.call('methods.createDraft', { from: { key: s.key, version: '1.0.0' } });
    await settle(w);
    const before = { p: counts(w.p), n: counts(w.n) };
    forge(w.a, s.modelId, 'op-forgee-suppression', 'methods.deleteDraft', { key: s.key, version: live.version }, []);
    await sync(w.a);
    const st = stateOf(w.a, 'op-forgee-suppression');
    expect(st?.state, JSON.stringify(st)).toBe('refused');
    expect(JSON.parse(st!.error!).code).toBe('VALIDATION');
    expect(JSON.parse(st!.error!).message).toBe('Identifiant reçu invalide : rien n’a été appliqué.');
    await settle(w);
    expect(counts(w.p)).toEqual(before.p);
    expect(counts(w.n)).toEqual(before.n);
    const r = await received(w, 'op-forgee-suppression-n', 'methods.deleteDraft', { key: s.key, version: live.version }, []);
    expect(r.ok).toBe(false);
    expect(counts(w.n)).toEqual(before.n);
    await brouillon(w.a, { name: 'Suite saine' });
    await settle(w);
    expect(rowsOf(w.p, `SELECT 1 FROM method_versions WHERE name = 'Suite saine'`)).toHaveLength(1);
  }, 300_000);

  it('constat 8 — une restauration déjà appliquée (archive retirée, ligne « restored » au Journal) est rejouée sans erreur ni écriture', async () => {
    const s = await seeded();
    const { w } = s;
    await w.a.call('methods.restoreDraft', { id: s.arch.id, version: (await w.a.call('methods.archivedDrafts', { key: s.key }))[0]!.restoreAs });
    await settle(w);
    const before = { p: counts(w.p), n: counts(w.n) };
    expect(rowsOf(w.n, 'SELECT 1 FROM method_draft_archive WHERE id = ?', s.arch.id)).toHaveLength(0);
    const params = { id: s.arch.id, version: rowsOf<{ version: string }>(w.n, `SELECT version FROM method_versions WHERE method_key = ? AND status = 'draft'`, s.key)[0]!.version };
    const r = await received(w, 'op-restauration-redite', 'methods.restoreDraft', params, []);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    expect(counts(w.n)).toEqual(before.n);
    // Sans ligne « restored » pour cet identifiant, l'archive absente reste une erreur.
    const r2 = await received(w, 'op-restauration-inconnue', 'methods.restoreDraft', { id: newId(), version: '1.8.0' }, []);
    expect(r2.ok).toBe(false);
  }, 300_000);
});

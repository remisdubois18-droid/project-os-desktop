/**
 * GANTT-LIENS, relance 1 (point 2) — rejeu des liens sur deux postes et un point réels (en processus ; harnais de `gantt-liens-voyage`).
 * (a) la même paire créée hors ligne en « fin → début » sur A et en « début → début » sur N : le rejeu ne doit pas tomber en `VALIDATION` (le
 *     refus d'un autre type ne vaut que pour un appel local) ;
 * (b) demande D7 de BAO-12 : le même lien posé sur deux postes, puis le même lien retiré sur deux postes, avant synchronisation.
 * Attendu : aucune opération reçue en échec, aucune refusée par le point, les mêmes liens partout.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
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

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const LINKS = (x: BackendApp) => x.requireSession().db.all<{ id: string; from_id: string; to_id: string; dep_type: string | null; lag_days: number | null }>('SELECT id, from_id, to_id, dep_type, lag_days FROM links ORDER BY id');

function app(name: string, modules: BackendModule[] = [...BACKEND_MODULES]): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules });
}

async function world() {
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
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  return run;
};
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};


const failed = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const refused = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string | null }>(`SELECT method, error FROM sync_ops WHERE state = 'refused'`);
const clean = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  for (const x of [w.a, w.n, w.p]) expect(failed(x)).toEqual([]);
  for (const x of [w.a, w.n]) expect(refused(x)).toEqual([]);
  const point = LINKS(w.p);
  expect(LINKS(w.a)).toEqual(point);
  expect(LINKS(w.n)).toEqual(point);
  return point;
};

async function pair(options: { suppression?: boolean } = {}) {
  const w = await world();
  const pr = await w.a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await w.a.call('access.shareProject', { projectId: pr.id, accountId: w.nina.id, level: 'write' });
  if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: pr.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  const un = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'un' });
  const deux = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'deux' });
  await settle(w);
  return { w, pr: pr.id as string, un: un.id as string, deux: deux.id as string };
}

describe('rejeu des liens : deux postes hors ligne', () => {
  it('(a) même paire créée en fs sur A et en ss sur N : aucun refus VALIDATION au rejeu, un seul lien partout', async () => {
    const { w, pr, un, deux } = await pair();
    const la = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    const ln = await w.n.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on', dependencyType: 'ss' });
    await settle(w);
    const point = clean(w);
    // Règle du rejeu : le plus petit identifiant reste, avec son type (le même sur chaque poste et au point).
    const winner = la.id < ln.id ? { id: la.id, dep_type: null } : { id: ln.id, dep_type: 'ss' };
    expect(point).toEqual([expect.objectContaining(winner)]);
  }, 240_000);

  it('(b) D7 : le même lien posé sur deux postes avant synchronisation se rejoue, un seul lien partout', async () => {
    const { w, pr, un, deux } = await pair();
    const la = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    const ln = await w.n.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    expect(la.id).not.toBe(ln.id);
    await settle(w);
    const point = clean(w);
    // Chaque passage emprunte les deux branches : au point, l'opération de N garde ou remplace le lien de A ; sur N, celle de A fait l'inverse.
    expect(point.map((l) => l.id)).toEqual([la.id < ln.id ? la.id : ln.id]);
    for (const x of [w.a, w.n]) expect(await x.call('links.list', { projectId: pr })).toHaveLength(1);
  }, 240_000);

  it('(b) D7 : le même lien retiré sur deux postes avant synchronisation se rejoue, plus aucun lien', async () => {
    const { w, pr, un, deux } = await pair();
    const link = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    await settle(w);
    await w.a.call('links.delete', { id: link.id });
    await w.n.call('links.delete', { id: link.id });
    await settle(w);
    expect(clean(w)).toEqual([]);
  }, 240_000);

});

/**
 * Relance 2 (point 1) — retrait d'un lien remplacé par la règle du plus petit identifiant. Règle du rejeu (indépendante de l'ordre d'arrivée au point) :
 * un retrait efface, pour la même paire, tout lien posé **avant** lui (heure de l'opération) ; un lien posé après lui reste ; parmi les liens restants,
 * le plus petit identifiant est gardé. Chaque cas finit par les mêmes lignes `links` sur A, N et le point, sans opération en échec.
 */
describe('rejeu des liens : retrait d’un lien remplacé (relance 2)', () => {
  const tick = () => new Promise((r) => setTimeout(r, 5));
  const order = async (first: BackendApp, second: BackendApp) => {
    await sync(first);
    await sync(second);
    await sync(first);
    await sync(second);
  };

  it('N pose b, A pose a (b < a), N retire b ; le point reçoit A d’abord : plus aucun lien partout', async () => {
    const { w, pr, un, deux } = await pair();
    const lb = await w.n.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    await tick();
    const la = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on', dependencyType: 'ss' });
    expect(lb.id < la.id).toBe(true);
    await tick();
    await w.n.call('links.delete', { id: lb.id });
    await order(w.a, w.n);
    expect(clean(w)).toEqual([]);
  }, 240_000);

  it('même scénario, le point reçoit N d’abord : plus aucun lien partout', async () => {
    const { w, pr, un, deux } = await pair();
    const lb = await w.n.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    await tick();
    const la = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on', dependencyType: 'ss' });
    expect(lb.id < la.id).toBe(true);
    await tick();
    await w.n.call('links.delete', { id: lb.id });
    await order(w.n, w.a);
    expect(clean(w)).toEqual([]);
  }, 240_000);

  it('N pose b puis le retire, A pose a ensuite (hors ligne) : le lien de A reste partout, avec son type', async () => {
    const { w, pr, un, deux } = await pair();
    const lb = await w.n.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    await tick();
    await w.n.call('links.delete', { id: lb.id });
    await tick();
    const la = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on', dependencyType: 'ss' });
    await order(w.a, w.n);
    expect(clean(w)).toEqual([expect.objectContaining({ id: la.id, dep_type: 'ss' })]);
  }, 240_000);

  it('A pose a, N pose b (a < b) puis le retire ; le point reçoit A d’abord (b y est « en réserve ») : plus aucun lien partout', async () => {
    const { w, pr, un, deux } = await pair();
    const la = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    await tick();
    const lb = await w.n.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    expect(la.id < lb.id).toBe(true);
    await tick();
    await w.n.call('links.delete', { id: lb.id });
    await order(w.a, w.n);
    expect(clean(w)).toEqual([]);
  }, 240_000);

  it('le lien remplacé par la règle laisse un événement « retiré » qui dit le remplacement, sur le poste où il était posé', async () => {
    const { w, pr, un, deux } = await pair();
    const la = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    await tick();
    const lb = await w.n.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on', lagDays: 2 });
    await order(w.a, w.n);
    expect(clean(w)).toEqual([expect.objectContaining({ id: la.id, lag_days: null })]);
    const last = w.n.requireSession().db.get<{ action: string; data: string }>(`SELECT action, data FROM events WHERE entity_kind = 'link' AND entity_id = ? ORDER BY seq DESC LIMIT 1`, lb.id)!;
    expect({ action: last.action, data: JSON.parse(last.data) }).toEqual({ action: 'deleted', data: expect.objectContaining({ superseded: true, replacedBy: la.id, lagDays: 2 }) });
  }, 240_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * ne retire plus un lien (`links.delete`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : liens, second compte en Modification seule', () => {
  it('retirer un lien (links.delete) : FORBIDDEN, rien d’écrit', async () => {
    const { w, pr, un, deux } = await pair({ suppression: false });
    const link = await w.a.call('links.create', { projectId: pr, fromId: deux, toId: un, kind: 'depends_on' });
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    await expect(w.n.call('links.delete', { id: link.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(clean(w).map((l) => l.id)).toEqual([link.id]);
  }, 240_000);
});

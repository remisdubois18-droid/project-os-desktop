/**
 * Protocole 2 négocié (R-48, lot L2 de K, ADR-K11) — deux familles d'essais :
 *
 * L2-a — refus d'un point au protocole 1 :
 * - `sync.join` lit `/v1/health` avant toute archive : un point « project-os-sync/1 » est refusé, rien n'est créé ;
 * - `sync.test` refuse le même point (le protocole annoncé est rendu, lisible) ;
 * - `syncNow` refuse aussi — la santé est lue avant tout autre échange ;
 * - arbitrage 2 : un espace d'équipe **configuré** s'ouvre toujours (l'espace reste utilisable) ; seule la
 *   synchronisation est refusée.
 * (Compatibilité conservée côté point : une demande sans `x-pos-protocol: project-os-sync/2` reçoit la forme 1 —
 * couverte par `sync-compat-080` et `sync-pull-filtre`.)
 *
 * L2-b — changement de portée détecté, consigné, jamais réaligné ici :
 * - perte : le compte du jeton perd la lecture d'un projet servi → le point rend `scopeChanged` dans la réponse v2
 *   (portée servie au nœud ∩ portée courante) ; le poste consigne le signal (`sync_state.scope_changed`), pose
 *   `needs_realign`, l'écrit à l'historique (`sync.scope_changed`) et le dit dans `sync.status` — sans rien retirer
 *   de la copie (le réalignement est L2-c) ;
 * - gain : attribution nouvelle lue au point → même signal, même consignation ;
 * - sans signal du point, la comparaison locale couvre la perte visible dans la copie (décision du dispatcher).
 */
import type { Server } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

/** Point au protocole 1 seul : santé et identité annoncent « project-os-sync/1 » ; tout le reste est 404. */
async function v1Point(port?: number): Promise<{ url: string; srv: Server; seen: string[] }> {
  const seen: string[] = [];
  const srv = createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`);
    if ((req.url ?? '').startsWith('/v1/health') || (req.url ?? '').startsWith('/v1/identity')) {
      const body = JSON.stringify({ protocol: 'project-os-sync/1', state: 'designed', time: Date.now() });
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
      res.end(body);
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end('{"error":"not_found"}');
  });
  await new Promise<void>((r) => srv.listen(port ?? 0, '127.0.0.1', () => r()));
  return { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, srv, seen };
}

/** Espace d'équipe d'origine (Camille lit tout ; Lou lectrice d'Alpha seulement), point réel, poste A inscrit. */
async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const louAlpha = await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  // Compte choisi sur l'espace du point pour y écrire (attributions retirées/ajoutées au fil des essais).
  await p.call('access.selectAccount', { accountId: camille.id });
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    (await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json() as { token: string }).token;
  const louToken = await token(lou.id);
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: await token(camille.id) });
  await a.call('sync.register');
  return { a, p, url, alpha, beta, camille, lou, reader, louAlpha, louToken };
}

/** Signal de portée consigné sur le poste (`sync_state.scope_changed`) et indicateur persisté. */
function scopeState(b: BackendApp): { record: { served: { projects: string[] }; current: { projects: string[] }; resolvedAt: string | null; source: string } | null; needsRealign: boolean } {
  const db = b.requireSession().db;
  const raw = db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'scope_changed'`)?.value;
  return { record: raw ? (JSON.parse(raw) as never) : null, needsRealign: db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'needs_realign'`)?.value === '1' };
}

describe('L2-a : protocole 2 exigé — un point « project-os-sync/1 » est refusé', () => {
  it('sync.test et sync.join refusent ; la santé est lue avant toute archive', async () => {
    env = testEnv();
    root = env.root;
    const fake = await v1Point();
    try {
      const a = app('Camille');
      await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
      await a.call('access.enableTeam', { confirm: true });
      await a.call('sync.configure', { url: fake.url, profile: 'poste' });
      await a.call('sync.setToken', { token: 'jeton-de-compte-quelconque-0123456789' });

      const tested = await a.call('sync.test');
      expect(tested).toMatchObject({ ok: false, protocol: 'project-os-sync/1' });
      expect(tested.message).toMatch(/project-os-sync\/2/);

      const dir = join(root, 'espaces', 'B');
      await expect(a.call('sync.join', { url: fake.url, profile: 'poste', token: 'jeton-de-compte-quelconque-0123456789', directory: dir })).rejects.toMatchObject({
        code: 'UNSUPPORTED',
        message: expect.stringMatching(/project-os-sync\/1.*project-os-sync\/2|project-os-sync\/2/s),
      });
      // La santé seule a été demandée : jamais `/v1/snapshot` (contrôle gratuit avant le transfert coûteux).
      expect(fake.seen.every((s) => s.startsWith('GET /v1/health'))).toBe(true);
      expect(fake.seen.some((s) => s.includes('/v1/snapshot'))).toBe(false);
    } finally {
      fake.srv.close();
    }
  });

  it('arbitrage 2 : l’espace configuré s’ouvre ; la synchronisation refuse le point v1 (même adresse)', async () => {
    const s = await setup();
    const dir = s.a.currentSession!.info.directory;
    const port = new URL(s.url).port;
    // Le point réel s'arrête ; un point v1 répond à la même adresse (jeton du coffre encore valable pour l'origine).
    server!.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
    const fake = await v1Point(Number(port));
    try {
      // L'espace se ferme et se rouvre sans le point : l'ouverture ne dépend jamais du protocole annoncé.
      await s.a.call('workspace.close');
      await s.a.call('workspace.open', { directory: dir });
      expect((await s.a.call('sync.status')).available).toBe(true);
      const tested = await s.a.call('sync.test');
      expect(tested.ok).toBe(false);
      const run = await s.a.call('sync.syncNow');
      expect(run.ok).toBe(false);
      expect(run.message).toMatch(/project-os-sync\/1|project-os-sync\/2/);
      // Rien d'autre que la santé n'a été demandé (pas d'envoi ni de tirage tentés).
      expect(fake.seen.every((q) => q.startsWith('GET /v1/health'))).toBe(true);
    } finally {
      fake.srv.close();
      server = null;
    }
  });
});

describe('L2-b : changement de portée détecté et consigné — jamais réaligné ici', () => {
  it('perte : l’attribution retirée au point produit `scopeChanged`, `needs_realign` et l’historique, sans retirer la copie', async () => {
    const s = await setup();
    const b = app('Lou');
    await b.call('sync.join', { url: s.url, profile: 'poste', token: s.louToken, directory: join(root, 'espaces', 'Lou') });
    await b.call('access.selectAccount', { accountId: s.lou.id });
    const bdb = b.requireSession().db;
    expect(bdb.get('SELECT 1 AS x FROM projects WHERE id = ?', s.alpha)).toBeTruthy();
    expect(bdb.get('SELECT 1 AS x FROM projects WHERE id = ?', s.beta)).toBeUndefined();

    // Perte décidée au point : l'attribution « Lou lit Alpha » est retirée dans l'espace du point (l'opération n'est
    // pas poussée — l'état du point fait foi ; la portée courante du compte y est relue à chaque tirage).
    await s.p.call('access.unassign', { id: s.louAlpha.id });

    const run = await b.call('sync.syncNow');
    expect(run.ok).toBe(true);
    expect(run.needsRealign).toBe(true);
    expect(run.message).toMatch(/portée de la copie différente/);
    const st = scopeState(b);
    expect(st.needsRealign).toBe(true);
    expect(st.record).toMatchObject({ resolvedAt: null, source: 'point', served: { projects: [s.alpha] }, current: { projects: [] } });
    // Consigné à l'historique (le compte restreint ne peut pas le relire : la table est interrogée directement).
    expect(bdb.get(`SELECT 1 AS x FROM events WHERE action = 'sync.scope_changed'`)).toBeTruthy();
    expect((await b.call('sync.status')).needsRealign).toBe(true);
    // Jamais réaligné ici (L2-c) : le projet retiré au compte reste présent dans la copie.
    expect(bdb.get('SELECT 1 AS x FROM projects WHERE id = ?', s.alpha)).toBeTruthy();
  });

  it('gain : l’attribution nouvelle lue au point produit le même signal ; le projet non servi n’entre pas dans la copie', async () => {
    const s = await setup();
    const b = app('Lou');
    await b.call('sync.join', { url: s.url, profile: 'poste', token: s.louToken, directory: join(root, 'espaces', 'Lou') });
    await b.call('access.selectAccount', { accountId: s.lou.id });

    // Gain décidé au point : Lou lit maintenant Beta (attribution dans l'espace du point).
    await s.p.call('access.assign', { accountId: s.lou.id, roleId: s.reader.id, scope: { kind: 'project', projectId: s.beta } });
    // Une opération sur Beta poussée par le poste d'origine : retenue au point (hors de la portée servie au nœud de
    // B), jamais appliquée ici tant que la copie n'est pas réalignée.
    const betaItem = (await s.a.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Beta' })).id;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });

    const run = await b.call('sync.syncNow');
    expect(run.ok).toBe(true);
    expect(run.needsRealign).toBe(true);
    const st = scopeState(b);
    expect(st.record).toMatchObject({ resolvedAt: null, source: 'point', served: { projects: [s.alpha] }, current: { projects: [s.alpha, s.beta].sort() } });
    expect(b.requireSession().db.get(`SELECT 1 AS x FROM events WHERE action = 'sync.scope_changed'`)).toBeTruthy();
    // Intersection « servie ∩ courante » au point : l'opération de Beta n'est pas remise — la copie ne gagne rien
    // (réalignement L2-c seul l'apportera).
    const bdb = b.requireSession().db;
    expect(bdb.get('SELECT 1 AS x FROM items WHERE id = ?', betaItem)).toBeUndefined();
    expect(bdb.get('SELECT 1 AS x FROM projects WHERE id = ?', s.beta)).toBeUndefined();
    // L'opération est gardée au point : elle sera servie après réalignement (journal du point intact).
    expect(s.p.requireSession().db.get(`SELECT 1 AS x FROM sync_authority_log WHERE entities LIKE ?`, `%${betaItem}%`)).toBeTruthy();
  });

  it('sans signal du point, la comparaison locale détecte la perte visible dans la copie ; aucune copie retirée', async () => {
    const s = await setup();
    const b = app('Lou');
    await b.call('sync.join', { url: s.url, profile: 'poste', token: s.louToken, directory: join(root, 'espaces', 'Lou') });
    await b.call('access.selectAccount', { accountId: s.lou.id });

    // Le point annonce v2 mais ne suit plus ce nœud (liaison perdue : `served_scope:<nœud>` effacée au point) —
    // aucun `scopeChanged` n'est rendu ; la perte décidée au point n'est pas visible ici. La perte **locale** est
    // produite en retirant l'attribution dans la copie (même écriture qu'un tirage qui la retirerait), puis en
    // rouvrant l'espace : l'état d'accès gardé en mémoire par le module est relu des tables.
    const nodeRow = b.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`);
    expect(nodeRow).toBeTruthy();
    const pointDb = s.p.requireSession().db;
    pointDb.run(`DELETE FROM sync_state WHERE key LIKE 'served_scope:%'`);
    const louOnB = b.requireSession().db.get<{ id: string }>(`SELECT id FROM access_assignments WHERE account_id = ? AND project_id = ?`, s.lou.id, s.alpha);
    expect(louOnB).toBeTruthy();
    b.requireSession().db.run(`DELETE FROM access_assignments WHERE id = ?`, louOnB!.id);
    const dir = b.currentSession!.info.directory;
    await b.call('workspace.close');
    await b.call('workspace.open', { directory: dir });
    await b.call('access.selectAccount', { accountId: s.lou.id });

    const run = await b.call('sync.syncNow');
    expect(run.ok).toBe(true);
    const st = scopeState(b);
    expect(st.needsRealign).toBe(true);
    expect(st.record).toMatchObject({ resolvedAt: null, source: 'poste', served: { projects: [s.alpha] }, current: { projects: [] } });
    expect(b.requireSession().db.get('SELECT 1 AS x FROM projects WHERE id = ?', s.alpha)).toBeTruthy();
  });
});

/**
 * Envoi au point sur un disque lent (recette Windows windows-2022, sync-relance-lk3 L20 : `{ ok: false, …(7) }` au lieu
 * de `{ ok: true, sent: 205 }`, message « Le point n’a pas répondu à temps »). Le point rejoue les opérations d'un lot une
 * à une, chacune dans sa transaction validée sur disque (`synchronous = FULL`), et ne répond qu'à la fin du lot ; un lot de
 * 200 opérations dépassait le délai de 30 s par requête du poste.
 *
 * Point lent, sans rien rendre à la boucle d'événements : chaque validation de transaction du point attend de façon
 * **bloquante** (`Atomics.wait`), comme une validation `fsync` lente de node:sqlite — le processus entier est arrêté
 * pendant ce temps, l'essai n'ajoute aucune attente asynchrone au rejeu. Le départ du poste n'est donc vu que si le
 * produit rend lui-même la main (rouge avec l'autorité de 4f661d59, dont la boucle de `PointAuthority.push` ne la rend
 * jamais). Point et poste partagent ici un seul processus, comme dans toute la suite : le délai du poste ne peut échoir
 * qu'entre deux opérations du point.
 *
 * Délais : `SYNC_PUSH.timeoutMs` (30 s dans le produit) est réduit **dans ces essais seulement** pour garder des durées
 * de quelques secondes (agrandi par étalonnage dans le dernier essai sur un disque lent) ; les rapports entre délai, coût
 * par opération et coût fixe par requête sont ceux des cas décrits. Aucun délai d'essai (`it(…, ms)`) n'est relevé pour
 * obtenir un vert.
 */
import { join } from 'node:path';
import { request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { SqliteDb } from '../../src/backend/db/sqlite';
import { SYNC_PUSH } from '../../src/backend/modules/sync/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, MAX_PUSH_OPS } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const PUSH_DEFAULTS = { ...SYNC_PUSH };
let env: TestEnv | null = null;
const servers: Server[] = [];

afterEach(async () => {
  Object.assign(SYNC_PUSH, PUSH_DEFAULTS);
  vi.restoreAllMocks();
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env?.cleanup();
  env = null;
});

interface Setup {
  a: BackendApp;
  p: BackendApp;
  authority: PointAuthority;
  url: string;
  alphaId: string;
  camilleId: string;
  token: string;
  node: string;
  dirA: string;
  secrets: MemorySecretStore;
}

/** A (Camille) crée l'espace d'équipe ; archive ; point réel (autorité et serveur HTTP) ; A inscrit. */
async function setup(): Promise<Setup> {
  env = testEnv();
  const root = env.root;
  const secrets = new MemorySecretStore();
  const a = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets });
  const dirA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  const alphaId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = env.makeApp({ settingsDir: join(root, 'reglages-p'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore() });
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'));
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const token = (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token });
  await a.call('sync.register');
  const node = (await a.call('sync.node')).node!;
  return { a, p, authority, url, alphaId, camilleId, token, node, dirA, secrets };
}

/**
 * Disque lent du point : chaque validation d'une transaction de son espace attend `ms()` millisecondes, de façon
 * bloquante (aucune main rendue, comme un `fsync` lent sous node:sqlite).
 */
function slowCommits(p: BackendApp, ms: () => number): void {
  const db = p.requireSession().db as SqliteDb;
  const transaction = db.transaction.bind(db);
  const pause = new Int32Array(new SharedArrayBuffer(4));
  db.transaction = <T>(fn: () => T): T => {
    const outer = !db.inTransaction;
    const result = transaction(fn);
    if (outer) Atomics.wait(pause, 0, 0, ms());
    return result;
  };
}

interface PushCall {
  ids: string[];
  /** Arrivée de la requête à l'autorité et fin de son traitement (horloge murale ; fin : 0 tant qu'en cours). */
  at: number;
  end: number;
  outcome: 'en cours' | 'rendu' | 'abandonné' | 'erreur';
  settled: Promise<void>;
}

/**
 * Envois reçus par l'autorité, relevés sans rien changer (mêmes arguments, signal de départ compris ; même résultat) :
 * opérations demandées et issue au point.
 */
function recordPushes(authority: PointAuthority): PushCall[] {
  const calls: PushCall[] = [];
  const push = authority.push.bind(authority);
  authority.push = (account, body, gone) => {
    const run = push(account, body, gone);
    const call: PushCall = { ids: ((body as { ops?: { id: string }[] }).ops ?? []).map((o) => o.id), at: Date.now(), end: 0, outcome: 'en cours', settled: Promise.resolve() };
    call.settled = run.then(
      () => void Object.assign(call, { outcome: 'rendu', end: Date.now() }),
      (e: unknown) => void Object.assign(call, { outcome: e instanceof Error && /^Envoi abandonné par le poste/.test(e.message) ? 'abandonné' : 'erreur', end: Date.now() }),
    );
    calls.push(call);
    return run;
  };
  return calls;
}

/** Latence fixe par requête d'envoi (réseau, file d'attente) : attente asynchrone avant le traitement au point. */
function fixedLatency(authority: PointAuthority, ms: () => number): void {
  const push = authority.push.bind(authority);
  authority.push = async (account, body, gone) => {
    await new Promise((r) => setTimeout(r, ms()));
    return push(account, body, gone);
  };
}

const count = (x: BackendApp, sql: string, ...params: unknown[]) => x.requireSession().db.get<{ n: number }>(sql, ...params)!.n;
const logged = (s: Setup) => count(s.p, 'SELECT COUNT(*) AS n FROM sync_authority_log');
const pendingOps = (s: Setup, a: BackendApp = s.a) => count(a, `SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`);

/** Opérations brutes `items.create` du nœud de A (comme un poste les envoie). */
function rawOps(s: Setup, n: number, title: string) {
  return Array.from({ length: n }, (_, i) => ({
    id: newId(),
    method: 'items.create',
    params: { projectId: s.alphaId, typeKey: 'action', title: `${title} ${i}` },
    createdIds: [newId()],
    baseRevs: {},
    accountId: s.camilleId,
    accountName: 'Camille',
    hlc: formatHlc({ wall: Date.now(), counter: i, node: s.node }),
    at: new Date().toISOString(),
    node: s.node,
  }));
}

/** `POST /v1/ops` par une vraie connexion HTTP ; `abortAfterMs` : le client ferme la connexion avant la réponse. */
function postOps(s: Setup, ops: unknown[], abortAfterMs?: number): Promise<{ status: number; body: { results: { id: string; status: string; seq?: number | null; original?: string }[] } } | 'abandonné'> {
  return new Promise((resolve, reject) => {
    const controller = new AbortController();
    const body = JSON.stringify({ node: s.node, ops });
    const u = new URL(`${s.url}/v1/ops`);
    const req = httpRequest({ host: u.hostname, port: Number(u.port), path: u.pathname, method: 'POST', headers: { authorization: `Bearer ${s.token}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }, signal: controller.signal }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
    });
    req.on('error', (e) => (controller.signal.aborted ? resolve('abandonné') : reject(e)));
    if (abortAfterMs !== undefined) setTimeout(() => controller.abort(), abortAfterMs);
    req.end(body);
  });
}

describe('point : main rendue entre deux opérations (départ du poste observé, autres requêtes servies)', () => {
  it('poste qui abandonne sa requête : le point s’arrête avant la fin du lot ; le renvoi termine sans perte ni doublon appliqué', async () => {
    const s = await setup();
    const errors = vi.spyOn(console, 'error');
    slowCommits(s.p, () => 100);
    const ops = rawOps(s, 40, 'Abandon');
    // 40 opérations à 100 ms : 4 s au point ; le client abandonne après 1 s (connexion fermée, aucune réponse lue).
    expect(await postOps(s, ops, 1_000)).toBe('abandonné');
    // Renvoi des mêmes opérations : servi après l'arrêt du lot abandonné (`exclusive`), dans l'ordre.
    const again = await postOps(s, ops);
    if (again === 'abandonné') throw new Error('renvoi abandonné');
    expect(again.status).toBe(200);
    const statuses = again.body.results.map((r) => r.status);
    const done = statuses.filter((x) => x === 'duplicate').length;
    // Le lot abandonné s'est arrêté avant la fin : des opérations traitées (au journal), d'autres sans aucune trace.
    expect(done).toBeGreaterThan(0);
    expect(done).toBeLessThan(ops.length);
    // Traitées d'abord, dans l'ordre du lot : doublons (issue d'origine « appliquée »), puis appliquées par le renvoi.
    expect(statuses).toEqual([...Array<string>(done).fill('duplicate'), ...Array<string>(ops.length - done).fill('applied')]);
    expect(again.body.results.filter((r) => r.status === 'duplicate').every((r) => r.original === 'applied')).toBe(true);
    expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => m.startsWith('[point] Envoi abandonné par le poste'))).toEqual([
      `[point] Envoi abandonné par le poste avant la réponse : ${done > 1 ? `${done} opérations traitées` : `${done} opération traitée`} sur 40, les suivantes seront renvoyées.`,
    ]);
    // Aucune perte, aucun doublon appliqué : 40 lignes au journal, 40 objets, numéros d'ordre distincts et croissants.
    expect(logged(s)).toBe(40);
    expect(count(s.p, `SELECT COUNT(*) AS n FROM items WHERE title LIKE 'Abandon %'`)).toBe(40);
    const seqs = again.body.results.map((r) => r.seq!);
    expect(new Set(seqs).size).toBe(40);
    expect([...seqs].sort((x, y) => x - y)).toEqual(seqs);
    const order = s.p.requireSession().db.all<{ id: string }>('SELECT id FROM sync_authority_log ORDER BY seq').map((r) => r.id);
    expect(order).toEqual(ops.map((o) => o.id));
  }, 60_000);

  it('pendant un long lot, le point sert la santé et le tirage (état validé, préfixe du lot dans l’ordre)', async () => {
    const s = await setup();
    slowCommits(s.p, () => 100);
    const ops = rawOps(s, 30, 'Long');
    const calls = recordPushes(s.authority);
    const run = postOps(s, ops);
    // Une minuterie de 300 ms ne peut échoir que si le point rend la main pendant son lot (3 s).
    await new Promise((r) => setTimeout(r, 300));
    const health = await fetch(`${s.url}/v1/health`, { headers: { authorization: `Bearer ${BOOT}` } });
    expect(health.status).toBe(200);
    const pulled = (await (await fetch(`${s.url}/v1/ops?after=0`, { headers: { authorization: `Bearer ${s.token}` } })).json()) as { ops: { id: string }[] };
    const during = logged(s);
    expect(calls[0]!.outcome).toBe('en cours');
    expect(during).toBeGreaterThan(0);
    expect(during).toBeLessThan(ops.length);
    // Tirage servi au milieu du lot : seulement des opérations validées, préfixe exact du lot, dans son ordre.
    const ids = pulled.ops.map((o) => o.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).toEqual(ops.slice(0, ids.length).map((o) => o.id));
    const done = await run;
    if (done === 'abandonné') throw new Error('envoi abandonné');
    expect(done.body.results.map((r) => r.status)).toEqual(Array<string>(30).fill('applied'));
    expect(logged(s)).toBe(30);
  }, 60_000);
});

describe('poste : lot renvoyé, réduit de moitié, sur délai dépassé (protocole et délai par requête inchangés)', () => {
  it('point lent : délais dépassés, même début de file renvoyé en lots plus petits ; tout envoyé une fois, dans l’ordre, états exacts', async () => {
    const s = await setup();
    for (let i = 0; i < 60; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Lent ${i}` });
    // Délai par requête réduit pour l'essai (30 s dans le produit) ; 100 ms par opération : 60 opérations = 3 × le délai.
    SYNC_PUSH.timeoutMs = 2_000;
    slowCommits(s.p, () => 100);
    const calls = recordPushes(s.authority);
    const local = s.a.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops ORDER BY local_seq').map((r) => r.id);
    expect(local).toHaveLength(60);
    const run = await s.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 60, refused: 0, waiting: 0 });
    await Promise.all(calls.map((c) => c.settled));
    // Premier lot : forme d'avant (toutes les opérations, ≤ MAX_PUSH_OPS) ; abandonné par le poste, arrêté par le point.
    expect(calls[0]!.ids).toEqual(local);
    expect(calls[0]!.outcome).toBe('abandonné');
    const abandoned = calls.filter((c) => c.outcome === 'abandonné');
    expect(abandoned.length).toBeGreaterThanOrEqual(1);
    expect(abandoned.length).toBeLessThanOrEqual(SYNC_PUSH.retries);
    for (let i = 0; i < calls.length; i++) {
      const c = calls[i]!;
      expect(c.outcome === 'rendu' || c.outcome === 'abandonné').toBe(true);
      expect(c.ids.length).toBeLessThanOrEqual(MAX_PUSH_OPS);
      // Chaque requête est une tranche contiguë de la file du poste, dans son ordre.
      const from = local.indexOf(c.ids[0]!);
      expect(c.ids).toEqual(local.slice(from, from + c.ids.length));
      // Après un délai dépassé : même début de file, lot réduit de moitié.
      if (i > 0 && calls[i - 1]!.outcome === 'abandonné') {
        expect(c.ids[0]).toBe(calls[i - 1]!.ids[0]);
        expect(c.ids.length).toBe(Math.max(1, Math.floor(calls[i - 1]!.ids.length / 2)));
      }
    }
    // Rien de perdu, rien appliqué deux fois, ordre du poste gardé au point.
    expect(logged(s)).toBe(60);
    expect(count(s.p, `SELECT COUNT(*) AS n FROM items WHERE title LIKE 'Lent %'`)).toBe(60);
    expect(s.p.requireSession().db.all<{ id: string }>('SELECT id FROM sync_authority_log ORDER BY seq').map((r) => r.id)).toEqual(local);
    // États du poste : toutes appliquées, numéros du point distincts.
    expect(count(s.a, `SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'applied' AND point_seq IS NOT NULL`)).toBe(60);
    expect(count(s.a, `SELECT COUNT(DISTINCT point_seq) AS n FROM sync_ops`)).toBe(60);
  }, 120_000);

  it('borne des reprises atteinte, puis arrêt de l’application : rien d’écrit au poste avant une réponse, opérations « à envoyer » ; renvoi complet ensuite', async () => {
    const s = await setup();
    for (let i = 0; i < 30; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Arret ${i}` });
    Object.assign(SYNC_PUSH, { timeoutMs: 1_000, retries: 0 });
    slowCommits(s.p, () => 100);
    const calls = recordPushes(s.authority);
    const run = await s.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: false, sent: 0, refused: 0, message: expect.stringMatching(/^Le point n’a pas répondu à temps \(1 dépassement du délai de 1 s pendant cet envoi\) : envoi interrompu, à reprendre/) });
    await Promise.all(calls.map((c) => c.settled));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.outcome).toBe('abandonné');
    const done = logged(s);
    expect(done).toBeGreaterThan(0);
    expect(done).toBeLessThan(30);
    // Aucune écriture sur le poste après un délai dépassé : les 30 restent « à envoyer », aucune tenue pour envoyée.
    expect(pendingOps(s)).toBe(30);
    expect(count(s.a, `SELECT COUNT(*) AS n FROM sync_ops WHERE state <> 'pending' OR point_seq IS NOT NULL`)).toBe(0);
    // Arrêt de l'application entre deux reprises, puis redémarrage (nouvelle application, même dossier et même coffre).
    s.a.dispose();
    Object.assign(SYNC_PUSH, PUSH_DEFAULTS);
    const a2 = env!.makeApp({ settingsDir: join(env!.root, 'reglages-a'), defaultWorkspacesDir: join(env!.root, 'espaces'), defaultUserName: 'Camille', secrets: s.secrets });
    await a2.call('workspace.open', { directory: s.dirA });
    await a2.call('access.selectAccount', { accountId: s.camilleId });
    expect(pendingOps(s, a2)).toBe(30);
    const after = await a2.call('sync.syncNow');
    expect(after).toMatchObject({ ok: true, sent: 30, refused: 0, waiting: 0 });
    // Les traitées avant l'arrêt sont revenues en doublons (jamais rejouées), les autres appliquées une fois.
    expect(calls[1]!.ids).toHaveLength(30);
    expect(logged(s)).toBe(30);
    expect(count(s.p, `SELECT COUNT(*) AS n FROM items WHERE title LIKE 'Arret %'`)).toBe(30);
    expect(count(a2, `SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'applied' AND point_seq IS NOT NULL`)).toBe(30);
    expect(count(a2, `SELECT COUNT(DISTINCT point_seq) AS n FROM sync_ops`)).toBe(30);
  }, 120_000);

  it('point qui ne répond jamais à temps : 8, 4, 2, 1, 1 opérations, puis échec dit (jamais de boucle sans progrès) ; rien perdu', async () => {
    const s = await setup();
    for (let i = 0; i < 8; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Muet ${i}` });
    SYNC_PUSH.timeoutMs = 300;
    // Latence fixe par requête au-delà du délai : le point ne commence qu'après le départ du poste (aucune opération).
    fixedLatency(s.authority, () => 450);
    const calls = recordPushes(s.authority);
    const run = await s.a.call('sync.syncNow');
    const ended = Date.now();
    expect(run).toMatchObject({ ok: false, sent: 0, message: expect.stringMatching(/^Le point n’a pas répondu à temps, même pour une seule opération \(deux fois de suite, /) });
    expect(calls.map((c) => c.ids.length)).toEqual([8, 4, 2, 1, 1]);
    // Phase d'envoi bornée : 5 requêtes de 300 ms à la suite, rien d'écrit entre elles (latence de 450 ms en tête).
    expect(ended - calls[0]!.at).toBeLessThan(5 * 300 + 2_000);
    await new Promise((r) => setTimeout(r, 600));
    await Promise.all(calls.map((c) => c.settled));
    expect(logged(s)).toBe(0);
    expect(pendingOps(s)).toBe(8);
  }, 60_000);

  it('autre échec qu’un délai dépassé (erreur du point) : aucun renvoi, échec dit comme avant', async () => {
    const s = await setup();
    for (let i = 0; i < 5; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Panne ${i}` });
    let calls = 0;
    s.authority.push = async () => {
      calls += 1;
      throw new Error('panne simulée du point');
    };
    const run = await s.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: false, sent: 0, message: 'Erreur du point.' });
    expect(calls).toBe(1);
    expect(pendingOps(s)).toBe(5);
  }, 60_000);
});

/*
 * Cas de la relecture : latence fixe par requête au moins égale au quart du délai (7,5 s pour 30 s). Calcul, 2000
 * opérations, latence fixe L = 8 s, 50 ms par opération au point :
 *   - avant tout correctif : 10 lots de 200, 8 + 200 × 0,05 = 18 s chacun, 180 s ;
 *   - correctif refusé (cadence visée de 7,5 s) : premier lot de 10 en 8,5 s → 8, puis 7, … → 1 opération par lot, sans
 *     retour : 1963 requêtes, 263 min (chiffres de la relecture) ;
 *   - ici : la taille ne baisse que sur un délai dépassé (18 s < 30 s : jamais) → 10 requêtes de 200, 180 s.
 *   Si L + 200 × c dépasse le délai (L = 8 s, c = 120 ms : 32 s), un dépassement ramène le lot à 100 (20 s, tenu) : 1 délai
 *   dépassé puis 20 requêtes au plus ; la taille ne baisse plus (tenue sous le délai), la file avance d'au moins un lot par
 *   requête. Bornes dures en tout cas : `SYNC_PUSH.retries` délais dépassés et `SYNC_PUSH.phaseMs` par envoi.
 * Essai à petite échelle (relecture de sync-timeout-v2 : 451 créations réelles dépassaient le plafond de 10 min sous un
 * disque lent émulé) : même logique, lots ordinaires de 20 (`SYNC_PUSH.maxOps`, essais seulement) au lieu de 200 ;
 * 41 opérations, délai T de 2 s sous Linux, latence fixe T/4 + 100 ms : 3 requêtes (20, 20, 1), aucun délai dépassé. Le
 * correctif refusé, rejoué hors dépôt sur 120 opérations, en faisait 93. T est agrandi sur une machine dont le point met
 * plus de temps à rejouer un lot (étalonnage sur 10, disque lent sous Windows) : sans cela, un délai dépassé légitime
 * (cas L20) ferait échouer un essai qui porte sur la latence fixe.
 */
describe('cas de la relecture : latence fixe par requête ≥ un quart du délai, aucun effondrement', () => {
  it('41 opérations, lots de 20, latence fixe d’un quart du délai et plus : 3 requêtes (20, 20, 1), aucun délai dépassé, durée bornée', async () => {
    SYNC_PUSH.maxOps = 20;
    const s = await setup();
    // Étalonnage : rejeu au point d'un lot de 10 créations sur cette machine, sans latence ajoutée ; deux fois ce temps
    // estime le coût au point d'un lot de 20 (majoré de moitié ci-dessous).
    for (let i = 0; i < 10; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Etalon ${i}` });
    const probe = recordPushes(s.authority);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 10 });
    await Promise.all(probe.map((c) => c.settled));
    const cost = 2 * Math.max(...probe.map((c) => c.end - c.at));
    for (let i = 0; i < 41; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Fixe ${i}` });
    // T tel que latence (T/4 + 100 ms) + 1,5 × coût tienne dans 90 % de T ; 2 s au moins (Linux : 2 s).
    SYNC_PUSH.timeoutMs = Math.max(2_000, Math.ceil((1.5 * cost + 100) / 0.65));
    const latency = SYNC_PUSH.timeoutMs / 4 + 100;
    expect(latency).toBeGreaterThanOrEqual(SYNC_PUSH.timeoutMs / 4);
    fixedLatency(s.authority, () => latency);
    const calls = recordPushes(s.authority);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 41, refused: 0, waiting: 0 });
    await Promise.all(calls.map((c) => c.settled));
    expect(calls.map((c) => c.ids.length)).toEqual([20, 20, 1]);
    expect(calls.every((c) => c.outcome === 'rendu')).toBe(true);
    // Phase d'envoi bornée : 3 requêtes, chacune sous le délai (latence comprise), plus l'écriture des réponses au poste.
    for (const c of calls) expect(c.end - c.at).toBeLessThan(SYNC_PUSH.timeoutMs);
    expect(calls[2]!.end - calls[0]!.at).toBeLessThan(3 * SYNC_PUSH.timeoutMs + 5_000);
    expect(logged(s)).toBe(51);
  }, 120_000);
});

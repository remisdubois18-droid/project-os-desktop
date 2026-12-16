/**
 * Lot X3, corrections de la relance 1 de la mission 2 (revue du moment C, M2-N-1 à M2-N-11) : accès au réseau local
 * accordé par origine, mise à jour qui élargit une origine accordée, durée suspendue pendant le choix d'un fichier,
 * en-têtes rendus non masqués, effet tracé « effectué, résultat retenu », fichiers du système et des espaces du poste
 * refusés, longueur du corps annoncée, corps trop gros refusé par le courtier, et essais qui détectent les mutations
 * MX9, MX10, MX15, MX21, MX22, MX24.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation) ; le transport réel (`pinnedFetch`) est éprouvé avec des
 * serveurs locaux (TCP, HTTPS à certificat de test) et une résolution simulée, jamais Internet. La durée suspendue avec
 * l'hôte isolé réel est vérifiée par `tests/e2e/extensions-host.spec.ts` (choix en 12 s).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as createHttpsServer } from 'node:https';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { pinnedFetch, registerExtensionFetch, type AddressRefusal, type LookupFn } from '../../src/backend/modules/extensions/network';
import type { ExtensionScope } from '../../src/core/contracts/api/extensions';
import { CHOICE_WAIT_MAX_MS, DEFAULT_RUN_LIMITS, NETWORK_REQUEST_BODY_MAX_BYTES } from '../../src/core/extensions';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

/** openssl du PATH, sinon celui de Git pour Windows, sinon `null` (certificat de test de M2-N-9). */
const OPENSSL: string | null = (() => {
  if (spawnSync('openssl', ['version'], { stdio: 'ignore' }).status === 0) return 'openssl';
  if (process.platform !== 'win32') return null;
  const roots = [process.env['ProgramFiles'], process.env['ProgramW6432'], 'C:\\Program Files'].filter((x): x is string => !!x);
  return roots.map((r) => join(r, 'Git', 'usr', 'bin', 'openssl.exe')).find((p) => existsSync(p)) ?? null;
})();

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
  p1 = (await app.call('projects.create', { name: 'Projet accordé', methodKey: 'builtin.simple' })).id;
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

const ID = 'exemple.lecture';
const API = 'https://api.exemple.org';
const file = (name: string) => join(env.root, name);
type Reply = { ok: boolean; data?: Record<string, unknown>; error?: { code: string; message: string } };
type Grant = { permission: string; scope: ExtensionScope; hosts?: (string | { origin: string; local?: boolean })[] };
const run = async (program: FakeHost['program']) => {
  host.program = program;
  return (await app.call('extensions.run', { id: ID })).result as Record<string, Reply>;
};

async function install(permissions: string[], grants: Grant[], extra: Parameters<typeof buildCodeExtension>[2] = {}) {
  const path = buildCodeExtension(file(`e${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions, ...extra });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants });
}

/** Serveur TCP qui compte les connexions (la poignée TLS échoue : seule la connexion compte). */
async function tcpCounter(address = '127.0.0.1', port = 0) {
  const conns: string[] = [];
  const server = createServer((s) => {
    conns.push(`${s.localAddress}`);
    s.destroy();
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, address, resolve);
  });
  return { port: (server.address() as AddressInfo).port, conns, close: () => new Promise<void>((r) => server.close(() => r())) };
}

async function tryFetch(url: string, allowLocal: boolean, lookup?: LookupFn, ms = 1500) {
  const refusal: AddressRefusal = { reason: null };
  const f = pinnedFetch(allowLocal, refusal, lookup ? { lookup } : {});
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await f(url, { method: 'GET', headers: {}, redirect: 'manual', signal: ac.signal });
    return { ok: true, status: r.status, reason: refusal.reason };
  } catch (e) {
    return { ok: false, reason: refusal.reason, error: (e as Error).message };
  } finally {
    clearTimeout(t);
  }
}

/** Transport de test : réponse JSON fixe ; `onRequest` peut agir pendant la requête. */
function fakeFetch(seen: { url: string; headers: Record<string, string>; body?: string }[], onRequest?: () => Promise<void>, responseHeaders: Record<string, string> = { 'content-type': 'application/json' }) {
  registerExtensionFetch(app, () => async (url, init) => {
    seen.push({ url, headers: init.headers, ...(init.body !== undefined ? { body: init.body as string } : {}) });
    if (onRequest) await onRequest();
    const body = new TextEncoder().encode('{"ok":true}');
    let done = false;
    return {
      status: 200,
      headers: { get: (n: string) => responseHeaders[n] ?? null },
      body: { getReader: () => ({ read: async () => (done ? { done: true } : ((done = true), { done: false, value: body })), cancel: async () => undefined }) },
    };
  });
}

describe('M2-N-1 : accès au réseau local accordé par origine', () => {
  it('N4 : mise à jour signée par la même clé qui déclare « local » une origine accordée : constat, accord non reconduit, 0 connexion tant que le nouvel accord n’est pas donné', async () => {
    const srv = await tcpCounter('127.0.0.1');
    const origin = `https://nas.exemple.org:${srv.port}`;
    registerExtensionFetch(app, (allowLocal, refusal) => pinnedFetch(allowLocal, refusal, { lookup: (_h, cb) => cb(null, [{ address: '127.0.0.1', family: 4 }]) }));
    const k = publisherKey();
    const fetchAdmin = async () => (await run(async (ctx) => ({ f: await ctx.call('network.fetch', { url: `${origin}/admin` }) }))).f!;
    try {
      const v1 = buildCodeExtension(file('v1.posext'), 'return 1;', { permissions: ['network.hosts'], network: { hosts: [{ url: origin }] }, sign: { key: k } });
      const i1 = await app.call('extensions.inspect', { path: v1 });
      await app.call('extensions.install', { path: v1, checksum: i1.checksum, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [origin] }] });
      expect(await fetchAdmin()).toMatchObject({ ok: false, error: { code: 'network', message: 'Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.' } });

      const v2 = buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', permissions: ['network.hosts'], network: { hosts: [{ url: origin, local: true }] }, sign: { key: k } });
      const i2 = await app.call('extensions.inspect', { path: v2 });
      // Même clé : pas de reconfirmation générale, mais l'élargissement est annoncé et exige un nouvel accord.
      expect(i2.grantsNeedReconfirmation).toBe(false);
      const widened = i2.findings.find((f) => f.code === 'network_local_widened')!;
      expect(widened.severity).toBe('warning');
      expect(widened.message).toContain(origin);
      expect(widened.message).toContain('nouvel accord explicite');
      expect(i2.permissionRequests.find((p) => p.permission === 'network.hosts')!.granted).toBe(false);
      const installed = await app.call('extensions.install', { path: v2, checksum: i2.checksum });
      const netGrants = installed.extension.grants.filter((g) => g.permission === 'network.hosts');
      expect(netGrants).toHaveLength(1);
      expect(netGrants[0]!.revokedAt).not.toBeNull();
      expect(netGrants[0]!.revokeReason).toContain('hôte local');
      expect(await fetchAdmin()).toMatchObject({ ok: false, error: { code: 'permission' } });
      expect(srv.conns).toEqual([]);

      // Nouvel accord SANS l'accès local : l'origine est accordée, le réseau local reste fermé.
      await app.call('extensions.grant', { id: ID, grant: { permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [origin] } });
      expect(await fetchAdmin()).toMatchObject({ ok: false, error: { code: 'network', message: 'Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.' } });
      expect(srv.conns).toEqual([]);

      // Nouvel accord explicite de l'accès local : la connexion a lieu, à l'adresse contrôlée.
      await app.call('extensions.grant', { id: ID, grant: { permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [{ origin, local: true }] } });
      await fetchAdmin();
      expect(srv.conns).toEqual(['127.0.0.1']);
      // Le tableau des accords porte « local ».
      const detail = await app.call('extensions.get', { id: ID });
      expect(detail.grants.filter((g) => g.revokedAt === null).map((g) => g.hosts)).toEqual([[{ origin, local: false }], [{ origin, local: true }]]);
    } finally {
      await srv.close();
    }
  });

  it('accès local refusé pour une origine non déclarée « hôte local » ; un accord « local » ne s’étend pas à une version qui ne le déclare plus', async () => {
    const path = buildCodeExtension(file('h.posext'), 'return 1;', { permissions: ['network.hosts'], network: { hosts: [{ url: API }] } });
    const i = await app.call('extensions.inspect', { path });
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [{ origin: API, local: true }] }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne déclare pas « hôte local »') });
    // Déclaré local, accordé local ; résolution locale : permise. Sans accord local : refusée (liste mixte aussi).
    const srv = await tcpCounter('127.0.0.1');
    const origin = `https://nas.exemple.org:${srv.port}`;
    registerExtensionFetch(app, (allowLocal, refusal) => pinnedFetch(allowLocal, refusal, { lookup: (_h, cb) => cb(null, [{ address: '127.0.0.1', family: 4 }]) }));
    try {
      await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [origin] }], { network: { hosts: [{ url: origin, local: true }] } });
      const r = await run(async (ctx) => ({ f: await ctx.call('network.fetch', { url: `${origin}/x` }) }));
      expect(r.f).toMatchObject({ ok: false, error: { code: 'network', message: 'Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.' } });
      expect(srv.conns).toEqual([]);
    } finally {
      await srv.close();
    }
  });
});

describe('M2-N-2 : ordre stable des accords', () => {
  it('accords donnés dans la même milliseconde : ordre des permissions', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-28T12:00:00.000Z') });
    await install(['network.hosts', 'files.choose', 'data.read'], [
      { permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [API] },
      { permission: 'files.choose', scope: { kind: 'workspace' } },
      { permission: 'data.read', scope: { kind: 'project', projectId: p1 } },
    ], { network: { hosts: [{ url: API }] } });
    const detail = await app.call('extensions.get', { id: ID });
    expect(new Set(detail.grants.map((g) => g.grantedAt)).size).toBe(1);
    expect(detail.grants.map((g) => g.permission)).toEqual(['data.read', 'files.choose', 'network.hosts']);
  });
});

describe('M2-N-4 : attente du choix d’un fichier', () => {
  it('décompte suspendu pendant le dialogue, repris après ; choix au-delà de la limite propre : abandonné, rien n’est lu', async () => {
    await install(['files.choose'], [{ permission: 'files.choose', scope: { kind: 'workspace' } }]);
    const chosen = file('note.txt');
    writeFileSync(chosen, 'CONTENU');
    let pausedDuringDialog = -1;
    app.registerHandlers({ 'shell.chooseFile': () => ((pausedDuringDialog = host.paused), chosen) }, { override: true });
    const ok = await run(async (ctx) => ({ f: await ctx.call('files.choose', {}) }));
    expect(ok.f).toMatchObject({ ok: true, data: { chosen: true } });
    expect(pausedDuringDialog).toBe(1);
    expect(host.clockEvents).toEqual(['pause', 'reprise']);
    expect(host.paused).toBe(0);

    // Personne qui ne choisit pas : limite propre du choix (CHOICE_WAIT_MAX_MS), puis refus clair et reprise du décompte.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let asked = false;
    let late: ((p: string) => void) | null = null;
    app.registerHandlers({ 'shell.chooseFile': () => ((asked = true), new Promise<string>((r) => (late = r))) }, { override: true });
    host.program = async (ctx) => ({ f: await ctx.call('files.choose', {}) });
    const running = app.call('extensions.run', { id: ID });
    while (!asked) await new Promise((r) => setImmediate(r));
    expect(host.paused).toBe(1);
    vi.advanceTimersByTime(CHOICE_WAIT_MAX_MS - 1);
    await new Promise((r) => setImmediate(r));
    expect(host.paused).toBe(1);
    vi.advanceTimersByTime(2);
    const r = (await running).result as Record<string, Reply>;
    expect(r.f).toMatchObject({ ok: false, error: { code: 'limit', message: expect.stringContaining(`${CHOICE_WAIT_MAX_MS / 1000} s`) } });
    expect(host.paused).toBe(0);
    late!(chosen);
    const act = await app.call('extensions.activity', { id: ID });
    expect(JSON.stringify(act)).not.toContain('CONTENU');
  });
});

describe('M2-N-5, M2-N-9, M2-N-10, MX22, MX24 : requêtes réseau par le courtier', () => {
  it('en-têtes rendus tels que reçus (masqués seulement au journal) ; identifiant dans l’adresse refusé ; corps trop gros : refus clair ; 20 requêtes au plus', async () => {
    const seen: { url: string; headers: Record<string, string>; body?: string }[] = [];
    fakeFetch(seen, undefined, { 'content-type': 'application/json', location: 'https://api.exemple.org/suite' });
    await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [API] }], { network: { hosts: [{ url: API }] } });
    const big = 'x'.repeat(NETWORK_REQUEST_BODY_MAX_BYTES + 1);
    const r = await run(async (ctx) => {
      const out: Record<string, unknown> = {
        // Valeurs envoyées identiques aux en-têtes rendus : rien n'est masqué dans la réponse (M2-N-5).
        headers: await ctx.call('network.fetch', { url: `${API}/a`, headers: { accept: 'application/json', 'x-suite': 'https://api.exemple.org/suite' } }),
        userinfo: await ctx.call('network.fetch', { url: 'https://moi:secret@api.exemple.org/x' }),
        body: await ctx.call('network.fetch', { url: `${API}/b`, method: 'POST', body: big }),
        okBody: await ctx.call('network.fetch', { url: `${API}/c`, method: 'POST', body: 'é'.repeat(100) }),
      };
      for (let n = 0; n < 20; n++) out[`n${n}`] = await ctx.call('network.fetch', { url: `${API}/n` });
      return out;
    });
    expect(r.headers).toMatchObject({ ok: true, data: { headers: { 'content-type': 'application/json', location: 'https://api.exemple.org/suite' } } });
    // MX22 : identifiant dans l'adresse refusé au courtier, avant toute requête.
    expect(r.userinfo).toMatchObject({ ok: false, error: { code: 'network', message: expect.stringContaining('identifiant') } });
    expect(seen.some((s) => s.url.includes('moi'))).toBe(false);
    // M2-N-10 : corps nettement sous la limite des messages de l'hôte ; au-delà, refus clair du courtier.
    expect(NETWORK_REQUEST_BODY_MAX_BYTES * 2).toBeLessThanOrEqual(DEFAULT_RUN_LIMITS.maxMessageBytes);
    expect(r.body).toMatchObject({ ok: false, error: { code: 'limit', message: expect.stringContaining(`${NETWORK_REQUEST_BODY_MAX_BYTES / 1024} Kio`) } });
    expect(r.okBody!.ok).toBe(true);
    // MX24 : 20 requêtes au plus par exécution (2 déjà envoyées ; les refus avant envoi ne comptent pas) : les
    // suivantes sont refusées, aucune n'est envoyée.
    expect(seen).toHaveLength(20);
    expect(r.n17).toMatchObject({ ok: true });
    expect(r.n18).toMatchObject({ ok: false, error: { code: 'limit', message: expect.stringContaining('20 requêtes') } });
    expect(r.n19).toMatchObject({ ok: false, error: { code: 'limit' } });
    // Journal : valeurs d'en-têtes envoyées jamais écrites.
    const act = await app.call('extensions.activity', { id: ID });
    expect(JSON.stringify(act)).not.toContain('secret');
  });

  // D-373 (poste de rémis) : openssl n'est pas toujours dans le PATH sous Windows ; celui de Git pour Windows est cherché
  // ensuite. Sans aucun openssl, l'essai s'ignore avec ce motif (il tourne sous Linux et sur les machines GitHub).
  it.skipIf(!OPENSSL)('M2-N-9 : longueur du corps annoncée par le transport réel (HTTPS, certificat de test), jamais « par morceaux »', async () => {
    const dir = file('tls');
    mkdirSync(dir);
    execFileSync(OPENSSL!, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem'), '-days', '1', '-subj', '/CN=nas.exemple.org', '-addext', 'subjectAltName=DNS:nas.exemple.org'], { stdio: 'ignore' });
    const cert = readFileSync(join(dir, 'c.pem'));
    const got: { headers: Record<string, unknown>; body: string }[] = [];
    const server = createHttpsServer({ key: readFileSync(join(dir, 'k.pem')), cert }, (req, res) => {
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString('utf8')));
      req.on('end', () => {
        got.push({ headers: req.headers, body });
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.end('reçu');
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const origin = `https://nas.exemple.org:${(server.address() as AddressInfo).port}`;
    registerExtensionFetch(app, (allowLocal, refusal) => pinnedFetch(allowLocal, refusal, { lookup: (_h, cb) => cb(null, [{ address: '127.0.0.1', family: 4 }]), ca: cert }));
    try {
      await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [{ origin, local: true }] }], { network: { hosts: [{ url: origin, local: true }] } });
      const r = await run(async (ctx) => ({
        f: await ctx.call('network.fetch', { url: `${origin}/x`, method: 'POST', body: 'données é', headers: { 'Content-Length': '1', 'Transfer-Encoding': 'chunked' } }),
      }));
      expect(r.f).toMatchObject({ ok: true, data: { status: 200, text: 'reçu' } });
      expect(got).toHaveLength(1);
      expect(got[0]!.headers['content-length']).toBe(String(Buffer.byteLength('données é', 'utf8')));
      expect(got[0]!.headers).not.toHaveProperty('transfer-encoding');
      expect(got[0]!.body).toBe('données é');
    } finally {
      server.close();
    }
  });
});

describe('M2-N-6 : capacité à effet dont l’accord est retiré pendant l’appel', () => {
  it('requête envoyée puis accord retiré : tracée « effectué, résultat retenu », résultat non transmis', async () => {
    const installed = await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [API] }], { network: { hosts: [{ url: API }] } });
    const grantId = installed.extension.grants[0]!.id;
    const seen: { url: string; headers: Record<string, string> }[] = [];
    fakeFetch(seen, async () => {
      await app.call('extensions.revoke', { id: ID, grantId, reason: 'essai' });
    });
    let reply: Reply | null = null;
    host.program = async (ctx) => {
      reply = (await ctx.call('network.fetch', { url: `${API}/effet` })) as Reply;
      return reply;
    };
    await app.call('extensions.run', { id: ID });
    await host.programDone;
    expect(seen).toHaveLength(1);
    expect(reply).toMatchObject({ ok: false, error: { message: expect.stringContaining('effectué') } });
    expect(JSON.stringify(reply)).not.toContain('"ok":true}');
    const act = await app.call('extensions.activity', { id: ID });
    const call = act.calls.find((c) => c.capability === 'network.fetch')!;
    expect(call).toMatchObject({ allowed: true, code: 'result_withheld', message: expect.stringContaining('Effectué, résultat retenu') });
  });
});

describe('M2-N-8 : fichier choisi', () => {
  it('/proc, /sys, /dev et fichiers non ordinaires refusés ; fichier d’un autre espace du poste refusé ; titre présenté comme texte de l’extension', async () => {
    const titles: string[] = [];
    let chosen: string | null = null;
    app.registerHandlers({ 'shell.chooseFile': (p: { title?: string } | undefined) => (titles.push(p?.title ?? ''), chosen) }, { override: true });
    // Fichier dans l'espace « espace » (récent), puis un autre espace ouvert : le premier reste un espace du poste.
    const other = join(env.workspacesDir, 'espace', 'donnees.txt');
    writeFileSync(other, 'AUTRE-ESPACE');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'second'), name: 'Second' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
    registerExtensionHost(app, host);
    await install(['files.choose'], [{ permission: 'files.choose', scope: { kind: 'workspace' } }]);
    const attempts = process.platform === 'linux' ? ['/proc/self/status', '/proc/self/environ', '/sys/kernel/uevent_seqnum', '/dev/null', '/dev/zero', other] : [other];
    const results: Record<string, Reply> = {};
    for (let n = 0; n < attempts.length; n += 3) {
      const batch = attempts.slice(n, n + 3);
      const r = await run(async (ctx) => {
        const out: Record<string, Reply> = {};
        for (const a of batch) {
          chosen = a;
          out[a] = (await ctx.call('files.choose', { title: 'Choisir\u0007 l’export\nOFFICIEL de l’application' })) as Reply;
        }
        return out;
      });
      Object.assign(results, r);
    }
    for (const a of attempts) expect(results[a], a).toMatchObject({ ok: false, error: { code: 'file' } });
    if (process.platform === 'linux') expect(results['/proc/self/status']!.error!.message).toContain('/proc');
    expect(results[other]!.error!.message).toContain('espace de travail du poste');
    expect(JSON.stringify(results)).not.toContain('AUTRE-ESPACE');
    expect(titles[0]).toBe('Extension « Lecture d’un projet (exemple) » — choisir un fichier à lui remettre ; texte de l’extension : « Choisir  l’export OFFICIEL de l’application »');
  });
});

describe('MX9, MX10 : adresse contrôlée par le transport réel', () => {
  it('adresse littérale locale refusée sans résolution, aucune connexion ; liste résolue mixte refusée quelle que soit la position', async () => {
    const srv = await tcpCounter('127.0.0.1');
    const P = srv.port;
    try {
      // MX9 : une adresse littérale ne passe pas par la résolution ; elle est contrôlée elle-même.
      const publicLookup: LookupFn = (_h, cb) => cb(null, [{ address: '93.184.216.34', family: 4 }]);
      for (const u of [`https://127.0.0.1:${P}/`, `https://[::ffff:127.0.0.1]:${P}/`]) {
        expect(await tryFetch(u, false, publicLookup), u).toMatchObject({ ok: false, reason: expect.stringContaining('boucle locale') });
      }
      // MX10 : chaque adresse rendue est contrôlée, pas seulement la première.
      for (const list of [
        [{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }],
        [{ address: '127.0.0.1', family: 4 }, { address: '93.184.216.34', family: 4 }],
      ]) {
        expect(await tryFetch(`https://mixte.exemple.org:${P}/`, false, (_h, cb) => cb(null, list))).toMatchObject({ ok: false, reason: expect.stringContaining('boucle locale') });
      }
      expect(srv.conns).toEqual([]);
    } finally {
      await srv.close();
    }
  });
});

describe('MX15, MX21 : plafond et manifeste', () => {
  it('plafond resserré pendant une exécution : elle est arrêtée', async () => {
    await install(['data.read'], [{ permission: 'data.read', scope: { kind: 'project', projectId: p1 } }]);
    let release: () => void = () => undefined;
    host.program = () => new Promise((r) => (release = () => r(null)));
    const running = app.call('extensions.run', { id: ID });
    while (host.requests.length === 0) await new Promise((r) => setImmediate(r));
    const p2 = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: [{ permission: 'data.read', scope: { kind: 'project', projectId: p2 } }] });
    const r = await running;
    release();
    expect(r.run.outcome).toBe('stopped');
    expect(r.run.message).toContain('plafond');
  });

  it('hôte déclaré en http:// (même local) : refusé au manifeste, « HTTPS seulement »', async () => {
    for (const url of ['http://localhost:8080', 'http://127.0.0.1:11434', 'http://nas.exemple.lan']) {
      const i = await app.call('extensions.inspect', {
        path: buildCodeExtension(file(`m${Math.random()}.posext`), 'return 1;', { permissions: ['network.hosts'], network: { hosts: [{ url, local: true }] } }),
      });
      const f = i.findings.filter((x) => x.severity === 'blocking');
      expect(f.map((x) => x.code), url).toEqual(['network']);
      expect(f[0]!.message, url).toContain('HTTPS seulement');
    }
  });
});

describe('M2R1-N-1 à M2R1-N-4 (relance 2 de la mission 2)', () => {
  const k = publisherKey();
  const localFetch = () =>
    registerExtensionFetch(app, (allowLocal, refusal) => pinnedFetch(allowLocal, refusal, { lookup: (_h, cb) => cb(null, [{ address: '127.0.0.1', family: 4 }]) }));
  const version = (name: string, v: string, origin: string, local: boolean) =>
    buildCodeExtension(file(name), `return "${v}";`, { version: v, permissions: ['network.hosts'], network: { hosts: [{ url: origin, local }] }, sign: { key: k } });
  const fetchOnce = async (origin: string) => (await run(async (ctx) => ({ f: await ctx.call('network.fetch', { url: `${origin}/x` }) }))).f!;

  it('A8 : déclaration « local » inchangée, accord sans accès local : aucun constat, rien retiré, exécutions non arrêtées', async () => {
    const origin = 'https://nas.exemple.org';
    const v1 = version('a8-1.posext', '1.0.0', origin, true);
    const i1 = await app.call('extensions.inspect', { path: v1 });
    await app.call('extensions.install', { path: v1, checksum: i1.checksum, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [origin] }] });
    let release: () => void = () => undefined;
    host.program = () => new Promise((r) => (release = () => r('fini')));
    const running = app.call('extensions.run', { id: ID });
    while (host.requests.length === 0) await new Promise((r) => setImmediate(r));
    const v2 = version('a8-2.posext', '1.1.0', origin, true);
    const i2 = await app.call('extensions.inspect', { path: v2 });
    expect(i2.findings.map((f) => f.code)).not.toContain('network_local_widened');
    expect(i2.permissionRequests.find((p) => p.permission === 'network.hosts')!.granted).toBe(true);
    const r = await app.call('extensions.install', { path: v2, checksum: i2.checksum });
    expect(r.extension.grants.filter((g) => g.revokedAt === null).map((g) => g.hosts)).toEqual([[{ origin, local: false }]]);
    release();
    expect((await running).run.outcome).toBe('completed');
  });

  it('A7 : « local » retiré puis rajouté : redemandé malgré l’accord « local » ancien ; 1, 1 puis toujours 1 connexion', async () => {
    const srv = await tcpCounter('127.0.0.1');
    const origin = `https://nas.exemple.org:${srv.port}`;
    localFetch();
    try {
      const v1 = version('a7-1.posext', '1.0.0', origin, true);
      const i1 = await app.call('extensions.inspect', { path: v1 });
      await app.call('extensions.install', { path: v1, checksum: i1.checksum, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [{ origin, local: true }] }] });
      await fetchOnce(origin);
      expect(srv.conns).toHaveLength(1);
      // 2.0.0 ne déclare plus « local » : aucun élargissement, l'accord reste, la boucle locale est refusée.
      const v2 = version('a7-2.posext', '2.0.0', origin, false);
      const i2 = await app.call('extensions.inspect', { path: v2 });
      expect(i2.findings.map((f) => f.code)).not.toContain('network_local_widened');
      await app.call('extensions.install', { path: v2, checksum: i2.checksum });
      expect(await fetchOnce(origin)).toMatchObject({ ok: false, error: { code: 'network', message: 'Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.' } });
      expect(srv.conns).toHaveLength(1);
      // 3.0.0 redéclare « local » : la version en service ne le déclare pas → nouvel accord exigé, accord ancien retiré.
      const v3 = version('a7-3.posext', '3.0.0', origin, true);
      const i3 = await app.call('extensions.inspect', { path: v3 });
      expect(i3.findings.find((f) => f.code === 'network_local_widened')?.severity).toBe('warning');
      const r3 = await app.call('extensions.install', { path: v3, checksum: i3.checksum });
      expect(r3.extension.grants.filter((g) => g.revokedAt === null)).toEqual([]);
      expect(await fetchOnce(origin)).toMatchObject({ ok: false, error: { code: 'permission' } });
      expect(srv.conns).toHaveLength(1);
    } finally {
      await srv.close();
    }
  });

  it('A1 (MN6) : mise à jour élargie installée pendant une exécution : exécution arrêtée', async () => {
    const origin = 'https://nas.exemple.org';
    const v1 = version('a1-1.posext', '1.0.0', origin, false);
    const i1 = await app.call('extensions.inspect', { path: v1 });
    await app.call('extensions.install', { path: v1, checksum: i1.checksum, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [origin] }] });
    let release: () => void = () => undefined;
    host.program = () => new Promise((r) => (release = () => r(null)));
    const running = app.call('extensions.run', { id: ID });
    while (host.requests.length === 0) await new Promise((r) => setImmediate(r));
    const v2 = version('a1-2.posext', '1.1.0', origin, true);
    const i2 = await app.call('extensions.inspect', { path: v2 });
    await app.call('extensions.install', { path: v2, checksum: i2.checksum });
    const r = await running;
    release();
    expect(r.run.outcome).toBe('stopped');
    expect(r.run.message).toContain('hôte local');
  });

  it('A2 (MN3) : accord enregistré au format ancien (liste de chaînes) : lu « non local », boucle locale refusée, 0 connexion', async () => {
    const srv = await tcpCounter('127.0.0.1');
    const origin = `https://nas.exemple.org:${srv.port}`;
    localFetch();
    try {
      await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [{ origin, local: true }] }], { network: { hosts: [{ url: origin, local: true }] } });
      app.currentSession!.db.run('UPDATE extension_grants SET hosts = ? WHERE permission = ?', JSON.stringify([origin]), 'network.hosts');
      expect((await app.call('extensions.get', { id: ID })).grants[0]!.hosts).toEqual([{ origin, local: false }]);
      expect(await fetchOnce(origin)).toMatchObject({ ok: false, error: { code: 'network', message: 'Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.' } });
      expect(srv.conns).toEqual([]);
    } finally {
      await srv.close();
    }
  });

  it('MN5 : accord « local » retiré pendant la requête (un accord non local reste) : résultat retenu, tracé « effectué »', async () => {
    const origin = 'https://nas.exemple.org';
    const installed = await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [origin] }], { network: { hosts: [{ url: origin, local: true }] } });
    const detail = await app.call('extensions.grant', { id: ID, grant: { permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [{ origin, local: true }] } });
    const localGrant = detail.grants.find((g) => g.hosts?.[0]?.local === true)!;
    expect(installed.extension.grants).toHaveLength(1);
    const seen: { url: string; headers: Record<string, string> }[] = [];
    let seenAllowLocal: boolean | null = null;
    registerExtensionFetch(app, (allowLocal) => {
      seenAllowLocal = allowLocal;
      return async (url, init) => {
        seen.push({ url, headers: init.headers });
        // Le retrait ne vise que l'accord « local » : il ne retire pas la permission, l'exécution continue.
        app.currentSession!.db.run('UPDATE extension_grants SET revoked_at = ?, revoked_by = ?, revoke_reason = ? WHERE id = ?', new Date().toISOString(), 'essai', 'essai', localGrant.id);
        const body = new TextEncoder().encode('RESULTAT-LOCAL');
        let done = false;
        return {
          status: 200,
          headers: { get: (n: string) => (n === 'content-type' ? 'text/plain' : null) },
          body: { getReader: () => ({ read: async () => (done ? { done: true } : ((done = true), { done: false, value: body })), cancel: async () => undefined }) },
        };
      };
    });
    const r = await fetchOnce(origin);
    expect(seenAllowLocal).toBe(true);
    expect(seen).toHaveLength(1);
    expect(r).toMatchObject({ ok: false, error: { code: 'permission', message: expect.stringContaining('effectué') } });
    expect(JSON.stringify(r)).not.toContain('RESULTAT-LOCAL');
    const act = await app.call('extensions.activity', { id: ID });
    expect(act.calls.find((c) => c.capability === 'network.fetch')).toMatchObject({ allowed: true, code: 'result_withheld' });
  });

  it('M2R1-N-2 : « origine (local) » dans le résumé du journal de l’accord', async () => {
    const origin = 'https://nas.exemple.org';
    await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [{ origin, local: true }] }], { network: { hosts: [{ url: origin, local: true }] } });
    const events = app.currentSession!.db.all<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.permission_granted'");
    expect(JSON.parse(events[0]!.data).summary).toContain(`hôtes : ${origin} (local)`);
  });

  it('M2R1-N-4 : paramètres trop volumineux en JSON (caractères échappés) : refus clair du courtier, rien envoyé', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    fakeFetch(seen);
    await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [API] }], { network: { hosts: [{ url: API }] } });
    const r = await run(async (ctx) => ({
      // 12 000 caractères de contrôle : 12 Ko en UTF-8 (sous la limite du corps), ~72 Ko une fois échappés en JSON.
      controle: await ctx.call('network.fetch', { url: `${API}/x`, method: 'POST', body: '\u0001'.repeat(12_000) }),
      entetes: await ctx.call('network.fetch', { url: `${API}/x`, headers: Object.fromEntries(Array.from({ length: 20 }, (_, n) => [`x-h${n}`, 'v'.repeat(3000)])) }),
    }));
    for (const k of ['controle', 'entetes']) expect(r[k], k).toMatchObject({ ok: false, error: { code: 'limit', message: expect.stringContaining('Paramètres trop volumineux') } });
    expect(seen).toEqual([]);
  });
});

describe('M2R3-N-1, M2R3-N-4, M2R3-N-5 : courtier, nom de capacité et borne des paramètres', () => {
  it('nom vide, 65 caractères, majuscules ou caractère de contrôle : mal formé ; 64 caractères : capacité inconnue ; journal sans contrôle', async () => {
    await install([], []);
    const r = await run(async (ctx) => ({
      vide: await ctx.call('', {}),
      n64: await ctx.call('a'.repeat(64), {}),
      n65: await ctx.call('a'.repeat(65), {}),
      majuscules: await ctx.call('Items.List', {}),
      controle: await ctx.call('items.list\u0000\u001b[31m', {}),
      // Sans NUL en tête (M2R4-N-2 : S3, S4) : C0, DEL, C1, U+202E et émojis jamais recopiés au journal.
      controleSansNul: await ctx.call('items.list\u001b[31m\u009b\u007f\u202e', {}),
      emojis: await ctx.call('items.\u{1F600}\u{1F600}', {}),
    }));
    for (const k of ['vide', 'n65', 'majuscules', 'controle', 'controleSansNul', 'emojis']) expect(r[k], k).toMatchObject({ ok: false, error: { code: 'malformed' } });
    expect(r.n64).toMatchObject({ ok: false, error: { code: 'unknown_capability' } });
    const act = await app.call('extensions.activity', { id: ID });
    for (const c of act.calls) expect(c.capability, c.capability).toMatch(/^[\x20-\x7e]*$/);
  });

  it('paramètres de 49 152 octets en JSON acceptés (jusqu’au refus de permission), 49 153 refusés avec le nombre exact', async () => {
    await install([], []);
    const sized = (target: number) => {
      const base = JSON.stringify({ url: 'https://api.exemple.org/x', body: '' }).length;
      return { url: 'https://api.exemple.org/x', body: 'a'.repeat(target - base) };
    };
    expect(Buffer.byteLength(JSON.stringify(sized(49_152)))).toBe(49_152);
    const r = await run(async (ctx) => ({ exact: await ctx.call('network.fetch', sized(49_152)), plus1: await ctx.call('network.fetch', sized(49_153)) }));
    expect(r.exact).toMatchObject({ ok: false, error: { code: 'permission' } });
    expect(r.plus1).toMatchObject({ ok: false, error: { code: 'limit', message: 'Paramètres trop volumineux (49153 octets en JSON ; 48 Kio au plus).' } });
  });
});

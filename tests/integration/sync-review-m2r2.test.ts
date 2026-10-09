/**
 * Relance 3 de la mission 2 de K (revue `2026-09-28-moment-C-mission2r2-K.md`, LIV-20260928-1450-K) :
 * - M2R2-K-2 (essai W3) : résolveur simulé qui rend une adresse externe pour tout nom ; aucun jeton ne part en clair
 *   hors du poste, `localhost` compris (contacté par `127.0.0.1`, en-tête `Host` inchangé) ;
 * - M2R2-K-1 (essais W10, W11) : l'appel de la purge du limiteur dans le serveur, l'appel de `checkBoundAddress` dans
 *   `main.ts`.
 * Relance 4 (revue `2026-09-28-moment-C-mission2r3-K.md`, LIV-20260928-1705-K) : le point écoute sur `127.0.0.1` pour
 * `localhost` (M2R3-K-3) ; délai, taille et redirection du client `localhost` (essai X2) ; W11 sans interface externe ;
 * W3 ignoré, avec sa raison, sur une machine sans interface IPv4 externe (M2R3-K-4).
 */
import { spawn } from 'node:child_process';
import dns from 'node:dns';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { plainLocalhostFetch } from '../../src/backend/modules/sync/service';
import { createSyncServer, listenHost } from '../../src/backend/sync-server/server';
import { boundedFetch, TransportError } from '../../src/core/providers/transport';
import { testEnv, type TestEnv } from '../helpers/backend';

const TOKEN = 'jeton-relance3-K-0123456789-abcdefghij';
const EXTERNAL_IP = Object.values(networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

describe('M2R2-K-2 : aucune résolution de nom pour une liaison en clair', () => {
  // Sans interface IPv4 externe, l'essai ne distinguerait pas la boucle locale d'une autre adresse : ignoré (visible).
  it.skipIf(!EXTERNAL_IP)('résolveur hostile simulé : aucun jeton en clair hors du poste, localhost contacté par 127.0.0.1 (ignoré sans interface IPv4 externe)', async () => {
    const ip = EXTERNAL_IP!;
    const seen: { local: string; host: string; auth: string }[] = [];
    const srv = createServer((req, res) => {
      seen.push({ local: req.socket.localAddress ?? '?', host: String(req.headers.host), auth: String(req.headers.authorization) });
      const body = JSON.stringify({ protocol: 'project-os-sync/1', state: 'designed', time: Date.now() });
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
      res.end(body);
    });
    await new Promise<void>((r) => srv.listen(0, '0.0.0.0', () => r()));
    const port = (srv.address() as AddressInfo).port;
    const orig = dns.lookup;
    (dns as { lookup: unknown }).lookup = (_host: string, opts: unknown, cb?: unknown) => {
      const done = (typeof opts === 'function' ? opts : cb) as (...x: unknown[]) => void;
      const o = (typeof opts === 'object' && opts) || {};
      return (o as { all?: boolean }).all ? done(null, [{ address: ip, family: 4 }]) : done(null, ip, 4);
    };
    const accepted: string[] = [];
    try {
      env = testEnv();
      const app = env.makeApp();
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
      await app.call('access.enableTeam', { confirm: true });
      const variants = ['http://LOCALHOST:P', 'http://localhost:P', 'http://127.0.0.1:P', 'http://127.evil.exemple:P', 'http://127.0.0.1.nip.io:P', 'http://point.localhost:P', 'http://serveur.exemple:P'];
      for (const v of variants) {
        const url = v.replace('P', String(port));
        const ok = await app.call('sync.configure', { url, profile: 'poste' }).then(
          () => true,
          () => false,
        );
        if (!ok) {
          // Adresse posée directement (enregistrée avant une correction) : l'essai la refuse aussi.
          app.currentSession!.db.run(
            `INSERT INTO sync_point (id, url, profile, updated_at, updated_by) VALUES ('point', ?, 'poste', '2026-09-28T00:00:00Z', 'x') ON CONFLICT (id) DO UPDATE SET url = excluded.url`,
            url,
          );
        } else accepted.push(url);
        await app.call('sync.setToken', { token: TOKEN });
        await app.call('sync.test');
      }
    } finally {
      (dns as { lookup: unknown }).lookup = orig;
      srv.close();
    }
    expect(accepted.map((u) => new URL(u).hostname)).toEqual(['localhost', 'localhost', '127.0.0.1']);
    const withToken = seen.filter((q) => q.auth.includes(TOKEN));
    expect(withToken.every((q) => q.local !== ip)).toBe(true);
    // Deux essais par le nom localhost et un par 127.0.0.1, tous sur la boucle ; en-tête Host inchangé.
    expect(withToken.map((q) => q.host)).toEqual([`localhost:${port}`, `localhost:${port}`, `127.0.0.1:${port}`]);
  });
});

describe('M2R2-K-1 : appels du serveur et de son entrée', () => {
  it('W10 : la purge est appelée ; après la fenêtre, l’adresse bloquée est de nouveau servie', async () => {
    let clock = 1_000_000;
    const srv = createSyncServer({ token: TOKEN, host: '127.0.0.1', maxFailedAuth: 2, failedAuthWindowMs: 60_000, now: () => clock });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
    const port = (srv.address() as AddressInfo).port;
    const get = async (tok: string) => (await fetch(`http://127.0.0.1:${port}/v1/health`, { headers: { authorization: `Bearer ${tok}` } })).status;
    try {
      const seq = [await get('mauvais-jeton-1'), await get('mauvais-jeton-2'), await get(TOKEN)];
      clock += 61_000;
      seq.push(await get(TOKEN));
      expect(seq).toEqual([403, 403, 429, 200]);
    } finally {
      srv.close();
    }
  });

  it('W11 : main.ts — écoute réellement liée hors de la boucle (listen détourné) : démarrage refusé après l’écoute', async () => {
    // L'écoute est détournée vers 0.0.0.0 par un module préchargé : seul l'appel de `checkBoundAddress` peut refuser.
    const res = await runMain({ POS_SYNC_HOST: '127.0.0.1' }, `const net = require('node:net'); const orig = net.Server.prototype.listen;
      net.Server.prototype.listen = function (port, host, ...rest) { return typeof host === 'string' ? orig.call(this, port, '0.0.0.0', ...rest) : orig.call(this, port, host, ...rest); };`);
    expect(res.code).toBe(2);
    expect(res.output).toMatch(/0\.0\.0\.0 sans HTTPS refusée/);
    // Sur la sortie d'erreur seulement (M2R7-K-3, mutation M68).
    expect(res.stderr).toMatch(/0\.0\.0\.0 sans HTTPS refusée/);
    expect(res.stdout).toBe('');
    expect(res.output).not.toContain(TOKEN);
  });

  it('M2R3-K-3 : POS_SYNC_HOST=localhost → écoute sur 127.0.0.1, sans résolution (résolveur qui rend une autre adresse)', async () => {
    expect(listenHost('LocalHost', false)).toBe('127.0.0.1');
    expect(listenHost('localhost', true)).toBe('localhost');
    expect(listenHost('::1', false)).toBe('::1');
    const res = await runMain(
      { POS_SYNC_HOST: 'localhost' },
      `const dns = require('node:dns'); const orig = dns.lookup;
       dns.lookup = function (h, o, cb) { if (typeof o === 'function') { cb = o; o = {}; }
         if (String(h).toLowerCase() === 'localhost') return o && o.all ? cb(null, [{ address: '192.0.2.2', family: 4 }]) : cb(null, '192.0.2.2', 4);
         return orig.call(dns, h, o, cb); };`,
      '127.0.0.1',
    );
    expect(res.output).toMatch(/LISTENING \d+/);
    // `LISTENING` sur la sortie standard (M2R7-K-3, mutation M69).
    expect(res.stdout).toMatch(/^LISTENING \d+\n$/);
    expect(res.status).toBe(401);
  });
});

/**
 * Module préchargé qui signale toute demande de résolution d'un **nom** (sans la détourner). Node passe aussi les
 * littéraux IP par `dns.lookup`, qui les rend sans interroger le résolveur : ils ne sont pas comptés.
 */
const LOOKUP_SPY = `const dns = require('node:dns'); const net = require('node:net'); const orig = dns.lookup;
  dns.lookup = function (h, ...rest) { if (net.isIP(String(h)) === 0) process.stderr.write('LOOKUP ' + h + '\\n'); return orig.call(dns, h, ...rest); };`;

/** Vrai si ce poste sait écouter sur la boucle IPv6. */
async function hasIpv6Loopback(): Promise<boolean> {
  const s = createServer();
  return new Promise((done) => {
    s.once('error', () => done(false));
    s.listen(0, '::1', () => s.close(() => done(true)));
  });
}

const IPV6 = await hasIpv6Loopback();

describe('M2R4-K-2 : hôte d’écoute du point sans TLS', () => {
  it('127.300.0.1 et 127.0.0.08 refusés avant l’écoute, sans appel au résolveur, message lisible, sortie 2', async () => {
    for (const host of ['127.300.0.1', '127.0.0.08']) {
      const res = await runMain({ POS_SYNC_HOST: host }, LOOKUP_SPY);
      expect(res.code, host).toBe(2);
      expect(res.output, host).toMatch(/adresse IP de ce poste écrite en chiffres/);
      expect(res.output, host).not.toMatch(/LOOKUP|\n\s+at /);
    }
  });

  it('[::1] : écouté sur ::1 (poste avec IPv6) ; sinon message lisible, sortie 2, sans résolution ni pile d’appels', async () => {
    const v6 = IPV6;
    const res = await runMain({ POS_SYNC_HOST: '[::1]' }, LOOKUP_SPY, v6 ? '[::1]' : false);
    expect(res.output).not.toMatch(/LOOKUP|\n\s+at /);
    if (v6) {
      expect(res.output).toMatch(/LISTENING \d+/);
      expect(res.status).toBe(401);
    } else {
      console.info('[sync] boucle IPv6 absente : cas « ::1 sans IPv6 » vérifié');
      expect(res.code).toBe(2);
      expect(res.output).toMatch(/Écoute impossible sur « \[::1\] » \((EAFNOSUPPORT|EADDRNOTAVAIL)\)/);
    }
  });

  // Ignoré (visible) sur un poste qui écoute en IPv6 : le cas « sans IPv6 » n'y est pas reproductible.
  it.skipIf(IPV6)('::1 sans IPv6 : message lisible, sortie 2 (ignoré si ce poste écoute en IPv6)', async () => {
    const res = await runMain({ POS_SYNC_HOST: '::1' }, LOOKUP_SPY);
    expect(res.code).toBe(2);
    expect(res.output).toMatch(/Écoute impossible sur « ::1 »/);
    expect(res.output).not.toMatch(/\n\s+at |Unhandled/);
  });
});

describe('M2R6-K-1 : hôte vide ou crochets mal formés, sous TLS aussi', () => {
  it('[], [::1 et [0] (M2R7-K-1) sous TLS : refus lisible avant l’écoute, sortie 2, sur la sortie d’erreur ; jamais toutes les interfaces', async () => {
    // Le refus précède la lecture du certificat par le serveur : des fichiers factices suffisent.
    const dir = mkdtempSync(join(tmpdir(), 'pos-sync-tls-'));
    try {
      writeFileSync(join(dir, 'c.pem'), 'certificat factice');
      writeFileSync(join(dir, 'k.pem'), 'clé factice');
      for (const host of ['[]', '[::1', '::1]', '[ ]', '[0]']) {
        const res = await runMain({ POS_SYNC_HOST: host, POS_SYNC_TLS_CERT: join(dir, 'c.pem'), POS_SYNC_TLS_KEY: join(dir, 'k.pem') }, LOOKUP_SPY);
        expect(res.code, host).toBe(2);
        expect(res.stderr, host).toMatch(/hôte vide ou crochets mal formés/);
        expect(res.stdout, host).toBe('');
        expect(res.output, host).not.toMatch(/LOOKUP|LISTENING|\n\s+at /);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('M2R5-K-1 (essai Y8) : gestionnaire d’erreur de main.ts, indépendant du poste', () => {
  it('port déjà pris → message lisible (EADDRINUSE), sortie 2, sans pile', async () => {
    const busy = createServer();
    await new Promise<void>((r) => busy.listen(0, '127.0.0.1', () => r()));
    const port = (busy.address() as AddressInfo).port;
    try {
      const res = await runMain({ POS_SYNC_HOST: '127.0.0.1', POS_SYNC_PORT: String(port) }, LOOKUP_SPY);
      expect(res.code).toBe(2);
      // Sur la sortie d'erreur seulement (M2R6-K-3).
      expect(res.stderr).toBe('Écoute impossible sur « 127.0.0.1 » (EADDRINUSE) : vérifiez l’adresse et le port du point.\n');
      expect(res.stdout).toBe('');
    } finally {
      busy.close();
    }
  });
});

/** Lance l'entrée du point avec un module préchargé ; `probe` : interroge 127.0.0.1 sur le port annoncé. */
async function runMain(extraEnv: Record<string, string>, preload: string, probe: false | string = false): Promise<{ code: number | null; output: string; stdout: string; stderr: string; status?: number }> {
  const dir = mkdtempSync(join(tmpdir(), 'pos-sync-main-'));
  try {
    const script = join(dir, 'main.cjs');
    const patch = join(dir, 'patch.cjs');
    buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
    writeFileSync(patch, preload);
    return await new Promise((done) => {
      const child = spawn(process.execPath, ['--require', patch, script], { env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: TOKEN, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      const streams = { stdout: '', stderr: '' };
      let settled = false;
      const on = (which: 'stdout' | 'stderr') => (d: Buffer) => {
        output += String(d);
        streams[which] += String(d);
        const m = /LISTENING (\d+)/.exec(output);
        if (m && !settled) {
          settled = true;
          const finish = (status?: number) => {
            child.kill('SIGKILL');
            done({ code: null, output, ...streams, ...(status === undefined ? {} : { status }) });
          };
          if (!probe) finish();
          else
            fetch(`http://${probe}:${m[1]}/v1/health`).then(
              (r) => finish(r.status),
              () => finish(-1),
            );
        }
      };
      child.stdout!.on('data', on('stdout'));
      child.stderr!.on('data', on('stderr'));
      // « close » : après la fin des deux flux (aucun message perdu).
      child.on('close', (code) => {
        if (!settled) {
          settled = true;
          done({ code, output, ...streams });
        }
      });
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('X2 (M2R3-K-4) : client localhost en clair sous boundedFetch', () => {
  let srv: Server;
  let port = 0;
  let hits = 0;
  const hosts: string[] = [];
  beforeAll(async () => {
    srv = createServer((req, res) => {
      hits++;
      hosts.push(String(req.headers.host));
      if (req.url === '/muet') return;
      if (req.url === '/lent') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write('{"a":');
        return;
      }
      if (req.url === '/gros') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('x'.repeat(64 * 1024));
        return;
      }
      if (req.url === '/redirige') {
        res.writeHead(302, { location: `http://192.0.2.2:${port}/ailleurs` });
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ method: req.method, auth: req.headers.authorization ?? null }));
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
    port = (srv.address() as AddressInfo).port;
  });
  afterAll(() => {
    srv.closeAllConnections?.();
    srv.close();
  });

  it('délai (aucune réponse, corps interrompu), taille, redirection non suivie, port fermé, hors du cas', async () => {
    const run = async (path: string) => {
      try {
        const r = await boundedFetch(plainLocalhostFetch, { method: 'GET', url: `http://localhost:${port}${path}`, headers: { authorization: 'Bearer x', accept: 'application/json' } }, { timeoutMs: 400, maxBytes: 1024 });
        return { status: r.status, body: new TextDecoder().decode(r.body) };
      } catch (e) {
        return { error: e instanceof TransportError ? e.kind : String(e) };
      }
    };
    expect(await run('/ok')).toEqual({ status: 200, body: JSON.stringify({ method: 'GET', auth: 'Bearer x' }) });
    expect(await run('/muet')).toEqual({ error: 'timeout' });
    expect(await run('/lent')).toEqual({ error: 'timeout' });
    expect(await run('/gros')).toEqual({ error: 'too_large' });
    const before = hits;
    expect(await run('/redirige')).toMatchObject({ status: 302 });
    expect(hits - before).toBe(1);
    expect([...new Set(hosts)]).toEqual([`localhost:${port}`]);
    const closed = createServer();
    await new Promise<void>((r) => closed.listen(0, '127.0.0.1', () => r()));
    const closedPort = (closed.address() as AddressInfo).port;
    await new Promise<void>((r) => closed.close(() => r()));
    await expect(boundedFetch(plainLocalhostFetch, { method: 'GET', url: `http://localhost:${closedPort}/x`, headers: {} }, { timeoutMs: 400, maxBytes: 1024 })).rejects.toMatchObject({ kind: 'network' });
    // Littéraux de boucle acceptés depuis le lot transport-flux (règle `isLoopbackHost` de M) : port fermé → réseau.
    await expect(plainLocalhostFetch('http://127.0.0.1:1/x', { method: 'GET', headers: {} } as never)).rejects.toThrow('fetch failed');
    await expect(plainLocalhostFetch('http://192.0.2.1:1/x', { method: 'GET', headers: {} } as never)).rejects.toThrow(/Adresse hors du cas/);
  });
});

/**
 * Relance 3 de la mission 2 de K (revue `2026-09-28-moment-C-mission2r2-K.md`, LIV-20260928-1450-K) :
 * - M2R2-K-2 (essai W3) : résolveur simulé qui rend une adresse externe pour tout nom ; aucun jeton ne part en clair
 *   hors du poste, `localhost` compris (contacté par `127.0.0.1`, en-tête `Host` inchangé) ;
 * - M2R2-K-1 (essais W10, W11) : l'appel de la purge du limiteur dans le serveur, l'appel de `checkBoundAddress` dans
 *   `main.ts`.
 */
import { spawn } from 'node:child_process';
import dns from 'node:dns';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterEach, describe, expect, it } from 'vitest';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const TOKEN = 'jeton-relance3-K-0123456789-abcdefghij';
const externalIp = () =>
  Object.values(networkInterfaces())
    .flat()
    .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

describe('M2R2-K-2 : aucune résolution de nom pour une liaison en clair', () => {
  it('résolveur hostile simulé : aucun jeton en clair hors du poste, localhost contacté par 127.0.0.1', async () => {
    const ip = externalIp();
    // Sans interface externe, l'essai ne distinguerait pas la boucle locale : il est alors sans objet.
    if (!ip) return;
    const seen: { local: string; host: string; auth: string }[] = [];
    const srv = createServer((req, res) => {
      seen.push({ local: req.socket.localAddress ?? '?', host: String(req.headers.host), auth: String(req.headers.authorization) });
      const body = JSON.stringify({ protocol: 'project-os-sync/0', state: 'designed', time: Date.now() });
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

  it('W11 : main.ts — localhost que le résolveur fait pointer hors de la boucle : démarrage refusé après l’écoute', async () => {
    const ip = externalIp();
    if (!ip) return;
    const dir = mkdtempSync(join(tmpdir(), 'pos-sync-main-'));
    try {
      const script = join(dir, 'main.cjs');
      const patch = join(dir, 'dns-patch.cjs');
      buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
      writeFileSync(
        patch,
        `const dns = require('node:dns'); const orig = dns.lookup;
         dns.lookup = function (h, o, cb) { if (typeof o === 'function') { cb = o; o = {}; }
           if (String(h) === 'localhost') return o && o.all ? cb(null, [{ address: ${JSON.stringify(ip)}, family: 4 }]) : cb(null, ${JSON.stringify(ip)}, 4);
           return orig.call(dns, h, o, cb); };`,
      );
      const res = await new Promise<{ code: number | null; output: string }>((done) => {
        const child = spawn(process.execPath, ['--require', patch, script], {
          env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: TOKEN, POS_SYNC_HOST: 'localhost' },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let output = '';
        const on = (d: Buffer) => {
          output += String(d);
          if (/LISTENING/.test(output)) {
            child.kill('SIGKILL');
            done({ code: null, output });
          }
        };
        child.stdout!.on('data', on);
        child.stderr!.on('data', on);
        child.on('exit', (code) => done({ code, output }));
      });
      expect(res.code).toBe(2);
      expect(res.output).toMatch(/sans HTTPS refusée/);
      expect(res.output).not.toContain(TOKEN);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

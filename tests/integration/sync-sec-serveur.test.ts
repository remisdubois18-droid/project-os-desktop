/**
 * Correctifs SEC-01 / CH-82 côté **serveur** du point (`src/backend/sync-server/server.ts`, `main.ts`) — avec une
 * autorité **factice** (interface `SyncAuthority` seule : aucun espace ni magasin, essais rapides et ciblés) :
 *
 * - SEC-F-1 : `accountOfToken` qui lève (fichier de jetons corrompu, base indisponible) → `500` générique en marche,
 *   jamais propagé au processus ;
 * - SEC-F-3 : état servi par flux avec `content-length`, temporaire retiré après envoi ; borne `maxSnapshotBytes`
 *   au-delà → refus lisible `413` ;
 * - SEC-F-4 : timeouts et bornes de connexions explicites posés à la création (constantes nommées) ;
 * - SEC-F-6 : port invalide refusé lisiblement (`checkServerOptions`, et code de sortie 2 du processus) ;
 * - SEC-F-11 : `opts.token` (amorçage en clair) oublié après l'empreinte — la closure ne le retient plus ;
 * - SEC-F-15 : essais de refus déjà corrects couverts : JSON mal formé → `400`, `x-pos-node` > 128 ignoré,
 *   paramètres de tirage/d'historique invalides → `400`, corps `PUT` tronqué → temporaire retiré et rien rangé,
 *   jeton d'amorçage sur une route de compte → `403`, méthodes non permises.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildSync } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as srv from '../../src/backend/sync-server/server';
import type { AuthorityAccount, SyncAuthority } from '../../src/backend/sync-server/authority';
import { newId } from '../../src/core/domain/ids';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const COMPTE = 'jeton-de-compte-0123456789abcdef0123456789';
const CAMILLE: AuthorityAccount = { accountId: 'acc-camille', accountName: 'Camille', active: true };

let server: Server | null = null;
const roots: string[] = [];
const children: ChildProcess[] = [];
let outDir: string;
let script: string;

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'pos-sync-sec-'));
  script = join(outDir, 'sync-server.cjs');
  buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
});

afterAll(() => {
  for (const c of children) c.kill('SIGKILL');
  rmSync(outDir, { recursive: true, force: true });
});

afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const d of roots.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Journal des appels faits au serveur sur l'autorité factice. */
interface Calls {
  pull: { v2?: boolean; node?: string; caps?: readonly string[] } | null;
  content: number;
  snapshot: number;
}

/**
 * Autorité factice : un compte (`COMPTE`), réponses minimales, appels enregistrés. Le `snapshot` rend un fichier
 * temporaire réel (forme « servi par flux ») ; `bytes` est fourni aussi pour la forme historique — l'essai vérifie
 * que le serveur prend la forme fichier et retire le temporaire après envoi.
 */
function fakeAuthority(tmpDir: string, snap: { file: string; size: number } | null, calls: Calls, over: Partial<SyncAuthority> = {}): SyncAuthority {
  return {
    pointId: 'point-essai-sec',
    accountOfToken: (t) => (t === COMPTE ? CAMILLE : null),
    register: async () => ({ node: newId(), seq: 0, accountId: CAMILLE.accountId, accountName: CAMILLE.accountName, lastEventId: null, replicated: {}, pointId: 'point-essai-sec' }),
    snapshot: async () => {
      calls.snapshot++;
      const bytes = snap ? readFileSync(snap.file) : Buffer.alloc(0);
      return { file: snap?.file, size: snap?.size, seq: 7, bytes } as never;
    },
    push: async () => ({ results: [], pointTime: new Date().toISOString() }),
    pull: async (_a, _after, opts) => {
      calls.pull = opts ?? null;
      return { ops: [], last: 0 };
    },
    history: async () => ({ events: [], fetchedAt: new Date().toISOString() }),
    issueToken: async () => ({ accountId: CAMILLE.accountId, accountName: CAMILLE.accountName, token: 'jeton-de-compte-emis-0123456789abcdef' }),
    revokeToken: async () => ({ accountId: CAMILLE.accountId, revoked: true }),
    leave: async (_a, body) => ({ node: (body as { node: string }).node, left: true }),
    content: async () => {
      calls.content++;
      return { status: 404, json: { error: 'unknown_content', message: 'Contenu inconnu du point.' } };
    },
    contentTempFile: () => join(tmpDir, `.tmp-${newId()}`),
    ...over,
  };
}

/** Point en écoute sur la boucle locale avec l'autorité factice ; rend l'URL, le journal et le dossier témoin. */
async function listen(over: Partial<SyncAuthority> = {}, opts: Record<string, unknown> = {}) {
  const tmpDir = mkdtempSync(join(tmpdir(), 'pos-sec-srv-'));
  roots.push(tmpDir);
  const snapFile = join(tmpDir, 'etat-a-servir.zip');
  const snapBytes = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.alloc(4092, 0x5a)]);
  writeFileSync(snapFile, snapBytes);
  const calls: Calls = { pull: null, content: 0, snapshot: 0 };
  server = srv.createSyncServer({ token: BOOT, host: '127.0.0.1', authority: fakeAuthority(tmpDir, { file: snapFile, size: snapBytes.length }, calls, over), ...opts });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const req = async (method: string, path: string, token: string | null, body?: string | Buffer, opts: { headers?: Record<string, string>; signal?: AbortSignal } = {}) => {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...opts.headers },
      ...(body !== undefined ? { body } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    return { status: res.status, res, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  };
  return { url, req, calls, tmpDir, snapFile, snapBytes };
}

/** Lance le processus du point ; rend son port, ou le code de sortie et la sortie si le démarrage est refusé. */
function start(env: Record<string, string>): Promise<{ port: number | null; code: number | null; output: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', script], { env: { PATH: process.env.PATH ?? '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    let output = '';
    const onData = (d: Buffer) => {
      output += String(d);
      const m = /LISTENING (\d+)/.exec(output);
      if (m) done({ port: Number(m[1]), code: null, output });
    };
    child.stdout!.on('data', onData);
    child.stderr!.on('data', onData);
    child.on('exit', (code) => done({ port: null, code, output }));
  });
}

describe('SEC-F-4 : timeouts et bornes de connexions du serveur, explicites et nommés', () => {
  it('headersTimeout, requestTimeout, keepAliveTimeout et maxConnections posés à la création', () => {
    server = srv.createSyncServer({ token: BOOT, host: '127.0.0.1' });
    expect(server.keepAliveTimeout).toBe(srv.POINT_KEEP_ALIVE_TIMEOUT_MS);
    expect(server.headersTimeout).toBe(srv.POINT_HEADERS_TIMEOUT_MS);
    expect(server.requestTimeout).toBe(srv.POINT_REQUEST_TIMEOUT_MS);
    expect(server.maxConnections).toBe(srv.POINT_MAX_CONNECTIONS);
    expect(srv.POINT_KEEP_ALIVE_TIMEOUT_MS).toBeGreaterThan(0);
    expect(srv.POINT_HEADERS_TIMEOUT_MS).toBeGreaterThan(0);
    expect(srv.POINT_REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
    expect(srv.POINT_MAX_CONNECTIONS).toBeGreaterThan(0);
  });
});

describe('SEC-F-6 : port invalide refusé lisiblement', () => {
  it('checkServerOptions : non entier, négatif, au-delà de 65535 → refus lisible ; 0 (port libre) admis', () => {
    for (const port of [1.5, -1, 65536, Number.NaN]) {
      expect(() => srv.checkServerOptions({ token: BOOT, host: '127.0.0.1', port })).toThrow(srv.SyncServerConfigError);
    }
    expect(() => srv.checkServerOptions({ token: BOOT, host: '127.0.0.1', port: 0 })).not.toThrow();
    expect(() => srv.checkServerOptions({ token: BOOT, host: '127.0.0.1', port: 8443 })).not.toThrow();
    expect(() => srv.checkServerOptions({ token: BOOT, host: '127.0.0.1', port: 65535 })).not.toThrow();
    try {
      srv.checkServerOptions({ token: BOOT, host: '127.0.0.1', port: Number('abc') });
      expect.unreachable('le port NaN doit être refusé');
    } catch (e) {
      expect(String((e as Error).message)).toMatch(/[Pp]ort/);
      expect(String((e as Error).message)).toMatch(/refus/);
    }
  });

  it('POS_SYNC_PORT invalide : sortie 2 avec un message lisible (jamais une pile)', async () => {
    const abc = await start({ POS_SYNC_TOKEN: BOOT, POS_SYNC_PORT: 'abc' });
    expect(abc.code).toBe(2);
    expect(abc.output).toMatch(/[Pp]ort/);
    expect(abc.output).not.toMatch(/at .+\(|Error:|node:internal/); // jamais de pile ni d'erreur brute
    const trop = await start({ POS_SYNC_TOKEN: BOOT, POS_SYNC_PORT: '99999' });
    expect(trop.code).toBe(2);
    expect(trop.output).toMatch(/[Pp]ort/);
  });
});

describe('SEC-F-11 : le jeton d’amorçage en clair n’est pas retenu par la closure', () => {
  it('opts.token est undefined après la construction du serveur', () => {
    const opts: srv.SyncServerOptions = { token: BOOT, host: '127.0.0.1' };
    server = srv.createSyncServer(opts);
    expect(opts.token).toBeUndefined();
  });
});

describe('SEC-F-1 : une autorité qui lève sur l’identification reçoit un 500 générique, le serveur reste en marche', () => {
  it('accountOfToken qui jette → 500 lisible ; la requête suivante est servie', async () => {
    const errors: unknown[] = [];
    const onUncaught = (e: unknown) => errors.push(e);
    process.on('uncaughtException', onUncaught); // avant le correctif l'exception remontait au processus
    try {
      const s = await listen({ accountOfToken: () => {
        throw new Error('fichier des jetons illisible');
      } });
      const broken = await s
        .req('GET', '/v1/health', COMPTE, undefined, { signal: AbortSignal.timeout(5000) })
        .catch(() => ({ status: -1, json: null }));
      await new Promise((r) => setTimeout(r, 300));
      expect(errors).toEqual([]); // aucune exception ne doit quitter le listener (le processus survivrait, mais à l'insu du point)
      expect(broken.status).toBe(500);
      expect(broken.json?.message, 'message générique, jamais de pile ni de détail interne').toBeTruthy();
      expect(JSON.stringify(broken.json)).not.toMatch(/jetons|illisible|at .+\(/); // générique : rien de l'erreur interne
      // Le serveur reste en marche : authentification et route ordinaires servies.
      expect((await s.req('GET', '/v1/health', BOOT)).status).toBe(200);
    } finally {
      process.removeListener('uncaughtException', onUncaught);
    }
  });
});

describe('SEC-F-3 : l’état initial est servi par flux, borné par maxSnapshotBytes', () => {
  it('200, content-length exact, octets identiques, séquence en en-tête ; le temporaire est retiré après envoi', async () => {
    const s = await listen();
    const res = await fetch(`${s.url}/v1/snapshot`, { headers: { authorization: `Bearer ${COMPTE}` } });
    expect(res.status).toBe(200);
    const body = Buffer.from(await res.arrayBuffer());
    expect(body.equals(s.snapBytes)).toBe(true);
    expect(res.headers.get('content-length')).toBe(String(s.snapBytes.length));
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('x-pos-sync-seq')).toBe('7');
    expect(s.calls.snapshot).toBe(1);
    await new Promise((r) => setTimeout(r, 300));
    expect(existsSync(s.snapFile)).toBe(false); // servi en flux puis retiré (jamais gardé)
  });

  it('état au-delà de la borne configurée : 413 lisible, temporaire retiré, rien servi', async () => {
    const s = await listen({}, { maxSnapshotBytes: 1024 });
    const res = await fetch(`${s.url}/v1/snapshot`, { headers: { authorization: `Bearer ${COMPTE}` } });
    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ error: 'too_large' });
    await new Promise((r) => setTimeout(r, 200));
    expect(existsSync(s.snapFile)).toBe(false);
  });
});

describe('SEC-F-15 : branches de refus déjà en place (couverture)', () => {
  it('corps JSON mal formé → 400 « Corps illisible » (route POST avec jeton de compte)', async () => {
    const s = await listen();
    const r = await s.req('POST', '/v1/register', COMPTE, 'ceci n’est pas du json {');
    expect(r.status).toBe(400);
    expect(r.json).toMatchObject({ error: 'invalid' });
    expect(r.json?.message).toMatch(/illisible/);
  });

  it('paramètres invalides → 400 : after non entier, limit et before d’historique invalides', async () => {
    const s = await listen();
    for (const path of ['/v1/ops?after=abc', '/v1/ops?after=1.5', '/v1/ops?after=-1', '/v1/history?limit=abc', '/v1/history?limit=0', '/v1/history?before=abc', '/v1/history?before=-3']) {
      const r = await s.req('GET', path, COMPTE);
      expect(r.status, path).toBe(400);
      expect(r.json?.error, path).toBe('VALIDATION');
    }
    // Paramètres valides : servis.
    expect((await s.req('GET', '/v1/ops?after=0', COMPTE)).status).toBe(200);
    expect((await s.req('GET', '/v1/history', COMPTE)).status).toBe(200);
  });

  it('x-pos-node trop long ignoré (jamais un refus ni un nœud retenu) ; un nœud admis est bien transmis', async () => {
    const s = await listen();
    const long = 'n'.repeat(200);
    const r = await s.req('GET', '/v1/ops?after=0', COMPTE, undefined, { headers: { 'x-pos-protocol': 'project-os-sync/2', 'x-pos-node': long } });
    expect(r.status).toBe(200);
    expect(s.calls.pull?.node).toBeUndefined(); // au-delà de 128 caractères : ignoré, comme absent
    const r2 = await s.req('GET', '/v1/ops?after=0', COMPTE, undefined, { headers: { 'x-pos-protocol': 'project-os-sync/2', 'x-pos-node': 'noeud-admis' } });
    expect(r2.status).toBe(200);
    expect(s.calls.pull?.node).toBe('noeud-admis');
  });

  it('jeton d’amorçage sur une route de compte et jeton de compte sur les jetons → 403 ; méthodes non permises', async () => {
    const s = await listen();
    for (const [method, path] of [
      ['POST', '/v1/register'],
      ['GET', '/v1/ops?after=0'],
      ['GET', '/v1/snapshot'],
      ['POST', '/v1/leave'],
      ['GET', '/v1/history'],
    ] as const) {
      expect((await s.req(method, path, BOOT, method === 'POST' ? '{}' : undefined)).status, `${method} ${path}`).toBe(403);
    }
    // Jeton de compte sur les routes de jetons (réservées au premier administrateur).
    expect((await s.req('POST', '/v1/tokens', COMPTE, JSON.stringify({ accountId: CAMILLE.accountId }))).status).toBe(403);
    expect((await s.req('POST', '/v1/tokens/revoke', COMPTE, JSON.stringify({ accountId: CAMILLE.accountId }))).status).toBe(403);
    // Méthode non permise : identité et contenus (POST sur une route GET, DELETE sur les contenus).
    expect((await s.req('POST', '/v1/identity', BOOT, '{}')).status).toBe(405);
    const del = await fetch(`${s.url}/v1/contents/${'a'.repeat(64)}?projectId=p1`, { method: 'DELETE', headers: { authorization: `Bearer ${COMPTE}` } });
    expect(del.status).toBe(405);
    expect(del.headers.get('x-pos-error')).toBe('method');
    // Route inconnue : 404.
    expect((await s.req('GET', '/v1/inconnue', COMPTE)).status).toBe(404);
  });

  it('corps PUT tronqué : temporaire détecté et retiré, rien rangé (l’autorité n’est jamais appelée)', async () => {
    const s = await listen();
    const port = (server!.address() as AddressInfo).port;
    const req = httpRequest({
      host: '127.0.0.1',
      port,
      path: `/v1/contents/${'b'.repeat(64)}?projectId=p1`,
      method: 'PUT',
      headers: { authorization: `Bearer ${COMPTE}`, 'content-type': 'application/octet-stream' },
    });
    req.on('error', () => undefined); // coupure volontaire
    req.write(Buffer.alloc(1024, 0x62));
    await new Promise((r) => setTimeout(r, 200));
    req.destroy();
    await new Promise((r) => setTimeout(r, 400));
    expect(readdirSync(s.tmpDir).filter((n) => n.startsWith('.tmp-'))).toEqual([]);
    expect(s.calls.content).toBe(0);
  });
});

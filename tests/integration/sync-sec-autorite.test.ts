/**
 * Correctifs SEC-01 / CH-82 côté **autorité et processus** du point (`authority.ts`, `contents.ts`, `main.ts`) :
 *
 * - SEC-F-1 : point lancé en processus (comme en production) — fichier `jetons-des-comptes.json` corrompu → requête
 *   authentifiée `500` générique, processus toujours en marche, requête servie à nouveau une fois le fichier sain ;
 * - SEC-F-2 : plafond de nœuds par compte (16 : un poste par appareil + marge) — le 17e `register` est refusé
 *   lisiblement, les 16 premiers restent servis, un `leave` libère une place, l'autre compte n'est pas compté ;
 * - SEC-F-3 : état initial réel servi par flux (archive ZIP complète, `content-length`, aucun temporaire laissé
 *   dans le dossier du point), borne `maxSnapshotBytes` → `413` lisible ;
 * - SEC-F-5 : droits POSIX du magasin du point resserrés (dossier `0700`, fichiers `0600`, comme le fichier de
 *   jetons) — ignoré sous Windows ;
 * - SEC-D-1 (partie sync-server) : identifiants SQL issus de l'introspection cités — une table à portée dont la clé
 *   primaire porte un nom hostile est lue **sans injection** et conserve son verdict de portée (filtrage du tirage).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildSync } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import * as authorityMod from '../../src/backend/sync-server/authority';
import * as srv from '../../src/backend/sync-server/server';
import { ContentStore } from '../../src/backend/sync-server/contents';
import { newId } from '../../src/core/domain/ids';
import { formatHlc } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const { openPointWorkspace, PointAuthority } = authorityMod;

let env: TestEnv;
let server: Server | null = null;
const authorities: authorityMod.PointAuthority[] = [];
const children: ChildProcess[] = [];
let outDir: string;
let script: string;

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'pos-sync-sec-auth-'));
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
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

function app(name: string, modules: BackendModule[] = BACKEND_MODULES): BackendApp {
  return env.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, modules });
}

/** Module témoin : une table à portée `project`, dont la clé primaire sera renommée hostile dans l'essai D-1. */
function temoin(): BackendModule {
  return {
    id: 'temoin',
    migrations: [
      {
        id: 'temoin.0001_scopes',
        description: 'table témoin de portée projet',
        up: (db) => db.exec(`CREATE TABLE temoin_cibles (id TEXT PRIMARY KEY, project_id TEXT)`),
      },
    ],
    replication: { replicatedTables: ['temoin_cibles'] },
    tableScopes: {
      temoin_cibles: { kind: 'project', project: { column: 'project_id' } },
    },
  };
}

interface World {
  a: BackendApp;
  p: BackendApp;
  alpha: string;
  beta: string;
  camille: { id: string };
  lou: { id: string };
  url: string;
  pointDir: string;
  authority: authorityMod.PointAuthority;
  tokCamille: string;
  tokLou: string;
  http: (method: string, path: string, token: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; json: Record<string, unknown> | null }>;
}

/**
 * Espace d'équipe (Alpha, Beta ; Lou lectrice d'Alpha seulement), point démarré sur l'archive, jetons des deux
 * comptes émis. `beforeArchive` : retouche de l'espace d'origine avant l'archive (schéma hostile de l'essai D-1).
 */
async function world(opts: { beforeArchive?: (a: BackendApp) => Promise<void> } = {}): Promise<World> {
  env = testEnv();
  const a = app('Camille', [...BACKEND_MODULES, temoin()]);
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  if (opts.beforeArchive) await opts.beforeArchive(a);
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', [...BACKEND_MODULES, temoin()]);
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = srv.createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const http = async (method: string, path: string, token: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`${url}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  };
  const token = async (accountId: string) => (await http('POST', '/v1/tokens', BOOT, { accountId })).json!.token as string;
  const tokCamille = await token(camille.id);
  const tokLou = await token(lou.id);
  return { a, p, alpha, beta, camille, lou, url, pointDir, authority, tokCamille, tokLou, http };
}

/** Lance le processus du point ; rend son port, ou le code de sortie et la sortie si le démarrage est refusé. */
function start(envVars: Record<string, string>): { child: ChildProcess; port: Promise<number>; exit: Promise<number | null>; out: () => string } {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', script], { env: { PATH: process.env.PATH ?? '', ...envVars }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  let output = '';
  const onData = (d: Buffer) => {
    output += String(d);
  };
  child.stdout!.on('data', onData);
  child.stderr!.on('data', onData);
  const exit = new Promise<number | null>((r) => child.on('exit', (c) => r(c)));
  const port = new Promise<number>((resolve, reject) => {
    const on = (d: Buffer) => {
      const m = /LISTENING (\d+)/.exec(output + String(d));
      if (m) resolve(Number(m[1]));
    };
    child.stdout!.on('data', on);
    void exit.then((c) => reject(new Error(`point arrêté (${c}) : ${output}`)));
  });
  return { child, port, exit, out: () => output };
}

/** Archive de l'état initial d'un espace d'équipe neuf ; rend l'archive et le compte propriétaire. */
async function initialArchive(tag: string): Promise<{ archive: string; ownerId: string }> {
  const app0 = env.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(env.root, `reglages-${tag}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille' });
  await app0.call('workspace.create', { directory: join(env.root, 'espaces', tag), name: 'Équipe' });
  const ownerId = (await app0.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  const archive = join(env.root, `etat-initial-${tag}.posbackup`);
  await app0.call('backup.create', { destination: archive });
  await app0.call('workspace.close');
  return { archive, ownerId };
}

describe('SEC-F-1 : point en processus — jetons corrompus → 500, point toujours en marche', () => {
  it('fichier des jetons corrompu : 500 générique sans pile, puis service normal une fois le fichier sain', async () => {
    env = testEnv();
    const { archive, ownerId } = await initialArchive('corrompu');
    const data = join(env.root, 'point-corrompu');
    const p = start({ POS_SYNC_TOKEN: BOOT, POS_SYNC_DATA: data, POS_SYNC_ARCHIVE: archive });
    const port = await p.port;
    const url = `http://127.0.0.1:${port}`;
    const issued = await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId: ownerId }) });
    expect(issued.status).toBe(200);
    const { token } = (await issued.json()) as { token: string };
    const health = () => fetch(`${url}/v1/health`, { headers: { authorization: `Bearer ${token}` } });
    expect((await health()).status).toBe(200);

    // Fichier des jetons corrompu : l'identification lève — le point répond 500 générique et reste en marche.
    const tokensFile = join(data, 'jetons-des-comptes.json');
    const sane = readFileSync(tokensFile, 'utf8');
    writeFileSync(tokensFile, '{{{ pas du json valide');
    const broken = await health();
    expect(broken.status).toBe(500);
    const body = (await broken.json()) as { error?: string; message?: string };
    expect(body.error).toBe('INTERNAL');
    expect(JSON.stringify(body)).not.toMatch(/jetons|json|SyntaxError|at .+\(/); // jamais de détail interne ni de pile
    // Le processus est toujours en marche : le jeton d'amorçage (qui ne lit pas ce fichier) répond.
    expect((await fetch(`${url}/v1/health`, { headers: { authorization: `Bearer ${BOOT}` } })).status).toBe(200);
    // Fichier sain : le service reprend normalement.
    writeFileSync(tokensFile, sane);
    expect((await health()).status).toBe(200);
    expect(p.child.exitCode).toBeNull();
    p.child.kill('SIGKILL');
  }, 90_000);
});

describe('SEC-F-2 : plafond de nœuds par compte au point', () => {
  it('le 17e register d’un même compte est refusé lisiblement ; les 16 premiers restent servis ; leave libère une place', async () => {
    const w = await world();
    const cap = (authorityMod as unknown as { MAX_NODES_PER_ACCOUNT?: number }).MAX_NODES_PER_ACCOUNT ?? 16;
    const nodes: string[] = [];
    for (let i = 0; i < cap; i++) {
      const r = await w.http('POST', '/v1/register', w.tokLou, { expectedAccountId: w.lou.id });
      expect(r.status, `inscription ${i + 1}`).toBe(200);
      nodes.push(r.json!.node as string);
    }
    // Au-delà : refus lisible (403, message qui explique le plafond et la sortie de secours).
    const refused = await w.http('POST', '/v1/register', w.tokLou, { expectedAccountId: w.lou.id });
    expect(refused.status).toBe(403);
    expect(JSON.stringify(refused.json)).toMatch(/postes inscrits/);
    // Les 16 premiers restent servis : tirage avec le premier nœud.
    const pull = await w.http('GET', '/v1/ops?after=0', w.tokLou, undefined, { 'x-pos-protocol': 'project-os-sync/2', 'x-pos-node': nodes[0]! });
    expect(pull.status).toBe(200);
    // Un autre compte n'est pas compté : Camille s'inscrit.
    expect((await w.http('POST', '/v1/register', w.tokCamille, { expectedAccountId: w.camille.id })).status).toBe(200);
    // Un nœud détaché (leave) libère sa place.
    expect((await w.http('POST', '/v1/leave', w.tokLou, { node: nodes[0]! })).json?.left).toBe(true);
    expect((await w.http('POST', '/v1/register', w.tokLou, { expectedAccountId: w.lou.id })).status).toBe(200);
  });
});

describe('SEC-F-3 : état initial réel servi par flux, borné', () => {
  it('archive complète en flux : 200, content-length, ZIP lisible, aucun temporaire laissé dans le dossier du point', async () => {
    const w = await world();
    const res = await fetch(`${w.url}/v1/snapshot`, { headers: { authorization: `Bearer ${w.tokCamille}` } });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    const body = Buffer.from(await res.arrayBuffer());
    expect(Number(res.headers.get('content-length'))).toBe(body.length);
    expect(res.headers.get('x-pos-sync-seq')).toMatch(/^\d+$/);
    expect(body.subarray(0, 2).toString('latin1')).toBe('PK'); // en-tête ZIP de la sauvegarde servie
    // Le fichier temporaire servi par flux est retiré après l'envoi ; aucun reliquat dans le dossier du point.
    await new Promise((r) => setTimeout(r, 400));
    expect(readdirSync(w.pointDir).filter((n) => n.startsWith('.etat') || n.startsWith('pos-point-etat'))).toEqual([]);
  });

  it('borne maxSnapshotBytes : un état au-delà reçoit un refus lisible, rien laissé', async () => {
    const w = await world();
    const small = srv.createSyncServer({ token: BOOT, host: '127.0.0.1', authority: w.authority, maxSnapshotBytes: 128 });
    try {
      await new Promise<void>((r) => small.listen(0, '127.0.0.1', () => r()));
      const port = (small.address() as AddressInfo).port;
      const res = await fetch(`http://127.0.0.1:${port}/v1/snapshot`, { headers: { authorization: `Bearer ${w.tokCamille}` } });
      expect(res.status).toBe(413);
      expect(await res.json()).toMatchObject({ error: 'too_large' });
      expect(readdirSync(w.pointDir).filter((n) => n.startsWith('.etat'))).toEqual([]);
    } finally {
      small.closeAllConnections?.();
      await new Promise<void>((r) => small.close(() => r()));
    }
  });
});

describe('SEC-F-5 : droits POSIX du magasin du point (ignoré sous Windows)', () => {
  it.skipIf(process.platform === 'win32')('dossier des contenus 0700, fichiers 0600 (comme le fichier de jetons)', async () => {
    env = testEnv();
    const dataDir = join(env.root, 'point');
    const store = new ContentStore(dataDir);
    try {
      expect(statSync(store.dir).mode & 0o777).toBe(0o700);
      expect(statSync(join(dataDir, 'contenus-du-point.sqlite')).mode & 0o777).toBe(0o600);
      const bytes = new TextEncoder().encode('contenu de test');
      const sha = ContentStore.digest(bytes);
      store.put(sha, 'p1', 'acc1', bytes);
      const file = join(store.dir, sha);
      expect(statSync(file).mode & 0o777).toBe(0o600);
      // Un temporaire de dépôt est privé dès sa création.
      const tmp = store.stageBytes(bytes);
      expect(statSync(tmp).mode & 0o777).toBe(0o600);
      store.putFile(sha, 'p2', 'acc1', tmp);
    } finally {
      store.close();
    }
  });
});

describe('SEC-D-1 (sync-server) : identifiants SQL d’introspection cités', () => {
  it('quoteIdent : toute valeur devient un identifiant inerte (guillemets échappés) — vérifiable en base', async () => {
    const { quoteIdent } = await import('../../src/backend/sync-server/sql-ident');
    env = testEnv();
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const db = a.requireSession().db;
    const hostile = `x"; DROP TABLE items; --`;
    db.exec(`CREATE TABLE ${quoteIdent(hostile)} (id TEXT PRIMARY KEY)`);
    db.run(`INSERT INTO ${quoteIdent(hostile)} (id) VALUES (?)`, 'v');
    // Le nom hostile est lu comme un identifiant, jamais exécuté : la table existe et les autres tables sont intactes.
    expect(db.all(`SELECT id FROM ${quoteIdent(hostile)}`)).toEqual([{ id: 'v' }]);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n).toBeGreaterThanOrEqual(0);
    db.exec(`DROP TABLE ${quoteIdent(hostile)}`);
    expect(db.get('SELECT name FROM sqlite_master WHERE name = ?', hostile)).toBeFalsy();
  });

  it('table à portée dont la clé primaire a un nom hostile : lue sans injection, verdict de portée conservé au tirage', async () => {
    const w = await world({
      beforeArchive: async (a) => {
        // Clé primaire au nom hostile (guillemet double) : la base du point est « hostile » par construction.
        a.requireSession().db.exec(`ALTER TABLE temoin_cibles RENAME COLUMN id TO "odd""pk"`);
      },
    });
    // Ligne hostile-schéma rattachée à Beta (que Lou ne lit pas), sous sa clé primaire renommée.
    w.p.requireSession().db.run(`INSERT INTO temoin_cibles ("odd""pk", project_id) VALUES ('hote-1', ?)`, w.beta);
    // Camille inscrit un nœud puis pousse une opération qui touche 'hote-1' (baseRevs) — appliquée au point.
    const reg = await w.http('POST', '/v1/register', w.tokCamille, { expectedAccountId: w.camille.id });
    const node = reg.json!.node as string;
    const itemId = newId();
    const op = {
      id: newId(),
      method: 'items.create',
      params: { projectId: w.alpha, typeKey: 'action', title: 'Objet Alpha' },
      createdIds: [itemId],
      baseRevs: { 'hote-1': 1 },
      accountId: w.camille.id,
      accountName: 'Camille',
      hlc: formatHlc({ wall: Date.now(), counter: 0, node }),
      at: new Date().toISOString(),
      node,
    };
    const pushed = await w.http('POST', '/v1/ops', w.tokCamille, { node, ops: [op] });
    expect((pushed.json!.results as { status: string }[])[0]!.status).toBe('applied');
    // Tirage de Camille (lit Alpha et Beta) : l'opération est servie.
    const pullCamille = await w.http('GET', '/v1/ops?after=0', w.tokCamille);
    expect((pullCamille.json!.ops as { id: string }[]).map((o) => o.id)).toContain(op.id);
    // Tirage de Lou (ne lit que Alpha) : 'hote-1' est une ligne de projet Beta — l'opération est retenue, sans
    // erreur SQL ni injection (la clé hostile est citée, pas interpolée).
    const pullLou = await w.http('GET', '/v1/ops?after=0', w.tokLou);
    expect(pullLou.status).toBe(200);
    expect((pullLou.json!.ops as { id: string }[]).map((o) => o.id)).not.toContain(op.id);
    // La table témoin reste en place : la requête était un SELECT cité, jamais un DROP injecté.
    expect(w.p.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM temoin_cibles`)!.n).toBe(1);
  });
});

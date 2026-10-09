/**
 * `sync.join` demande et applique l'état initial **réduit** à la portée du compte du jeton (R-48, ADR-K11 §B.1 ;
 * lot L1 de K, suite de l'état réduit servi au lot précédent) :
 * - le poste demande `GET /v1/snapshot?reduced=1` (paramètre vérifié sur la requête réelle) ; l'archive reçue —
 *   réduite aux projets lus par le compte — est appliquée par le chemin de préparation existant (retrait des données
 *   propres au poste `join`, puis ouverture) ; lignes hors portée, objets, événements, liens inter-projets, fichiers
 *   gérés et contenus absents de la copie ; plages `scope` de `sync_station_event_ranges` reçues ; clés étrangères
 *   cohérentes ;
 * - l'en-tête `x-pos-reduced` (en-tête, jamais un corps strict — leçon MC36-KS-1) distingue un état réduit d'un état
 *   complet ; le poste enregistre la portée servie (`sync_state.served_scope` : compte du jeton confirmé par
 *   l'inscription, projets gardés dans la copie, `reduced` vrai/faux) — base du tirage filtré et du réalignement
 *   réduit (suites de L1 et L2) ;
 * - un point qui ignore `?reduced=1` sert l'état complet sans l'en-tête : jonction dégradée en état complet,
 *   `served_scope.reduced` faux ;
 * - un point qui refuse de servir l'état réduit (réponse d'erreur : réduction impossible ou paramètre en échec) reçoit
 *   une seconde demande sans le paramètre — « le demandeur peut reprendre l'état complet » (`PointAuthority.snapshot`)
 *   — jonction en état complet, `served_scope.reduced` faux ;
 * - le tirage (`pull`) est filtré par compte depuis la suite de L1 : une opération sur un projet hors portée n'est
 *   jamais servie au poste (son numéro est sauté), couvert en détail par `sync-pull-filtre.test.ts`.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { POS_REDUCED_HEADER } from '../../src/core/sync';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { retiredStationEventRanges } from '../../src/backend/modules/sync/station';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SHA_ALPHA = 'a'.repeat(64);
const SHA_BETA = 'b'.repeat(64);
let env: TestEnv;
let root: string;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
const relays: Server[] = [];
afterEach(async () => {
  for (const s of relays.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env.cleanup();
});

function app(name: string, modules: BackendModule[] = [...BACKEND_MODULES, temoin()]): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules });
}

/** Module témoin : portées `account`, `project` (dont jonction) et fichiers gérés, repris de l'essai de l'état réduit. */
function temoin(): BackendModule {
  return {
    id: 'temoin',
    migrations: [
      {
        id: 'temoin.0001_scopes',
        description: 'tables de test des portées R-48',
        up: (db) =>
          db.exec(`
            CREATE TABLE temoin_prefs (id TEXT PRIMARY KEY, account_id TEXT, data TEXT);
            CREATE TABLE temoin_cibles (id TEXT PRIMARY KEY, project_id TEXT);
            CREATE TABLE temoin_joint (id TEXT PRIMARY KEY, cible_id TEXT);
            CREATE TABLE temoin_fichiers (id TEXT PRIMARY KEY, project_id TEXT, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);
          `),
      },
    ],
    replication: {
      replicatedTables: ['temoin_prefs', 'temoin_cibles', 'temoin_joint', 'temoin_fichiers'],
      managedFiles: [{ table: 'temoin_fichiers', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
    },
    tableScopes: {
      temoin_prefs: { kind: 'account', column: 'account_id', noAccountValues: ['local'] },
      temoin_cibles: { kind: 'project', project: { column: 'project_id' } },
      temoin_joint: { kind: 'project', project: { column: 'cible_id', via: [{ table: 'temoin_cibles', key: 'id', column: 'project_id' }] } },
      temoin_fichiers: { kind: 'project', project: { column: 'project_id' } },
    },
  };
}

/** Adresse et journal des requêtes brutes du point (chemins avec leur requête, pour vérifier `?reduced=1`). */
function listen(p: BackendApp, dir: string): { authority: PointAuthority; seen: string[] } {
  const authority = new PointAuthority(p, dir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  const seen: string[] = [];
  const original = server.listeners('request')[0] as (req: never, res: never) => void;
  server.removeAllListeners('request');
  server.on('request', (req, res) => {
    seen.push(`${req.method} ${req.url}`);
    original(req as never, res as never);
  });
  return { authority, seen };
}

/**
 * Espace d'équipe à deux projets avec lignes à toutes les portées (projet, lien inter-projets, compte, fichiers
 * gérés), Lou lectrice d'Alpha seulement ; point démarré sur l'archive ; A inscrit au point.
 */
async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const itemA = (await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Objet Alpha' })).id;
  const itemB = (await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta' })).id;
  await a.call('links.create', { projectId: alpha, fromId: itemA, toId: itemB, kind: 'depends_on' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  // Lignes témoins hors portée de Lou (Beta) et de compte (autre compte, « aucun compte », jonction absente).
  const db = a.requireSession().db;
  db.run(`INSERT INTO temoin_prefs (id, account_id, data) VALUES ('p-lou', ?, 'l'), ('p-camille', ?, 'c'), ('p-locale', 'local', 'x')`, lou.id, camille.id);
  db.run(`INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', ?), ('c-b', ?)`, alpha, beta);
  db.run(`INSERT INTO temoin_joint (id, cible_id) VALUES ('j-a', 'c-a'), ('j-b', 'c-b'), ('j-orpheline', 'absente')`);
  const files = join(root, 'espaces', 'A', 'files');
  mkdirSync(join(files, '.contents'), { recursive: true });
  writeFileSync(join(files, 'doc-alpha.txt'), 'alpha');
  writeFileSync(join(files, 'doc-beta.txt'), 'beta');
  writeFileSync(join(files, '.contents', SHA_ALPHA), 'contenu alpha');
  writeFileSync(join(files, '.contents', SHA_BETA), 'contenu beta');
  db.run(`INSERT INTO temoin_fichiers (id, project_id, path, sha256, size) VALUES ('f-a', ?, 'files/doc-alpha.txt', ?, 5), ('f-b', ?, 'files/doc-beta.txt', ?, 4)`, alpha, SHA_ALPHA, beta, SHA_BETA);
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const { seen } = listen(p, pointDir);
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    (await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json() as { token: string }).token;
  const louToken = await token(lou.id);
  const camilleToken = await token(camille.id);
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: camilleToken });
  await a.call('sync.register');
  return { a, p, url, seen, alpha, beta, itemA, itemB, camille, lou, louToken, camilleToken };
}

/** Jonction d'un poste neuf sous le jeton d'un compte. */
async function joinPoste(s: Awaited<ReturnType<typeof setup>>, name: string, token: string): Promise<{ b: BackendApp; dir: string; joined: { node: string; seq: number } }> {
  const b = app(name);
  const dir = join(root, 'espaces', name);
  const joined = await b.call('sync.join', { url: s.url, profile: 'poste', token, directory: dir });
  return { b, dir, joined };
}

/** Portée servie enregistrée par le poste (`sync_state.served_scope`). */
function servedScope(b: BackendApp): { accountId: string; projects: string[]; reduced: boolean } | null {
  const row = b.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`);
  return row ? (JSON.parse(row.value) as { accountId: string; projects: string[]; reduced: boolean }) : null;
}

describe('R-48 lot L1 : `sync.join` demande et applique l’état réduit', () => {
  it('jonction réduite : le poste ne reçoit que la portée du compte du jeton ; portée servie enregistrée', async () => {
    const s = await setup();
    const { b, dir, joined } = await joinPoste(s, 'B', s.louToken);

    // La requête réelle porte le paramètre (jamais « serveur réduit » sans que le poste l'ait demandé).
    expect(s.seen).toContain('GET /v1/snapshot?reduced=1');
    // L'en-tête distingue l'état réduit servi ; un compte restreint le reçoit aussi sans le paramètre (audit
    // 2026-10-09 : la réduction suit la portée réelle du compte, le drapeau ne lève jamais une réduction).
    const direct = await fetch(`${s.url}/v1/snapshot?reduced=1`, { headers: { authorization: `Bearer ${s.louToken}` } });
    expect(direct.headers.get(POS_REDUCED_HEADER)).toBe('1');
    expect((await fetch(`${s.url}/v1/snapshot`, { headers: { authorization: `Bearer ${s.louToken}` } })).headers.get(POS_REDUCED_HEADER)).toBe('1');

    expect(joined.node).not.toBe('');
    expect(joined.seq).toBe(0);
    const db = b.requireSession().db;
    // Copie appliquée réduite à Alpha : lignes projet, objet et événements hors portée absents ; le lien vers Beta
    // est remis **avec** son extrémité de remplacement (lot L5-2, « remis avec extrémité » — T1 dépassé).
    expect(db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id)).toEqual([s.alpha]);
    expect(db.all<{ id: string }>('SELECT id FROM items ORDER BY id').map((r) => r.id)).toEqual([s.itemA]);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(1);
    const end = db.get<{ link_id: string; item_id: string; project_id: string; title: string | null }>(`SELECT link_id, item_id, project_id, title FROM link_ends`)!;
    expect(end).toMatchObject({ item_id: s.itemB, project_id: s.beta, title: 'Objet Beta' });
    expect(db.get<{ id: string }>('SELECT id FROM links WHERE id = ?', end.link_id)).toBeTruthy();
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', s.beta)!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', s.alpha)!.n).toBeGreaterThan(0);
    // Portées `account` et jonction (`via`) du module témoin ; « origine seule » non remise.
    expect(db.all<{ id: string }>('SELECT id FROM temoin_prefs ORDER BY id').map((r) => r.id)).toEqual(['p-lou']);
    expect(db.all<{ id: string }>('SELECT id FROM temoin_cibles ORDER BY id').map((r) => r.id)).toEqual(['c-a']);
    expect(db.all<{ id: string }>('SELECT id FROM temoin_joint ORDER BY id').map((r) => r.id)).toEqual(['j-a']);
    expect(db.all<{ id: string }>('SELECT id FROM temoin_fichiers ORDER BY id').map((r) => r.id)).toEqual(['f-a']);
    // Fichier géré et contenu du magasin du projet hors portée absents de la copie reçue.
    expect(existsSync(join(dir, 'files', 'doc-alpha.txt'))).toBe(true);
    expect(existsSync(join(dir, 'files', 'doc-beta.txt'))).toBe(false);
    expect(existsSync(join(dir, 'files', '.contents', SHA_ALPHA))).toBe(true);
    expect(existsSync(join(dir, 'files', '.contents', SHA_BETA))).toBe(false);
    // Cohérence des clés étrangères et plages `scope` (Beta) reçues ; portée espace gardée entière.
    expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    const scope = retiredStationEventRanges(db).filter((r) => r.context === 'scope');
    expect(new Set(scope.map((r) => r.projectId))).toEqual(new Set([s.beta]));
    expect(scope.reduce((n, r) => n + r.count, 0)).toBeGreaterThan(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM access_accounts')!.n).toBe(2);
    // Données propres au poste retirées par le chemin de jonction (inchangé) : aucune ligne du poste origine.
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM access_local_choices')!.n).toBe(0);
    // Poste inscrit sous le compte du jeton ; portée servie enregistrée (compte, projets gardés, réduit).
    expect(await b.call('sync.node')).toMatchObject({ state: 'registered', tokenAccountId: s.lou.id });
    expect(servedScope(b)).toEqual({ accountId: s.lou.id, projects: [s.alpha], reduced: true });

    // Tirage filtré par compte (suite de L1) : l'opération sur Beta n'est jamais servie au poste de Lou (numéro sauté),
    // celle d'Alpha est appliquée ; aucun échec de rejeu n'est enregistré.
    await b.call('access.selectAccount', { accountId: s.lou.id });
    const alphaItem = (await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Alpha après jonction' })).id;
    const betaItem = (await s.a.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Beta après jonction' })).id;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    expect(db.get('SELECT 1 AS x FROM items WHERE id = ?', alphaItem)).toBeTruthy();
    expect(db.get('SELECT 1 AS x FROM items WHERE id = ?', betaItem)).toBeUndefined();
    expect(db.get<{ outcome: string }>(`SELECT outcome FROM sync_received WHERE outcome = 'failed'`)).toBeUndefined();
  });

  it('administrateur : jonction réduite, rien retiré (les deux projets), portée servie complète', async () => {
    const s = await setup();
    const { b, dir, joined } = await joinPoste(s, 'B-admin', s.camilleToken);
    expect(s.seen).toContain('GET /v1/snapshot?reduced=1');
    expect(joined.node).not.toBe('');
    const db = b.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(1);
    expect(db.all<{ id: string }>('SELECT id FROM temoin_fichiers ORDER BY id').map((r) => r.id)).toEqual(['f-a', 'f-b']);
    expect(existsSync(join(dir, 'files', 'doc-beta.txt'))).toBe(true);
    expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(await b.call('sync.node')).toMatchObject({ state: 'registered', tokenAccountId: s.camille.id });
    expect(servedScope(b)).toMatchObject({ accountId: s.camille.id, reduced: true });
    expect(servedScope(b)!.projects.slice().sort()).toEqual([s.alpha, s.beta].sort());
  });

  it('point qui ignore `?reduced=1` (ancien) : état complet servi, jonction réussie, portée servie non réduite', async () => {
    const s = await setup();
    // Relais qui retire le paramètre `reduced` de la requête (comportement d'un point ancien : il ignore l'option et
    // sert l'état complet, sans l'en-tête `x-pos-reduced`). Compte administrateur : la réduction déduite de la
    // portée réelle (audit 2026-10-09) ne change rien — il lit entièrement les deux projets, l'état reste complet.
    const up = new URL(s.url);
    const relay = createServer((req, res) => {
      const u = httpRequest({ host: up.hostname, port: up.port, path: (req.url ?? '').replace('?reduced=1', ''), method: req.method, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
      req.pipe(u);
    });
    relays.push(relay);
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    const relayUrl = `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;

    const b = app('B-vieux-point');
    const dir = join(root, 'espaces', 'B-vieux-point');
    const joined = await b.call('sync.join', { url: relayUrl, profile: 'poste', token: s.camilleToken, directory: dir });
    expect(joined.node).not.toBe('');
    const db = b.requireSession().db;
    // État complet reçu (comportement d'avant L1) : les deux projets, le lien et les lignes hors portée présents.
    expect(db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(1);
    expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(await b.call('sync.node')).toMatchObject({ state: 'registered', tokenAccountId: s.camille.id });
    expect(servedScope(b)).toMatchObject({ accountId: s.camille.id, reduced: false });
    expect(servedScope(b)!.projects.slice().sort()).toEqual([s.alpha, s.beta].sort());
  });

  it('point qui refuse de servir l’état réduit (500) : reprise sans le paramètre, jonction réussie, portée servie non réduite', async () => {
    const s = await setup();
    // Relais qui répond 500 à `?reduced=1` et relaie le reste : la réduction est refusée au point (état incohérent
    // pour la portée du compte, paramètre en échec) ; le poste reprend la demande sans le paramètre et reçoit l'état
    // complet — comportement d'avant L1 (« un échec ne sert rien », le demandeur reprend l'état complet). Compte
    // administrateur : sans le paramètre, la portée réelle est entière — l'état servi reste complet.
    const up = new URL(s.url);
    const relay = createServer((req, res) => {
      if ((req.url ?? '') === '/v1/snapshot?reduced=1') {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'INTERNAL', message: 'État réduit incohérent : état non servi.' }));
        return;
      }
      const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
      req.pipe(u);
    });
    relays.push(relay);
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    const relayUrl = `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;

    const b = app('B-refus-reduit');
    const dir = join(root, 'espaces', 'B-refus-reduit');
    const joined = await b.call('sync.join', { url: relayUrl, profile: 'poste', token: s.camilleToken, directory: dir });
    expect(joined.node).not.toBe('');
    const db = b.requireSession().db;
    // État complet reçu (le point a servi sans le paramètre) : les deux projets et le lien présents.
    expect(db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(1);
    expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(await b.call('sync.node')).toMatchObject({ state: 'registered', tokenAccountId: s.camille.id });
    expect(servedScope(b)).toMatchObject({ accountId: s.camille.id, reduced: false });
    expect(servedScope(b)!.projects.slice().sort()).toEqual([s.alpha, s.beta].sort());
  });
});

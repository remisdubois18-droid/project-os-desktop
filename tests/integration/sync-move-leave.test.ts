/**
 * C7 (d) et (e) (ADR-K10) : point déménagé (dossier du point recopié, même identité) suivi sans réinscription ; autre
 * point refusé sans y envoyer le jeton ; sortie d'un poste inscrit (nœud détaché au point, file gardée, retour au mode
 * individuel possible).
 */
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env.cleanup();
});

/** Application de test (revue MC11-K-9 : toujours par `env.makeApp`). */
function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

const pointNodes = (dir = 'point') => (JSON.parse(readFileSync(join(root, dir, 'jetons-des-comptes.json'), 'utf8')) as { nodes: { node: string; accountId: string }[] }).nodes;

async function point(name: string, dir: string, archive?: string) {
  const p = app(name);
  await openPointWorkspace(p, dir, archive);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, dir) });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { p, server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const first = await point('Point', join(root, 'point'), archive);
  await a.call('sync.configure', { url: first.url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  return { a, alpha, camille, first, archive };
}

describe('C7 (d) : point déménagé', () => {
  it('identité lue sans jeton ; même point à une autre adresse : suivi sans réinscription, file conservée et envoyée', async () => {
    const s = await setup();
    const identity = (await (await fetch(`${s.first.url}/v1/identity`)).json()) as { pointId: string };
    expect(identity.pointId).toMatch(/^[0-9a-f-]{36}$/);
    await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Pendant le déménagement' });
    // Déménagement : point arrêté, dossier entier recopié, relancé ailleurs.
    const srv = servers.pop()!;
    srv.closeAllConnections?.();
    await new Promise<void>((r) => srv.close(() => r()));
    s.first.p.dispose();
    cpSync(join(root, 'point'), join(root, 'point-demenage'), { recursive: true });
    const moved = await point('Point-demenage', join(root, 'point-demenage'));
    const before = (await s.a.call('sync.node')).node;
    const st = await s.a.call('sync.movePoint', { url: moved.url });
    expect(st).toMatchObject({ token: 'ok', node: { state: 'registered', node: before }, point: { url: moved.url } });
    // MC33-K-4 : le titulaire confirmé suit le nœud au déménagement (secret du nœud relié à la nouvelle adresse).
    expect((await s.a.call('sync.node')).tokenAccountId).toBe(s.camille.id);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
  });

  it('autre point (créé depuis une archive) : refus exact, adresse inchangée, jeton jamais envoyé', async () => {
    const s = await setup();
    const other = await point('Autre-point', join(root, 'autre-point'), s.archive);
    let authorized = 0;
    other.server.prependListener('request', (req) => {
      if (req.headers.authorization) authorized += 1;
    });
    await expect(s.a.call('sync.movePoint', { url: other.url })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/La nouvelle adresse est un autre point/) });
    expect((await s.a.call('sync.status')).point!.url).toBe(s.first.url);
    expect(authorized).toBe(0);
  });
});

describe('C7 (e) : sortie d’un poste inscrit', () => {
  it('nœud détaché au point ; file gardée et présentée ; retour au mode individuel possible', async () => {
    const s = await setup();
    const node = (await s.a.call('sync.node')).node!;
    await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Non envoyée' });
    await expect(s.a.call('access.disableTeam', { reason: 'fin' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const out = await s.a.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/nœud détaché au point ; 1 opération(?:s|\(s\))? non envoyée(?:s|\(s\))? gardée(?:s|\(s\))? ici/);
    expect(out.status).toMatchObject({ point: null, node: { state: 'not-registered' } });
    expect(pointNodes().map((n) => n.node)).not.toContain(node);
    // Détachement réel : la portée servie du nœud est effacée au point (protocole 2 — plus de nœud, plus de suivi).
    expect(s.first.p.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key = ?`, `served_scope:${node}`)).toBeFalsy();
    expect((await s.a.call('sync.journal')).entries).toEqual([expect.objectContaining({ state: 'local', reason: 'not-registered', resendable: true })]);
    await s.a.call('access.disableTeam', { reason: 'fin' });
    expect((await s.a.call('access.status')).team).toBe(false);
  });

  it('le point n’avait pas ce nœud : dit tel quel, jamais « détaché » (MC11-K-4)', async () => {
    const s = await setup();
    const node = (await s.a.call('sync.node')).node!;
    // Nœud déjà retiré au point (par exemple par son administrateur) : la réponse est `left: false`.
    const file = join(root, 'point', 'jetons-des-comptes.json');
    const f = JSON.parse(readFileSync(file, 'utf8')) as { nodes: { node: string }[] };
    f.nodes = f.nodes.filter((n) => n.node !== node);
    writeFileSync(file, JSON.stringify(f));
    const out = await s.a.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/le point n’avait pas ce nœud attribué à ce compte \(rien à détacher\)/);
    expect(out.message).not.toMatch(/nœud détaché au point/);
    expect(out.status).toMatchObject({ point: null, node: { state: 'not-registered' } });
  });

  it('un compte ne détache jamais le nœud d’un autre compte (MC11-K-3)', async () => {
    const s = await setup();
    const node = (await s.a.call('sync.node')).node!;
    const lou = await s.a.call('access.createAccount', { name: 'Lou' });
    await s.a.call('sync.syncNow');
    const louToken = (await s.a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
    const res = await fetch(`${s.first.url}/v1/leave`, { method: 'POST', headers: { authorization: `Bearer ${louToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ node }) });
    expect([res.status, await res.json()]).toEqual([200, { node, left: false }]);
    expect(pointNodes()).toContainEqual(expect.objectContaining({ node, accountId: s.camille.id }));
    // La portée suivie du nœud survit au « leave » étranger (revue CTRL nº6, §c : la suppression ne s'exécute que si
    // le détachement a réellement eu lieu — sinon le tirage de la victime servirait hors copie et resterait en panne).
    expect(s.first.p.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key = ?`, `served_scope:${node}`)).toBeTruthy();
    // Le poste de Camille reste inscrit et synchronise.
    await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Après la tentative de Lou' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
  });
});

describe('MC11-P-3 : révocation d’un jeton de compte', () => {
  it('rend `revoked: true` pour un jeton actif, `revoked: false` quand aucun jeton n’était actif', async () => {
    const s = await setup();
    const lou = await s.a.call('access.createAccount', { name: 'Lou' });
    await s.a.call('sync.syncNow');
    expect(await s.a.call('sync.revokeAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).toEqual({ accountId: lou.id, revoked: false });
    await s.a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
    expect(await s.a.call('sync.revokeAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).toEqual({ accountId: lou.id, revoked: true });
    expect(await s.a.call('sync.revokeAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).toEqual({ accountId: lou.id, revoked: false });
  });
});

describe('P-9 : rejoindre sans coffre', () => {
  it('jeton non enregistrable (coffre indisponible) : message complet, espace rejoint ouvert, poste non inscrit', async () => {
    const s = await setup();
    const token = (await s.a.call('sync.issueAccountToken', { accountId: s.camille.id, bootstrapToken: BOOT })).token;
    const b = env.makeApp({ settingsDir: join(root, 'reglages-B'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'B', secrets: new MemorySecretStore(false) });
    const dir = join(root, 'espaces', 'B');
    await expect(b.call('sync.join', { url: s.first.url, profile: 'poste', token, directory: dir })).rejects.toMatchObject({
      message: expect.stringMatching(/L’espace rejoint a été créé et ouvert \(.*\) mais ce poste n’est pas inscrit/),
    });
    expect(b.currentSession?.info.directory).toBe(dir);
    expect((await b.call('sync.node')).state).not.toBe('registered');
  });
});

/** Coffre en mémoire qui peut devenir illisible (trousseau changé : lecture `INTERNAL`). */
class FlakySecrets extends MemorySecretStore {
  unreadable = false;
  override get(key: string): string | null {
    if (this.unreadable) throw new PosError('INTERNAL', 'Secret illisible sur ce poste : saisissez-le de nouveau.');
    return super.get(key);
  }
}

describe('MC30-K-2, MC30-K-3 : sortie d’un poste dont le coffre est illisible', () => {
  it('message exact : nœud non lu, non détaché au point ; le point le garde ; motif de l’opération gardée juste', async () => {
    const s = await setup();
    const token = (await s.a.call('sync.issueAccountToken', { accountId: s.camille.id, bootstrapToken: BOOT })).token;
    const vault = new FlakySecrets();
    const b = env.makeApp({ settingsDir: join(root, 'reglages-B'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'B', secrets: vault });
    await b.call('sync.join', { url: s.first.url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: s.camille.id });
    const node = (await b.call('sync.node')).node!;
    await b.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Écrite inscrite, non envoyée' });
    // Poste rouvert avec un coffre devenu illisible (trousseau changé) : le nœud n'est pas lu.
    b.dispose();
    vault.unreadable = true;
    const b2 = env.makeApp({ settingsDir: join(root, 'reglages-B'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'B', secrets: vault });
    await b2.call('workspace.open', { directory: join(root, 'espaces', 'B') });
    await b2.call('access.selectAccount', { accountId: s.camille.id });
    expect((await b2.call('sync.node')).state).toBe('unreadable');
    const out = await b2.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/nœud de ce poste illisible ici : non détaché au point s’il était inscrit ; son administrateur peut révoquer le jeton de ce compte/);
    expect(out.message).not.toMatch(/aucun nœud à détacher|nœud détaché au point/);
    expect(pointNodes().map((n) => n.node)).toContain(node);
    const journal = await b2.call('sync.journal');
    expect(journal.entries).toEqual([expect.objectContaining({ state: 'local', reason: 'not-registered', reasonLabel: 'poste non inscrit au point (à l’écriture, ou sorti de l’équipe avant l’envoi)' })]);
  });
});

describe('RW-K-1 (recette Windows) : sortie d’un poste dont le coffre est lisible mais ne contient pas le nœud', () => {
  it('espace inscrit, nœud absent du coffre de ce poste : dit non détaché au point, jamais « aucun nœud à détacher »', async () => {
    const s = await setup();
    const token = (await s.a.call('sync.issueAccountToken', { accountId: s.camille.id, bootstrapToken: BOOT })).token;
    const b = env.makeApp({ settingsDir: join(root, 'reglages-B'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'B', secrets: new MemorySecretStore() });
    await b.call('sync.join', { url: s.first.url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: s.camille.id });
    const node = (await b.call('sync.node')).node!;
    b.dispose();
    // Même espace rouvert sur un poste dont le coffre fonctionne mais ne contient pas ce nœud (comme l'application sous
    // Windows avec DPAPI, après une inscription faite par un autre coffre).
    const b2 = env.makeApp({ settingsDir: join(root, 'reglages-B2'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'B', secrets: new MemorySecretStore() });
    await b2.call('workspace.open', { directory: join(root, 'espaces', 'B') });
    await b2.call('access.selectAccount', { accountId: s.camille.id });
    expect((await b2.call('sync.node')).state).toBe('not-registered');
    const out = await b2.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/nœud de ce poste absent du coffre de ce poste alors que l’espace a été inscrit au point : non détaché au point ; son administrateur peut révoquer le jeton de ce compte/);
    expect(out.message).not.toMatch(/aucun nœud à détacher|nœud détaché au point/);
    // Le nœud reste attribué au point : le message dit vrai.
    expect(pointNodes().map((n) => n.node)).toContain(node);
  });

  it('MC56-K-1 : adresse changée vers un autre point (`sync.configure`) : nœud lié à une autre adresse, dit tel quel', async () => {
    const s = await setup();
    const node = (await s.a.call('sync.node')).node!;
    const other = await point('Autre-point', join(root, 'autre-point'), s.archive);
    await s.a.call('sync.configure', { url: other.url, profile: 'poste' });
    expect((await s.a.call('sync.node')).state).toBe('not-registered');
    const out = await s.a.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/nœud de ce poste lié à une autre adresse de point : non détaché à cette adresse-là ; son administrateur peut révoquer le jeton de ce compte/);
    expect(out.message).not.toMatch(/absent du coffre|aucun nœud à détacher|nœud détaché au point/);
    // Le nœud reste attribué au premier point, jamais au second.
    expect(pointNodes().map((n) => n.node)).toContain(node);
    // Le second point n'a émis aucun jeton ni attribué aucun nœud (pas de fichier des jetons).
    expect(existsSync(join(root, 'autre-point', 'jetons-des-comptes.json')) ? pointNodes('autre-point').map((n) => n.node) : []).not.toContain(node);
  });

  it('espace d’équipe jamais inscrit, coffre lisible : « aucun nœud à détacher » reste juste', async () => {
    const s = await setup();
    const c = app('C');
    await c.call('workspace.create', { directory: join(root, 'espaces', 'C'), name: 'Jamais inscrit' });
    await c.call('access.enableTeam', { confirm: true });
    await c.call('sync.configure', { url: s.first.url, profile: 'poste' });
    expect((await c.call('sync.node')).state).toBe('not-registered');
    const out = await c.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/Ce poste a quitté l’équipe : aucun nœud à détacher ;/);
  });
});

/** Coffre en mémoire dont le secret du nœud peut devenir malformé (valeur qui n'a plus la forme d'un secret lié). */
class MalformedNodeSecrets extends MemorySecretStore {
  malformed: string | null = null;
  override get(key: string): string | null {
    const v = super.get(key);
    return this.malformed !== null && key.startsWith('sync/node-') && v !== null ? this.malformed : v;
  }
}

describe('MC57-K-2, MC58-K-1 : secret du nœud malformé', () => {
  // Valeur non JSON, et formes JSON qui ne sont pas celles d'un secret lié (`bindSecret` : `v` 1, `secret` et `origin`
  // textes) : version inconnue, champ absent ou d'un autre type, JSON qui n'est pas un objet.
  const FORMS = [
    'pas un secret lié',
    JSON.stringify({ v: 2, secret: 'x', origin: 'http://127.0.0.1:1' }),
    JSON.stringify({ secret: 'x', origin: 'http://127.0.0.1:1' }),
    JSON.stringify({ v: 1, origin: 'http://127.0.0.1:1' }),
    JSON.stringify({ v: 1, secret: 'x' }),
    JSON.stringify({ v: 1, secret: 'x', origin: 7 }),
    'null',
  ];
  it.each(FORMS)('sortie avec le secret %s : dit « illisible », jamais « lié à une autre adresse » ; le nœud reste au point', async (form) => {
    const s = await setup();
    const token = (await s.a.call('sync.issueAccountToken', { accountId: s.camille.id, bootstrapToken: BOOT })).token;
    const vault = new MalformedNodeSecrets();
    const b = env.makeApp({ settingsDir: join(root, 'reglages-B'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'B', secrets: vault });
    await b.call('sync.join', { url: s.first.url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: s.camille.id });
    const node = (await b.call('sync.node')).node!;
    b.dispose();
    vault.malformed = form;
    const b2 = env.makeApp({ settingsDir: join(root, 'reglages-B'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'B', secrets: vault });
    await b2.call('workspace.open', { directory: join(root, 'espaces', 'B') });
    await b2.call('access.selectAccount', { accountId: s.camille.id });
    const out = await b2.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/nœud de ce poste illisible ici : non détaché au point s’il était inscrit/);
    expect(out.message).not.toMatch(/autre adresse|absent du coffre|aucun nœud à détacher/);
    expect(pointNodes().map((n) => n.node)).toContain(node);
  });
});

describe('MC30-K-4 : droits de l’écran et refus de l’API pour `sync.movePoint` et `sync.leave`', () => {
  it('lecture seule, droits sur un projet seulement, capacité nommée, administrateur : décision de l’écran et code de l’API', async () => {
    const s = await setup();
    const other = await point('Autre-point', join(root, 'autre-point'), s.archive);
    const account = async (name: string, permissions: { grant: object; scope: object }[]) => {
      const acc = await s.a.call('access.createAccount', { name });
      const role = await s.a.call('access.createRole', { name: `Rôle ${name}`, permissions: permissions as never });
      await s.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
      return acc;
    };
    const lou = await account('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }]);
    const noe = await account('Noé', [{ grant: { kind: 'all' }, scope: { kind: 'project', projectId: s.alpha } }]);
    const sam = await account('Sam', [{ grant: { kind: 'capability', method: 'sync.movePoint' }, scope: { kind: 'workspace' } }]);
    const decisions = async (accountId: string) => {
      await s.a.call('access.selectAccount', { accountId });
      const caps = (await s.a.call('access.myPermissions', {})).capabilities;
      return ['sync.movePoint', 'sync.leave'].map((m) => caps.find((c) => c.method === m)!.decision);
    };
    const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: PosError) => e.code);
    expect(await decisions(lou.id)).toEqual(['denied', 'denied']);
    expect(await code(s.a.call('sync.movePoint', { url: other.url }))).toBe('FORBIDDEN');
    expect(await code(s.a.call('sync.leave', { confirm: true }))).toBe('FORBIDDEN');
    expect(await decisions(noe.id)).toEqual(['partial', 'partial']);
    await expect(s.a.call('sync.movePoint', { url: other.url })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/Alpha/) });
    expect(await code(s.a.call('sync.leave', { confirm: true }))).toBe('FORBIDDEN');
    expect(await decisions(sam.id)).toEqual(['granted', 'denied']);
    // La garde passe : refus suivant, celui de l'identité (autre point).
    expect(await code(s.a.call('sync.movePoint', { url: other.url }))).toBe('VALIDATION');
    expect(await code(s.a.call('sync.leave', { confirm: true }))).toBe('FORBIDDEN');
    expect(await decisions(s.camille.id)).toEqual(['granted', 'granted']);
    expect((await s.a.call('sync.status')).point!.url).toBe(s.first.url);
    expect(await code(s.a.call('sync.movePoint', { url: other.url }))).toBe('VALIDATION');
    expect(await code(s.a.call('sync.leave', { confirm: true }))).toBe('ok');
  });
});

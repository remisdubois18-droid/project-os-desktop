/**
 * DOC-2, étape A — contenu d'espace au point (extension additive du magasin des contenus, zone K).
 * Un modèle de document est de portée espace, sans projet : le magasin du point exigeait (empreinte, projet). Forme choisie :
 * table à part `space_contents` (clé = empreinte seule) et dossier à part `contenus-d-espace/`, route `?scope=space`.
 * - dépôt et lecture par deux comptes, octets rendus à l'octet près ; `HEAD` ;
 * - refus : compte sans droit d'écriture, jeton retiré, compte désactivé, jeton inconnu ;
 * - contenu de projet inchangé (clé (empreinte, projet) ; aucune fuite entre les deux formes) ;
 * - ramasse-miettes : un contenu d'espace référencé reste, il est retiré quand plus rien ne le référence ;
 * - poste : dépôt, réception et pose d'un fichier géré d'espace (`ManagedFiles`), point ancien refusé sans arrêt ;
 * - état réduit servi à un poste qui rejoint : la ligne et son contenu d'espace arrivent.
 * Statut de la preuve : « intégré (Linux), postes simulés ».
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ManagedFiles, type ContentCycle, type ManagedRequest } from '../../src/backend/modules/sync/contents';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { ContentStore } from '../../src/backend/sync-server/contents';
import { contentReferenced, sweepCandidates } from '../../src/backend/sync-server/shared-contents';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
const stores: ContentStore[] = [];
const contexts = new Map<string, ModuleContext>();
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  for (const s of stores.splice(0)) s.close();
  contexts.clear();
  env.cleanup();
});

/** Module de test : une table de fichiers gérés **sans colonne de projet** (= fichier d'espace). */
const espacesModule: BackendModule = {
  id: 'espaces',
  migrations: [
    {
      id: 'espaces.0001_tables',
      description: 'fichiers d’espace de test',
      up: (db) => db.exec(`CREATE TABLE espace_files (id TEXT PRIMARY KEY, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);`),
    },
  ],
  createHandlers: (ctx: ModuleContext) => {
    contexts.set('espaces', ctx);
    return {};
  },
  replication: { replicatedTables: ['espace_files'], managedFiles: [{ table: 'espace_files', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size' }] },
  tableScopes: { espace_files: { kind: 'workspace' } },
};
const MODULES: BackendModule[] = [...BACKEND_MODULES, espacesModule];

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: MODULES });
}

async function world() {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const zoe = await a.call('access.createAccount', { name: 'Zoé' });
  const ines = await a.call('access.createAccount', { name: 'Inès' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokenOf = async (id: string) => (await a.call('sync.issueAccountToken', { accountId: id, bootstrapToken: BOOT })).token;
  const tokens = { camille: await tokenOf(camille.id), lou: await tokenOf(lou.id), zoe: await tokenOf(zoe.id), ines: await tokenOf(ines.id) };
  await a.call('sync.setToken', { token: tokens.camille });
  await a.call('sync.register');
  /** Requête de contenu d'espace (`scope=space`) ou de projet (`projectId=`). */
  const req = (token: string, method: string, key: string, where: { space?: boolean; projectId?: string; raw?: string } = { space: true }, body?: Uint8Array) => {
    const query = where.raw ?? (where.space ? '?scope=space' : where.projectId ? `?projectId=${where.projectId}` : '');
    return fetch(`${url}/v1/contents/${key}${query}`, { method, headers: { authorization: `Bearer ${token}` }, body });
  };
  const spaceRows = () => {
    const db = new DatabaseSync(join(pointDir, 'contenus-du-point.sqlite'), { readOnly: true });
    try {
      return (db.prepare('SELECT sha256 FROM space_contents ORDER BY sha256').all() as { sha256: string }[]).map((r) => r.sha256);
    } finally {
      db.close();
    }
  };
  return { a, p, alpha, camille, lou, zoe, ines, tokens, req, spaceRows, pointDir, url, authority, archive };
}

/** Octets non textuels : tous les octets de 0 à 255, deux fois. */
const BINARY = new Uint8Array([...Array(256).keys(), ...Array(256).keys()]);
const TEXT = new TextEncoder().encode('Modèle de document partagé avec l’équipe');

describe('DOC-2 A — contenu d’espace au point : dépôt, lecture, refus', () => {
  it('dépôt par un compte qui écrit, lecture par deux autres comptes de l’espace, octets rendus à l’octet près', async () => {
    const w = await world();
    const key = sha(BINARY);
    const put = await w.req(w.tokens.camille, 'PUT', key, { space: true }, BINARY);
    expect([put.status, await put.json()]).toEqual([200, { sha256: key, size: BINARY.length, projectId: null }]);
    // Lou (lecture d'un projet seulement) et Zoé (aucun rôle) sont membres de l'espace : elles lisent un modèle.
    for (const token of [w.tokens.lou, w.tokens.zoe]) {
      const got = await w.req(token, 'GET', key);
      expect(got.status).toBe(200);
      expect(Buffer.from(await got.arrayBuffer()).equals(Buffer.from(BINARY))).toBe(true);
    }
    // Idempotent : un second dépôt de la même empreinte est accepté, une seule ligne au magasin.
    expect((await w.req(w.tokens.camille, 'PUT', key, { space: true }, BINARY)).status).toBe(200);
    expect(w.spaceRows()).toEqual([key]);
    // Le contenu de l'espace est un fichier du dossier à part, jamais celui des contenus de projet.
    expect(readFileSync(join(w.pointDir, 'contenus-d-espace', key)).equals(Buffer.from(BINARY))).toBe(true);
    expect(existsSync(join(w.pointDir, 'contenus-du-point', key))).toBe(false);
  });

  it('HEAD : présent (taille, aucun projet), inconnu → 404 ; remises comptées', async () => {
    const w = await world();
    const key = sha(TEXT);
    expect((await w.req(w.tokens.lou, 'HEAD', key)).status).toBe(404);
    await w.req(w.tokens.camille, 'PUT', key, { space: true }, TEXT);
    const head = await w.req(w.tokens.lou, 'HEAD', key);
    expect(head.status).toBe(200);
    expect(head.headers.get('x-pos-content-size')).toBe(String(TEXT.length));
    expect(head.headers.get('x-pos-project')).toBeNull();
    // Le déposant voit le nombre de remises ; une lectrice, non.
    await w.req(w.tokens.lou, 'GET', key);
    expect((await w.req(w.tokens.camille, 'HEAD', key)).headers.get('x-pos-deliveries')).toBe('1');
    expect(head.headers.get('x-pos-deliveries')).toBeNull();
  });

  it('dépôt refusé à un compte qui n’écrit nulle part (lecture seule, sans rôle) ; empreinte fausse refusée ; rien n’est rangé', async () => {
    const w = await world();
    const key = sha(TEXT);
    for (const token of [w.tokens.lou, w.tokens.zoe]) {
      const r = await w.req(token, 'PUT', key, { space: true }, TEXT);
      expect([r.status, r.headers.get('x-pos-error')]).toEqual([403, 'no_write_access']);
    }
    const bad = await w.req(w.tokens.camille, 'PUT', 'a'.repeat(64), { space: true }, TEXT);
    expect([bad.status, bad.headers.get('x-pos-error')]).toEqual([400, 'sha_mismatch']);
    expect(w.spaceRows()).toEqual([]);
  });

  it('non-membre : jeton inconnu, jeton retiré, compte désactivé → aucun accès, ni lecture ni dépôt', async () => {
    const w = await world();
    const key = sha(TEXT);
    await w.req(w.tokens.camille, 'PUT', key, { space: true }, TEXT);
    // Jeton inconnu du point.
    for (const method of ['GET', 'HEAD', 'PUT']) {
      const r = await w.req('x'.repeat(40), method, key, { space: true }, method === 'PUT' ? TEXT : undefined);
      expect([401, 403], method).toContain(r.status);
    }
    // Jeton retiré (révoqué) : refusé.
    await w.a.call('sync.revokeAccountToken', { accountId: w.ines.id, bootstrapToken: BOOT });
    expect((await w.req(w.tokens.ines, 'GET', key)).status).toBe(403);
    // Compte désactivé après coup (la décision de l'équipe arrive au point par la synchronisation) : refusé.
    const zoeAccount = (await w.a.call('access.accounts')).find((x) => x.id === w.zoe.id)!;
    await w.a.call('access.updateAccount', { id: w.zoe.id, rev: zoeAccount.rev, active: false });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const off = await w.req(w.tokens.zoe, 'GET', key);
    expect(off.status).toBe(403);
    const offPut = await w.req(w.tokens.zoe, 'PUT', key, { space: true }, TEXT);
    expect(offPut.status).toBe(403);
  });

  it('forme refusée proprement : projet et espace ensemble, valeur de portée inconnue → 400 ; sans portée ni projet → project_required', async () => {
    const w = await world();
    const key = sha(TEXT);
    const both = await w.req(w.tokens.camille, 'PUT', key, { raw: `?scope=space&projectId=${w.alpha}` }, TEXT);
    expect([both.status, both.headers.get('x-pos-error')]).toEqual([400, 'invalid_scope']);
    const unknown = await w.req(w.tokens.camille, 'GET', key, { raw: '?scope=equipe' });
    expect([unknown.status, unknown.headers.get('x-pos-error')]).toEqual([400, 'invalid_scope']);
    const none = await w.req(w.tokens.camille, 'PUT', key, { raw: '' }, TEXT);
    expect([none.status, none.headers.get('x-pos-error')]).toEqual([400, 'project_required']);
    expect(w.spaceRows()).toEqual([]);
  });
});

describe('DOC-2 A — le contenu de projet ne change pas, aucune fuite entre les deux formes', () => {
  it('contenu de projet : dépôt, lecture par le lecteur du projet, 404 pour qui ne lit pas ; clé (empreinte, projet) inchangée', async () => {
    const w = await world();
    const key = sha(TEXT);
    const put = await w.req(w.tokens.camille, 'PUT', key, { projectId: w.alpha }, TEXT);
    expect([put.status, await put.json()]).toEqual([200, { sha256: key, size: TEXT.length, projectId: w.alpha }]);
    expect((await w.req(w.tokens.lou, 'GET', key, { projectId: w.alpha })).status).toBe(200);
    expect((await w.req(w.tokens.zoe, 'GET', key, { projectId: w.alpha })).status).toBe(404);
    expect(w.spaceRows()).toEqual([]);
  });

  it('un contenu de projet n’est pas lisible par la route d’espace, et un contenu d’espace ne l’est pas par la route d’un projet', async () => {
    const w = await world();
    const projectBytes = new TextEncoder().encode('Contenu de projet');
    const spaceBytes = new TextEncoder().encode('Contenu d’espace');
    await w.req(w.tokens.camille, 'PUT', sha(projectBytes), { projectId: w.alpha }, projectBytes);
    await w.req(w.tokens.camille, 'PUT', sha(spaceBytes), { space: true }, spaceBytes);
    // Zoé lit l'espace, pas le projet : le contenu du projet reste invisible pour elle par la route d'espace.
    for (const method of ['GET', 'HEAD']) {
      expect((await w.req(w.tokens.zoe, method, sha(projectBytes), { space: true })).status, method).toBe(404);
      expect((await w.req(w.tokens.lou, method, sha(projectBytes), { space: true })).status, method).toBe(404);
      expect((await w.req(w.tokens.lou, method, sha(spaceBytes), { projectId: w.alpha })).status, method).toBe(404);
    }
    // Sans portée ni projet, un contenu d'espace n'est pas non plus trouvé (la clé d'un contenu de projet reste le couple).
    expect((await w.req(w.tokens.camille, 'GET', sha(spaceBytes), { raw: '' })).status).toBe(404);
  });

  it('le même octet déposé en espace et en projet : deux entrées distinctes, retrait de l’une sans toucher l’autre', async () => {
    const w = await world();
    const key = sha(TEXT);
    const store = new ContentStore(w.pointDir);
    stores.push(store);
    await w.req(w.tokens.camille, 'PUT', key, { space: true }, TEXT);
    await w.req(w.tokens.camille, 'PUT', key, { projectId: w.alpha }, TEXT);
    expect(store.remove(key, null)).toBe(true);
    expect(store.get(key, null)).toBeNull();
    expect(store.get(key, w.alpha)).not.toBeNull();
    expect(Buffer.from(readFileSync(store.get(key, w.alpha)!.file)).equals(Buffer.from(TEXT))).toBe(true);
    expect(store.remove(key, null)).toBe(false);
  });
});

describe('DOC-2 A — ramasse-miettes du contenu d’espace', () => {
  it('référencé par une ligne gérée sans projet : jamais candidat ; non référencé : candidat ; une fois la ligne retirée, retiré au balayage', async () => {
    const w = await world();
    const now = { t: Date.parse('2026-10-27T10:00:00Z') };
    const store = new ContentStore(w.pointDir);
    stores.push(store);
    const au = new PointAuthority(w.p, w.pointDir, undefined, { now: () => now.t, graceMs: 60_000 });
    authorities.push(au);
    const db = w.p.requireSession().db;
    const kept = sha(new TextEncoder().encode('modèle référencé'));
    const orphan = sha(new TextEncoder().encode('modèle orphelin'));
    store.put(kept, null, 'acct', new TextEncoder().encode('modèle référencé'));
    store.put(orphan, null, 'acct', new TextEncoder().encode('modèle orphelin'));
    db.run('INSERT INTO espace_files (id, path, sha256, size) VALUES (?, ?, ?, ?)', 'f1', 'files/espace/f1', kept, 16);

    const modules = w.p.modules;
    expect(contentReferenced(db, modules, { sha256: kept, projectId: null })).toBe(true);
    expect(contentReferenced(db, modules, { sha256: orphan, projectId: null })).toBe(false);
    // Une ligne d'espace référence aussi, par prudence, le même contenu rangé sous un projet (comportement d'avant).
    expect(contentReferenced(db, modules, { sha256: kept, projectId: w.alpha })).toBe(true);
    const cands = sweepCandidates(db, modules, store.keys());
    expect(cands).toContainEqual({ sha256: orphan, projectId: null });
    expect(cands).not.toContainEqual({ sha256: kept, projectId: null });

    // Balayage : le délai de grâce protège l'orphelin, puis il est retiré ; le référencé reste, même très longtemps après.
    expect(au.sweepContents()).toBe(0);
    now.t += 30_000;
    expect(au.sweepContents()).toBe(0);
    expect(store.get(orphan, null)).not.toBeNull();
    now.t += 60_000;
    expect(au.sweepContents()).toBe(1);
    expect(store.get(orphan, null)).toBeNull();
    expect(existsSync(join(w.pointDir, 'contenus-d-espace', orphan))).toBe(false);
    now.t += 100 * 60_000;
    expect(au.sweepContents()).toBe(0);
    expect(store.get(kept, null)).not.toBeNull();

    // Plus rien ne le référence (ligne retirée, ex. brouillon abandonné) : marqué puis retiré après la grâce.
    db.run('DELETE FROM espace_files WHERE id = ?', 'f1');
    expect(contentReferenced(db, modules, { sha256: kept, projectId: null })).toBe(false);
    expect(au.sweepContents()).toBe(0);
    now.t += 60_000;
    expect(au.sweepContents()).toBe(1);
    expect(store.get(kept, null)).toBeNull();
  });

  it('au démarrage du point : un contenu d’espace référencé reste servi, jamais retiré par un redémarrage', async () => {
    const w = await world();
    const bytes = new TextEncoder().encode('modèle gardé au redémarrage');
    const key = sha(bytes);
    await w.req(w.tokens.camille, 'PUT', key, { space: true }, bytes);
    w.p.requireSession().db.run('INSERT INTO espace_files (id, path, sha256, size) VALUES (?, ?, ?, ?)', 'f1', 'files/espace/f1', key, bytes.length);
    authorities.push(new PointAuthority(w.p, w.pointDir));
    expect((await w.req(w.tokens.lou, 'GET', key)).status).toBe(200);
    expect(w.spaceRows()).toEqual([key]);
  });
});

describe('DOC-2 A — poste : fichiers gérés d’espace (dépôt, réception, pose), point ancien', () => {
  /** Poste B rejoint (état réduit servi) ; `ManagedFiles` de B branché sur le point par la route `?scope=space`. */
  it('état réduit servi à un poste qui rejoint : la ligne d’espace arrive, son contenu est reçu du point et posé à l’octet près', async () => {
    const w = await world();
    const key = sha(BINARY);
    await w.req(w.tokens.camille, 'PUT', key, { space: true }, BINARY);
    w.p.requireSession().db.run('INSERT INTO espace_files (id, path, sha256, size) VALUES (?, ?, ?, ?)', 'f1', 'files/espace/f1/modele.bin', key, BINARY.length);
    const b = app('Bruno');
    await b.call('sync.join', { url: w.url, profile: 'poste', token: w.tokens.camille, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: w.camille.id });
    for (let i = 0; i < 3; i++) expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(b.requireSession().db.all('SELECT id, sha256 FROM espace_files')).toEqual([{ id: 'f1', sha256: key }]);
    const file = join(b.requireSession().info.directory, 'files', 'espace', 'f1', 'modele.bin');
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).equals(Buffer.from(BINARY))).toBe(true);
  });

  it('réalignement : un poste qui perd un projet garde la ligne d’espace et son contenu d’espace, posé à l’octet près', async () => {
    const w = await world();
    const key = sha(BINARY);
    await w.req(w.tokens.camille, 'PUT', key, { space: true }, BINARY);
    w.p.requireSession().db.run('INSERT INTO espace_files (id, path, sha256, size) VALUES (?, ?, ?, ?)', 'f1', 'files/espace/f1/modele.bin', key, BINARY.length);
    // Bruno écrit sur Alpha et sur Beta ; l'attribution de Beta lui est retirée plus tard.
    const beta = (await w.a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
    const bruno = await w.a.call('access.createAccount', { name: 'Bruno' });
    const ecriture = await w.a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await w.a.call('access.assign', { accountId: bruno.id, roleId: ecriture.id, scope: { kind: 'project', projectId: w.alpha } });
    const onBeta = await w.a.call('access.assign', { accountId: bruno.id, roleId: ecriture.id, scope: { kind: 'project', projectId: beta } });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const token = (await w.a.call('sync.issueAccountToken', { accountId: bruno.id, bootstrapToken: BOOT })).token;
    const b = app('Bruno');
    await b.call('sync.join', { url: w.url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: bruno.id });
    for (let i = 0; i < 3; i++) expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    const file = join(b.requireSession().info.directory, 'files', 'espace', 'f1', 'modele.bin');
    expect(readFileSync(file).equals(Buffer.from(BINARY))).toBe(true);

    await w.a.call('access.unassign', { id: onBeta.id });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(res).toMatchObject({ ok: true, realigned: true });
    expect(b.requireSession().db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([w.alpha]);
    // Ligne d'espace et contenu gardés (désignés par la copie servie), fichier présent et identique.
    expect(b.requireSession().db.all('SELECT id, sha256 FROM espace_files')).toEqual([{ id: 'f1', sha256: key }]);
    expect(existsSync(join(b.requireSession().info.directory, 'files', '.contents', key))).toBe(true);
    // Le fichier est reposé depuis le magasin au cycle suivant (comme tout fichier géré), identique à l'octet.
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(readFileSync(file).equals(Buffer.from(BINARY))).toBe(true);
  }, 60_000);

  it('dépôt par le poste : un fichier d’espace présent localement est déposé au point par la route d’espace, puis relu par un autre compte', async () => {
    const w = await world();
    const bytes = randomBytes(5000);
    const key = sha(bytes);
    const ctx = contexts.get('espaces')!;
    const s = w.a.requireSession();
    const staged = join(env.root, 'a-deposer.bin');
    (await import('node:fs')).writeFileSync(staged, bytes);
    const ref = await ctx.files.stage(staged, { maxBytes: 10_000_000 });
    expect(ref.sha256).toBe(key);
    s.db.run('INSERT INTO espace_files (id, path, sha256, size) VALUES (?, ?, ?, ?)', 'f1', 'files/espace/f1/a.bin', key, bytes.length);
    const cycle = newCycle();
    const log: string[] = [];
    const managed = new ManagedFiles(s, MODULES, recording(w.url, w.tokens.camille, log), ctx.files);
    await managed.deposit(cycle, { holder: w.camille.id });
    expect(cycle.filesDeposited).toBe(1);
    expect(cycle.filesPending.size).toBe(0);
    expect(log).toEqual([`HEAD ${key.slice(0, 8)} scope=space`, `PUT ${key.slice(0, 8)} scope=space`]);
    const got = await w.req(w.tokens.zoe, 'GET', key);
    expect(Buffer.from(await got.arrayBuffer()).equals(bytes)).toBe(true);
    // Deuxième cycle : déjà au point, aucun nouveau dépôt.
    const again = newCycle();
    await managed.deposit(again, { holder: w.camille.id });
    expect(again.filesDeposited).toBe(0);
  });

  it('point ancien (ne connaît pas la portée d’espace : project_required) : dépôt en attente, signalé, aucun arrêt du cycle', async () => {
    const w = await world();
    const bytes = randomBytes(300);
    const key = sha(bytes);
    const ctx = contexts.get('espaces')!;
    const s = w.a.requireSession();
    const staged = join(env.root, 'ancien.bin');
    (await import('node:fs')).writeFileSync(staged, bytes);
    await ctx.files.stage(staged, { maxBytes: 10_000_000 });
    s.db.run('INSERT INTO espace_files (id, path, sha256, size) VALUES (?, ?, ?, ?)', 'f1', 'files/espace/f1/a.bin', key, bytes.length);
    // Point ancien simulé : il ignore `scope` et répond comme avant à une requête sans projet.
    const old: ManagedRequest = async (method) => {
      const status = method === 'HEAD' ? 404 : 400;
      return { status, headers: { get: (n: string) => (n.toLowerCase() === 'x-pos-error' ? (method === 'HEAD' ? 'unknown_content' : 'project_required') : null) }, body: new Uint8Array() };
    };
    const cycle = newCycle();
    await new ManagedFiles(s, MODULES, old, ctx.files).deposit(cycle, { holder: w.camille.id });
    expect(cycle.filesPending.has(key)).toBe(true);
    expect(cycle.spaceUnsupported).toBe(true);
    expect(cycle.tokenRefused).toBe(false);
  });
});

function newCycle(): ContentCycle {
  return { notDeposited: new Set(), retryAfterPush: false, deposited: 0, depositRefused: new Set(), received: 0, removed: 0, tokenRefused: false, filesDeposited: 0, filesReceived: 0, filesMaterialized: 0, filesPending: new Set(), filesMissing: new Set() };
}

/** Requête réelle vers le point, journalisée (`HEAD`/`PUT` + portée), pour un poste dont on pilote `ManagedFiles` à la main. */
function recording(url: string, token: string, log: string[]): ManagedRequest {
  return async (method, sha256, projectId, body, sink, space) => {
    log.push(`${method} ${sha256.slice(0, 8)} ${space ? 'scope=space' : `projet=${String(projectId)}`}`);
    const query = space ? '?scope=space' : projectId ? `?projectId=${projectId}` : '';
    let payload: never | undefined;
    if (body instanceof Uint8Array) payload = body as never;
    else if (body) payload = (await new Response(body.stream as unknown as ReadableStream).arrayBuffer()) as never;
    const res = await fetch(`${url}/v1/contents/${sha256}${query}`, { method, headers: { authorization: `Bearer ${token}` }, body: payload });
    const buf = new Uint8Array(await res.arrayBuffer());
    if (sink && buf.length) await sink(buf);
    return { status: res.status, headers: res.headers, body: sink ? new Uint8Array() : buf };
  };
}


/**
 * SM-11 (UC-42) — Un point et deux postes : archiver, restaurer et rejouer d'anciennes opérations donne les mêmes lignes partout.
 * Archiver un brouillon, le restaurer (version prise), archiver et restaurer une version ; `methods.deleteDraft` (forme d'un poste
 * ancien) archive sous l'identifiant de l'opération ; une ancienne `createDraft` sans `methodUid` donne un uid nul partout ;
 * un archivage concurrent d'une modification est refusé au point (R2-3). Postes simulés, jamais deux PC.
 * Les constats utiles au journal sont écrits dans la sortie (« CONSTAT SM-11 »). R-ANCIEN (point plus ancien) : déduit par lecture
 * (le registre des modules ne se simule pas ici sans fabriquer un faux contrat), voir la fiche.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

async function world() {
  env = testEnv();
  const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const point = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(point, pointDir, archive);
  authority = new PointAuthority(point, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  return { a, b, point };
}
type World = Awaited<ReturnType<typeof world>>;

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
};
const settle = async (w: World) => {
  for (const x of [w.b, w.a, w.b, w.a, w.b]) await sync(x);
};
const all = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const archivesOf = (x: BackendApp) => all<{ id: string; method_key: string; version: string; checksum: string; method_uid: string | null }>(x, 'SELECT id, method_key, version, checksum, method_uid FROM method_draft_archive ORDER BY id');
const versionsOf = (x: BackendApp, key: string) =>
  all<{ version: string; status: string; checksum: string; method_uid: string | null }>(x, 'SELECT version, status, checksum, method_uid FROM method_versions WHERE method_key = ? ORDER BY version', key);
const same = (w: World, f: (x: BackendApp) => unknown) => {
  expect(f(w.b)).toEqual(f(w.a));
  expect(f(w.point)).toEqual(f(w.a));
};

describe('SM-11 : mêmes lignes sur chaque poste', () => {
  it('archiver un brouillon, le restaurer (version prise), archiver et restaurer une version : A, point et B concordent', async () => {
    const w = await world();
    const v1 = await w.a.call('methods.createDraft', { name: 'Équipe méthode' });
    await w.a.call('methods.publish', { key: v1.key, version: '1.0.0', releaseNote: 'Première' });
    const d11 = await w.a.call('methods.createDraft', { from: { key: v1.key, version: '1.0.0' } });
    const arch = await w.a.call('methods.archiveDraft', { key: v1.key, version: d11.version, checksum: d11.checksum, reason: 'Essai' });
    await settle(w);
    same(w, (x) => archivesOf(x));
    expect(archivesOf(w.b)).toHaveLength(1);
    expect(archivesOf(w.b)[0]!.id).toBe(arch.id);
    // Version prise : « Nouvelle version » reprend 1.1.0, la restauration passe à 1.2.0.
    await w.a.call('methods.createDraft', { from: { key: v1.key, version: '1.0.0' } });
    const listed = (await w.a.call('methods.archivedDrafts', { key: v1.key }))[0]!;
    expect(listed.restoreAs).toBe('1.2.0');
    await w.a.call('methods.restoreDraft', { id: arch.id, version: listed.restoreAs });
    await settle(w);
    same(w, (x) => archivesOf(x));
    same(w, (x) => versionsOf(x, v1.key));
    expect(versionsOf(w.b, v1.key).map((r) => r.version)).toEqual(['1.0.0', '1.1.0', '1.2.0']);
    // Archiver et restaurer une version publiée.
    await w.a.call('methods.deprecate', { key: v1.key, version: '1.0.0', reason: 'Remplacée' });
    await settle(w);
    same(w, (x) => versionsOf(x, v1.key));
    expect(versionsOf(w.b, v1.key)[0]!.status).toBe('deprecated');
    await w.a.call('methods.reinstate', { key: v1.key, version: '1.0.0' });
    await settle(w);
    same(w, (x) => versionsOf(x, v1.key));
    // Même uid sur chaque poste.
    expect(versionsOf(w.b, v1.key).map((r) => r.method_uid)).toEqual(versionsOf(w.a, v1.key).map((r) => r.method_uid));
    expect(versionsOf(w.b, v1.key)[0]!.method_uid).not.toBeNull();
  }, 300_000);

  it('methods.deleteDraft (forme d’un poste ancien) archive : même archive, sous l’identifiant de l’opération, partout', async () => {
    const w = await world();
    const d = await w.a.call('methods.createDraft', { name: 'Ancien appel' });
    await settle(w);
    await w.a.call('methods.deleteDraft', { key: d.key, version: d.version });
    const op = all<{ id: string }>(w.a, `SELECT id FROM sync_ops WHERE method = 'methods.deleteDraft'`)[0]!;
    await settle(w);
    for (const x of [w.a, w.point, w.b]) {
      expect(archivesOf(x).map((r) => r.id), 'archive sous l’identifiant de l’opération').toEqual([op.id]);
      expect(versionsOf(x, d.key)).toEqual([]);
      expect(all<{ action: string }>(x, `SELECT action FROM events WHERE entity_kind = 'method' AND entity_id = ?`, `${d.key}@${d.version}`).map((r) => r.action)).toContain('draft_archived');
    }
  }, 300_000);

  it('une ancienne createDraft sans methodUid rejouée donne un uid nul sur le point et sur B', async () => {
    const w = await world();
    const seed = await w.a.call('methods.createDraft', { name: 'Modèle de forme' });
    await settle(w);
    const original = all<{ id: string }>(w.a, `SELECT id FROM sync_ops WHERE method = 'methods.createDraft' ORDER BY rowid`)[0]!;
    w.a.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT 'op-ancienne-creation', method, ?, '[]', base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      JSON.stringify({ name: 'Ancienne création', key: 'user.ancienne' }),
      original.id,
    );
    await settle(w);
    for (const x of [w.point, w.b]) expect(versionsOf(x, 'user.ancienne'), 'créée').toHaveLength(1);
    for (const x of [w.point, w.b]) expect(versionsOf(x, 'user.ancienne')[0]!.method_uid).toBeNull();
    expect(seed.methodUid).toBeTruthy();
  }, 300_000);

  it('A archive pendant que B modifie et se synchronise le premier : aucune archive divergente, refus au point', async () => {
    const w = await world();
    const d = await w.a.call('methods.createDraft', { name: 'Concurrent' });
    await settle(w);
    const def = structuredClone(d.definition);
    def.description = 'modifié par B';
    await w.b.call('methods.updateDraft', { key: d.key, version: d.version, definition: def });
    await sync(w.b);
    // A n'a pas encore reçu la modification de B : il archive le contenu qu'il connaît.
    await w.a.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum, reason: 'Pendant ce temps' });
    await settle(w);
    const stateOfA = all<{ state: string; error: string | null }>(w.a, `SELECT state, error FROM sync_ops WHERE method = 'methods.archiveDraft'`)[0]!;
    expect(stateOfA.state).toBe('refused');
    expect(JSON.parse(stateOfA.error!).code).toBe('CONFLICT');
    expect(archivesOf(w.point)).toEqual([]);
    expect(archivesOf(w.b)).toEqual([]);
    expect(versionsOf(w.point, d.key)).toHaveLength(1);
    expect(versionsOf(w.b, d.key)[0]!.checksum).toBe(versionsOf(w.point, d.key)[0]!.checksum);
    // eslint-disable-next-line no-console
    console.log('CONSTAT SM-11 archivage concurrent : refus au point =', JSON.stringify(JSON.parse(stateOfA.error!)), '; état de A : archives', archivesOf(w.a).length, 'versions', versionsOf(w.a, d.key).length);
  }, 300_000);

  it('restauration refusée quand une création rejouée a repris la clé : jamais deux identités sous une clé (constats 1, 6, 10)', async () => {
    const w = await world();
    // A crée « X » (clé explicite, comme l’écran), l’archive et se synchronise le premier.
    const x = await w.a.call('methods.createDraft', { name: 'Méthode X', key: 'user.x' });
    const arch = await w.a.call('methods.archiveDraft', { key: 'user.x', version: x.version, checksum: x.checksum });
    await sync(w.a);
    // B n’a rien reçu : il crée lui aussi « X » sous la même clé, avec un autre contenu.
    const bDef = structuredClone((await w.b.call('methods.createDraft', { name: 'Méthode X de Lou', key: 'user.x' })).definition);
    expect(bDef.key).toBe('user.x');
    await sync(w.b);
    await sync(w.a);
    // La création de B est acceptée au point (rejeu) : la clé n’y est portée que par l’archive de A, plus par une version.
    const uidB = versionsOf(w.point, 'user.x')[0]!.method_uid;
    expect(uidB).not.toBeNull();
    expect(uidB).not.toBe(x.methodUid);
    expect(archivesOf(w.point).map((r) => r.id)).toEqual([arch.id]);
    // A restaure : l’archive appartient à une autre méthode que celle qui porte aujourd’hui ce nom.
    const listed = (await w.a.call('methods.archivedDrafts', { key: 'user.x' }))[0]!;
    await expect(w.a.call('methods.restoreDraft', { id: arch.id, version: listed.restoreAs })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.not.stringContaining('user.x'),
    });
    expect(archivesOf(w.a).map((r) => r.id), 'l’archive reste conservée').toEqual([arch.id]);
    for (const poste of [w.a, w.point]) {
      const uids = new Set(versionsOf(poste, 'user.x').map((r) => r.method_uid));
      expect(uids.size, 'une seule identité par clé').toBe(1);
    }
  }, 300_000);

  it('même défaut au rejeu : une restauration envoyée par A avant d’avoir reçu la création de B est refusée au point', async () => {
    const w = await world();
    const x = await w.a.call('methods.createDraft', { name: 'Méthode X', key: 'user.x', version: '2.0.0' });
    const arch = await w.a.call('methods.archiveDraft', { key: 'user.x', version: x.version, checksum: x.checksum });
    await sync(w.a);
    await w.b.call('methods.createDraft', { name: 'Méthode X de Lou', key: 'user.x' });
    await sync(w.b);
    // Version 2.0.0 : libre au point, donc seule l’identité peut justifier le refus.
    // A ne connaît pas encore la création de B : localement, rien ne s’oppose à la restauration.
    const listed = (await w.a.call('methods.archivedDrafts', { key: 'user.x' }))[0]!;
    await w.a.call('methods.restoreDraft', { id: arch.id, version: listed.restoreAs });
    await settle(w);
    const op = all<{ state: string; error: string | null }>(w.a, `SELECT state, error FROM sync_ops WHERE method = 'methods.restoreDraft'`)[0]!;
    expect(op.state, JSON.stringify(op)).toBe('refused');
    expect(JSON.parse(op.error!).code).toBe('CONFLICT');
    expect(JSON.parse(op.error!).message).not.toContain('user.x');
    expect(archivesOf(w.point).map((r) => r.id)).toEqual([arch.id]);
    expect(new Set(versionsOf(w.point, 'user.x').map((r) => r.method_uid)).size, 'une seule identité par clé au point').toBe(1);
    expect(versionsOf(w.point, 'user.x')).toHaveLength(1);
  }, 300_000);

  it('constat 2 — même contenu, autre identité : B n’archive pas son propre brouillon sous l’identifiant d’archive de A', async () => {
    const w = await world();
    const x = await w.a.call('methods.createDraft', { name: 'Méthode X', key: 'user.x' });
    const arch = await w.a.call('methods.archiveDraft', { key: 'user.x', version: x.version, checksum: x.checksum, methodUid: x.methodUid! });
    await sync(w.a);
    const bx = await w.b.call('methods.createDraft', { name: 'Méthode X', key: 'user.x' });
    expect(bx.checksum, 'même définition, donc même empreinte').toBe(x.checksum);
    expect(bx.methodUid).not.toBe(x.methodUid);
    await settle(w);
    const pointArchive = archivesOf(w.point);
    expect(pointArchive.map((r) => r.id)).toEqual([arch.id]);
    expect(pointArchive[0]!.method_uid).toBe(x.methodUid);
    // Chaque ligne d’archive est la même partout, ou absente : jamais le même identifiant avec une autre identité.
    for (const poste of [w.a, w.b]) {
      for (const r of archivesOf(poste)) expect(r.method_uid, 'identité de l’archive').toBe(x.methodUid);
    }
    // Le brouillon de B reste vivant chez B (il n’a pas été archivé à la place de celui de A).
    expect(versionsOf(w.b, 'user.x').map((r) => r.method_uid)).toEqual([bx.methodUid]);
  }, 300_000);

  it('constat 5 — ordre inverse : B modifie un brouillon que l’équipe archive puis restaure et publie ; B ne fige jamais un autre contenu', async () => {
    const w = await world();
    const k = await w.a.call('methods.createDraft', { name: 'Méthode K' });
    await settle(w);
    const arch = await w.a.call('methods.archiveDraft', { key: k.key, version: '1.0.0', checksum: k.checksum, methodUid: k.methodUid! });
    await sync(w.a);
    // B, hors ligne depuis le début, modifie le brouillon puis se synchronise : refusé au point (le brouillon y est archivé).
    const def = structuredClone(k.definition);
    def.description = 'Modifié par B';
    const edited = await w.b.call('methods.updateDraft', { key: k.key, version: '1.0.0', definition: def });
    await sync(w.b);
    await sync(w.a);
    const listed = (await w.a.call('methods.archivedDrafts', { key: k.key }))[0]!;
    await w.a.call('methods.restoreDraft', { id: arch.id, version: listed.restoreAs });
    await w.a.call('methods.publish', { key: k.key, version: listed.restoreAs, checksum: k.checksum });
    await settle(w);
    const published = (x: BackendApp) => versionsOf(x, k.key).filter((r) => r.status === 'published').map((r) => r.checksum);
    expect(published(w.point)).toEqual([k.checksum]);
    expect(published(w.a)).toEqual([k.checksum]);
    // B : soit la même publication, soit aucune (publication « reçue non appliquée ») ; jamais le contenu refusé de B.
    expect(published(w.b).filter((c) => c !== k.checksum), 'contenu publié chez B').toEqual([]);
    expect(published(w.b)).not.toContain(edited.checksum);
    const reçue = all<{ outcome: string }>(w.b, `SELECT outcome FROM sync_received WHERE method = 'methods.publish'`);
    expect(reçue.map((r) => r.outcome)).toEqual(['failed']);
  }, 300_000);

  it('constat 14 — assistant sur deux postes, même méthode, un seul createDraft avec définition chacun : comportement constaté (Demande à ORCH)', async () => {
    const w = await world();
    const make = async (x: BackendApp, description: string) => {
      return x.call('methods.createDraft', {
        key: 'user.methode_partagee',
        name: 'Méthode partagée',
        definition: { format: 'project-os/method', formatVersion: 1, key: 'user.methode_partagee', version: '1.0.0', name: 'Méthode partagée', description, objectTypes: [], phases: [], workflows: [], views: [], projectFields: [] } as never,
      });
    };
    const a = await make(w.a, 'Version de Camille');
    const b = await make(w.b, 'Version de Lou');
    await settle(w);
    const state = (x: BackendApp) => all<{ version: string; method_uid: string | null; description: string }>(x, `SELECT version, method_uid, json_extract(definition, '$.description') AS description FROM method_versions WHERE method_key = 'user.methode_partagee'`);
    // eslint-disable-next-line no-console
    console.log('CONSTAT SM-11 14', JSON.stringify({ uidA: a.methodUid, uidB: b.methodUid, A: state(w.a), point: state(w.point), B: state(w.b) }));
    expect(state(w.point)).toHaveLength(1);
    // Constaté : le point garde la création arrivée la première (ici celle de B, qui se synchronise d'abord) ; la création de l'autre poste
    // est refusée, mais ce poste garde son brouillon local, sous une autre identité que celle du point (divergence : Demande 4).
    const winner = state(w.point)[0]!;
    const [winnerPoste, loserPoste, loserUid] = winner.method_uid === b.methodUid ? [w.b, w.a, a.methodUid] : [w.a, w.b, b.methodUid];
    expect(state(winnerPoste)).toEqual([winner]);
    expect(state(loserPoste)[0]!.method_uid).toBe(loserUid);
    expect(state(loserPoste)[0]!.description).not.toBe(winner.description);
  }, 300_000);

  it('R8 — deux postes restaurent le même brouillon archivé à deux versions différentes : la seconde est refusée au point, jamais déclarée appliquée sans rien écrire', async () => {
    const w = await world();
    const v1 = await w.a.call('methods.createDraft', { name: 'Méthode K' });
    await w.a.call('methods.publish', { key: v1.key, version: '1.0.0' });
    const d1 = await w.a.call('methods.createDraft', { from: { key: v1.key, version: '1.0.0' } });
    const d1def = structuredClone(d1.definition);
    d1def.description = 'Ancien brouillon 1.1.0';
    const d1b = await w.a.call('methods.updateDraft', { key: v1.key, version: d1.version, definition: d1def });
    const x = await w.a.call('methods.archiveDraft', { key: v1.key, version: d1.version, checksum: d1b.checksum, methodUid: d1b.methodUid! });
    const d2 = await w.a.call('methods.createDraft', { from: { key: v1.key, version: '1.0.0' } });
    expect(d2.version).toBe('1.1.0');
    await settle(w);
    // B archive le brouillon 1.1.0 courant puis restaure l'ancien à la place libérée chez lui : 1.1.0.
    const d2b = await w.b.call('methods.get', { key: v1.key, version: '1.1.0' });
    await w.b.call('methods.archiveDraft', { key: v1.key, version: '1.1.0', checksum: d2b.checksum, methodUid: d2b.methodUid! });
    const lb = (await w.b.call('methods.archivedDrafts', { key: v1.key })).find((d) => d.id === x.id)!;
    expect(lb.restoreAs).toBe('1.1.0');
    await w.b.call('methods.restoreDraft', { id: x.id, version: lb.restoreAs });
    // A restaure le même brouillon archivé (1.1.0 est prise chez lui : 1.2.0) et se synchronise le premier.
    const la = (await w.a.call('methods.archivedDrafts', { key: v1.key })).find((d) => d.id === x.id)!;
    expect(la.restoreAs).toBe('1.2.0');
    await w.a.call('methods.restoreDraft', { id: x.id, version: la.restoreAs });
    await sync(w.a);
    await sync(w.b);
    await settle(w);
    const vue = (p: BackendApp) => all<{ version: string; status: string; d: string }>(p, `SELECT version, status, json_extract(definition, '$.description') AS d FROM method_versions WHERE method_key = ? ORDER BY version`, v1.key);
    // La restauration de B (autre version que celle déjà faite au point) n'est pas un rejeu de la même opération : refusée, et B le sait.
    const opB = all<{ state: string; error: string | null }>(w.b, `SELECT state, error FROM sync_ops WHERE method = 'methods.restoreDraft'`);
    expect(opB, JSON.stringify(opB)).toHaveLength(1);
    expect(opB[0]!.state, JSON.stringify(opB[0])).toBe('refused');
    expect(JSON.parse(opB[0]!.error!).code).toBe('NOT_FOUND');
    // Le point n'a qu'une restauration, celle de A (1.2.0) ; A concorde avec lui.
    expect(vue(w.point)).toEqual([
      { version: '1.0.0', status: 'published', d: '' },
      { version: '1.2.0', status: 'draft', d: 'Ancien brouillon 1.1.0' },
    ]);
    expect(vue(w.a)).toEqual(vue(w.point));
    expect(all(w.point, `SELECT 1 FROM events WHERE entity_kind = 'method' AND action = 'restored' AND json_extract(data, '$.archiveId') = ?`, x.id)).toHaveLength(1);
    // eslint-disable-next-line no-console
    console.log('CONSTAT SM-11 R8', JSON.stringify({ opB: opB[0], B: vue(w.b), point: vue(w.point) }));
  }, 300_000);
});

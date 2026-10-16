/**
 * R-48 lot L5-2 (gel L5-0 §D1–D8) : extrémités de remplacement `link_ends` servies **avec** leur lien
 * (REP-20261008-2130 point 4). Un lien dont la cible `to_id` est hors de la portée servie n'est plus retiré :
 * il est remis **si et seulement si** sa ligne `link_ends` est présente — post-traitement (`rowVerdict`
 * inchangé), en réduction posée comme dans l'audit de portée du réalignement (complétude D1 : sinon refus
 * lisible). Les documents de copie `link-end` (ligne `links` complète + charge D8, id = `link_id`, borne 1000
 * partagée avec les copies de réunion, non émis non notés) ne sont servis qu'aux nœuds annonçant l'en-tête
 * `x-pos-caps: link-end` ; un `withdraw` retire le lien **et** l'extrémité au poste (CASCADE) ; au gain du
 * droit, le vrai objet arrive au réalignement et l'extrémité part.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { linkEndCharge } from '../../src/backend/modules/sync/link-ends';
import { reduceToScope } from '../../src/backend/modules/sync/reduced';
import { removeStationData } from '../../src/backend/modules/sync/station';
import { reportStationData } from '../../src/backend/modules/sync/realign';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { SYNC_CAP_LINK_END, type PullResponseV2 } from '../../src/core/sync';
import type { Link } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

/**
 * Camille administre Alpha + Beta ; Lou lit Alpha seul, Noor lit les deux. Un lien `depends_on` Alpha→Beta
 * (cible hors portée de Lou) est posé avant l'archive ; point démarré sur l'archive ; A inscrite sous Camille.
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
  const link = await a.call('links.create', { projectId: alpha, fromId: itemA, toId: itemB, kind: 'depends_on' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const noor = await a.call('access.createAccount', { name: 'Noor' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  await a.call('access.assign', { accountId: noor.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: noor.id, roleId: reader.id, scope: { kind: 'project', projectId: beta } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    (await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json() as { token: string }).token;
  const louToken = await token(lou.id);
  const noorToken = await token(noor.id);
  const camilleToken = await token(camille.id);
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: camilleToken });
  await a.call('sync.register');
  return { a, p, authority, url, archive, alpha, beta, itemA, itemB, link, camille, lou, noor, reader, assignBeta, louToken, noorToken };
}

type Setup = Awaited<ReturnType<typeof setup>>;

/** Poste « name » qui rejoint en état réduit avec `token` ; son espace est ouvert par la jonction. */
async function joinPoste(s: Setup, name: string, token: string) {
  const b = app(name);
  const dir = join(root, 'espaces', name);
  const joined = await b.call('sync.join', { url: s.url, profile: 'poste', token, directory: dir });
  return { b, dir, joined };
}

const linksOf = (b: BackendApp) => b.requireSession().db.all<{ id: string }>(`SELECT id FROM links ORDER BY id`).map((r) => r.id);
const endsOf = (b: BackendApp) =>
  b.requireSession().db.all<{ link_id: string; item_id: string; project_id: string; title: string | null }>(`SELECT link_id, item_id, project_id, title FROM link_ends ORDER BY link_id`);

describe('R-48 lot L5-2 : extrémités de remplacement servies avec leur lien', () => {
  it('réduction posée : lien remis avec sa ligne link_ends ; complétude refuse l\u2019état sans extrémité (copie intacte)', async () => {
    const s = await setup();
    const charge = (id: string) => linkEndCharge(s.a.requireSession(), id);
    // Copie restaurée puis réduite à la portée de Lou (Alpha seul) : le lien vers Beta y reste, avec extrémité.
    const copy = join(root, 'espaces', 'copie-l5');
    await s.a.call('backup.restore', { path: s.archive, directory: copy });
    const removal = await reduceToScope(copy, [...BACKEND_MODULES], { accountId: s.lou.id, readableProjects: new Set([s.alpha]) }, charge);
    const db = new SqliteDb(workspacePaths(copy).db);
    expect(db.all<{ id: string }>(`SELECT id FROM links`).map((r) => r.id)).toEqual([s.link.id]);
    const end = db.get<{ link_id: string; item_id: string; project_id: string; title: string | null; deleted: number }>(`SELECT * FROM link_ends`)!;
    expect(end).toMatchObject({ link_id: s.link.id, item_id: s.itemB, project_id: s.beta, title: 'Objet Beta', deleted: 0 });
    expect(db.all(`PRAGMA foreign_key_check`)).toEqual([]);
    expect(removal.linkEnds).toHaveLength(1);
    expect(removal.linkEnds[0]).toMatchObject({ linkId: s.link.id, fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/) });
    db.close();
    // Complétude D1 : sans fournisseur capable de calculer l'extrémité, l'état est refusé lisiblement et la
    // copie reste intacte (la transaction est revenue en arrière — le lien n'est ni posé ni retiré).
    const copy2 = join(root, 'espaces', 'copie-l5-refusee');
    await s.a.call('backup.restore', { path: s.archive, directory: copy2 });
    await expect(reduceToScope(copy2, [...BACKEND_MODULES], { accountId: s.lou.id, readableProjects: new Set([s.alpha]) }, () => null)).rejects.toThrow(/extrémité|complétude/);
    const db2 = new SqliteDb(workspacePaths(copy2).db);
    expect(db2.all<{ id: string }>(`SELECT id FROM links`)).toHaveLength(1);
    expect(db2.get<{ n: number }>(`SELECT COUNT(*) AS n FROM link_ends`)!.n).toBe(0);
    db2.close();
  });

  it('audit de portée du réalignement : lien cible absente accepté avec link_ends, refusé sans', async () => {
    const s = await setup();
    const prep = join(root, 'espaces', '.B.preparation-pos');
    const old = join(root, 'espaces', '.B.realign-ancien');
    await s.a.call('backup.restore', { path: s.archive, directory: prep });
    await s.a.call('backup.restore', { path: s.archive, directory: old });
    // Comme la copie servie réelle : données propres au poste retirées avant le report.
    await removeStationData(prep, [...BACKEND_MODULES], 'initial-state');
    const prepDb = new SqliteDb(workspacePaths(prep).db);
    prepDb.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-fantome', ?, ?, 'objet-fantome', 'depends_on', '2026-10-08T00:00:00.000Z', 'Camille')`, s.alpha, s.itemA);
    prepDb.close();
    const report = () => reportStationData({ oldDirectory: old, prepDirectory: prep, modules: [...BACKEND_MODULES], accountId: s.lou.id, seq: 0, now: new Date().toISOString() });
    expect(report).toThrow(/extrémité de remplacement/);
    // L'extrémité de remplacement lève la violation : le même lien est accepté.
    const prepDb2 = new SqliteDb(workspacePaths(prep).db);
    prepDb2.run(`INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at) VALUES ('l-fantome', 'objet-fantome', ?, NULL, 'Cible hors copie', 'En cours', 'active', 0, '2026-10-08T01:00:00.000Z')`, s.beta);
    prepDb2.close();
    const done = report();
    expect(done.keptProjects).toEqual([s.alpha, s.beta].sort());
  });

  it('réalignement réduit : perte du projet cible — lien servi avec extrémité ; gain — vrai objet, extrémité partie', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B', s.noorToken);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    // Jonction complète (Noor lit les deux projets) : lien ordinaire, aucune extrémité.
    expect(linksOf(b)).toEqual([s.link.id]);
    expect(endsOf(b)).toEqual([]);
    // Noor perd Beta : réalignement — le lien reste, servi avec son extrémité de remplacement, FK cohérentes.
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(res.realigned).toBe(true);
    expect(b.requireSession().db.all<{ id: string }>(`SELECT id FROM projects`).map((r) => r.id)).toEqual([s.alpha]);
    expect(linksOf(b)).toEqual([s.link.id]);
    expect(endsOf(b)).toEqual([{ link_id: s.link.id, item_id: s.itemB, project_id: s.beta, title: 'Objet Beta' }]);
    expect(b.requireSession().db.all(`PRAGMA foreign_key_check`)).toEqual([]);
    const listed = await b.call('links.list', { projectId: s.alpha });
    expect(listed.find((l) => l.id === s.link.id)?.toEnd).toMatchObject({ itemId: s.itemB, projectId: s.beta, title: 'Objet Beta' });
    // Gain du droit : le vrai objet arrive au réalignement — le lien reste inchangé, l'extrémité part.
    await s.a.call('access.assign', { accountId: s.noor.id, roleId: s.reader.id, scope: { kind: 'project', projectId: s.beta } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res2 = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(res2.realigned).toBe(true);
    expect(b.requireSession().db.all<{ id: string }>(`SELECT id FROM projects`).map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(linksOf(b)).toEqual([s.link.id]);
    expect(endsOf(b)).toEqual([]);
    const listed2 = (await b.call('links.list', { projectId: s.alpha })) as Link[];
    expect(listed2.find((l) => l.id === s.link.id)?.toEnd).toBeUndefined();
  });

  it('tirage v2 : link-end servi au nœud annonçant la capacité, re-servi au renouvellement, retiré à la suppression', async () => {
    const s = await setup();
    const { b, joined } = await joinPoste(s, 'B', s.louToken);
    const louAuthority = { accountId: s.lou.id, accountName: 'Lou', active: true };
    // Nouveau lien Alpha→Beta au point (via A) : objet source lisible par Lou, cible hors de sa portée.
    const itemA2 = (await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Objet Alpha 2' })).id;
    const itemB2 = (await s.a.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Objet Beta 2' })).id;
    const link2 = await s.a.call('links.create', { projectId: s.alpha, fromId: itemA2, toId: itemB2, kind: 'depends_on' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    // Sans la capacité annoncée : aucun document link-end n'est servi à ce même nœud (voie « invisible »).
    const noCaps = (await s.authority.pull(louAuthority, 0, { v2: true, node: joined.node })) as PullResponseV2;
    expect(noCaps.copies.filter((c) => c.kind === 'link-end' || (c.kind === 'withdraw' && c.copyKind === 'link-end'))).toEqual([]);
    // Le poste l'annonce toujours : son tirage remet le document — mis en file (l'objet source arrive par une
    // opération du même tirage) puis posé après le rejeu ; la file durable est vidée.
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    const db = b.requireSession().db;
    expect(db.get<{ id: string }>(`SELECT id FROM links WHERE id = ?`, link2.id)).toBeTruthy();
    expect(db.get<{ item_id: string; project_id: string; title: string | null; deleted: number }>(`SELECT item_id, project_id, title, deleted FROM link_ends WHERE link_id = ?`, link2.id)).toMatchObject({
      item_id: itemB2,
      project_id: s.beta,
      title: 'Objet Beta 2',
      deleted: 0,
    });
    expect(db.get(`SELECT value FROM sync_state WHERE key = 'pending_link_ends'`) /* file durable vidée */).toBeUndefined();
    // Idempotent : rien n'a changé côté point — le même tirage annoncé ne re-sert rien.
    const again = (await s.authority.pull(louAuthority, 0, { v2: true, node: joined.node, caps: [SYNC_CAP_LINK_END] })) as PullResponseV2;
    expect(again.copies.find((c) => c.kind === 'link-end' && c.id === link2.id)).toBeUndefined();
    // Charge renouvelée : la cible est renommée → le document est re-servi (empreinte de remise changée au
    // point) puis appliqué au poste par son propre tirage.
    const memKey = `link_ends_served:${joined.node}`;
    const servedFp = () => (JSON.parse(s.p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, memKey)!.value) as { links: Record<string, string> }).links[link2.id];
    const fpBefore = servedFp();
    const onA = await s.a.call('items.get', { id: itemB2 });
    await s.a.call('items.update', { id: itemB2, rev: onA.rev, title: 'Objet Beta 2 renommé' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(servedFp()).not.toBe(fpBefore);
    expect(b.requireSession().db.get<{ title: string | null }>(`SELECT title FROM link_ends WHERE link_id = ?`, link2.id)!.title).toBe('Objet Beta 2 renommé');
    // Retrait : le lien est supprimé au point → lien ET extrémité partent au poste ; le lien de jonction demeure.
    await s.a.call('links.delete', { id: link2.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    const db2 = b.requireSession().db;
    expect(db2.get<{ id: string }>(`SELECT id FROM links WHERE id = ?`, link2.id)).toBeUndefined();
    expect(db2.get<{ link_id: string }>(`SELECT link_id FROM link_ends WHERE link_id = ?`, link2.id)).toBeUndefined();
    expect(db2.get<{ id: string }>(`SELECT id FROM links WHERE id = ?`, s.link.id)).toBeTruthy();
    expect(db2.get<{ link_id: string }>(`SELECT link_id FROM link_ends WHERE link_id = ?`, s.link.id)).toBeTruthy();
    expect(db2.all(`PRAGMA foreign_key_check`)).toEqual([]);
  });
});

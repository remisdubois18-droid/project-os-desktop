/**
 * Tirage filtré par compte (R-48, lot L1 de K, suite de l'état réduit servi) : `GET /v1/ops?after=` ne sert au poste
 * que les opérations dans la portée du compte du jeton — même calcul que l'état réduit (portée déclarée des tables,
 * `rowVerdict`, projets lus par `accountReadsProject`). La portée d'une opération est relevée des objets qu'elle
 * touche ou crée (colonne `entities` du journal du point, `createdIds`, `baseRevs`, identifiants de premier niveau
 * des paramètres), résolus dans les tables à portée déclarée du point.
 *
 * - un projet que le compte ne lit pas : l'opération n'arrive jamais au poste restreint (elle arrive au poste d'un
 *   compte qui lit tout) — c'est la correction de la dérive relevée à la jonction réduite (`sync-join-reduit`) ;
 * - lien inter-projets : les deux extrémités lues sont exigées — retenu pour le compte restreint, servi à l'autre ;
 * - portée espace (compte créé) : servie à tous ; portée `account` : à son compte seulement ; « origine seule »
 *   (jonction absente) : gardée au point, jamais remise — lignes insérées au journal pour l'essai (aucune méthode
 *   d'essai n'écrit les tables témoins) ;
 * - numéros sautés admis (protocole 2 §A) : `last` rend le dernier numéro appliqué du point ; le poste adopte ce
 *   numéro quand tout ce qui suit lui est refusé — `last_seq` ne reste pas en arrière des opérations hors portée ;
 * - `served_scope` enregistrée sous un compte est périmée à la réinscription sous un autre compte (cohérente avec
 *   `token_account` ; une réinscription sous le même compte la conserve).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { PullResponseV2 } from '../../src/core/sync';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, SYNC_CAP_REALIGN_SIGNAL } from '../../src/core/sync';
import type { SyncService } from '../../src/backend/modules/sync/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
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

/** Module témoin : portées `account` et `project` (dont jonction) — repris de l'essai de l'état réduit. */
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
          `),
      },
    ],
    replication: { replicatedTables: ['temoin_prefs', 'temoin_cibles', 'temoin_joint'] },
    tableScopes: {
      temoin_prefs: { kind: 'account', column: 'account_id', noAccountValues: ['local'] },
      temoin_cibles: { kind: 'project', project: { column: 'project_id' } },
      temoin_joint: { kind: 'project', project: { column: 'cible_id', via: [{ table: 'temoin_cibles', key: 'id', column: 'project_id' }] } },
    },
  };
}

async function pull(url: string, token: string, after = 0): Promise<{ ops: { id: string; seq: number; method: string }[]; last: number }> {
  const res = await fetch(`${url}/v1/ops?after=${after}`, { headers: { authorization: `Bearer ${token}` } });
  expect(res.status).toBe(200);
  return (await res.json()) as { ops: { id: string; seq: number; method: string }[]; last: number };
}

/**
 * Espace d'équipe à deux projets, Lou lectrice d'Alpha seulement ; lignes témoins aux portées `account`, `project`
 * et « origine seule » ; point démarré sur l'archive ; A inscrit.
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
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  // Lignes témoins au point : compte d'un autre compte, jonction vers Beta, jonction absente (« origine seule »).
  const db = a.requireSession().db;
  db.run(`INSERT INTO temoin_prefs (id, account_id, data) VALUES ('p-camille', ?, 'c')`, camille.id);
  db.run(`INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', ?), ('c-b', ?)`, alpha, beta);
  db.run(`INSERT INTO temoin_joint (id, cible_id) VALUES ('j-a', 'c-a'), ('j-b', 'c-b'), ('j-orpheline', 'absente')`);
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    (await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json() as { token: string }).token;
  const louToken = await token(lou.id);
  const camilleToken = await token(camille.id);
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: camilleToken });
  await a.call('sync.register');
  return { a, p, url, alpha, beta, itemA, itemB, camille, lou, louToken, camilleToken };
}

/** Jonction réduite d'un poste neuf sous le jeton d'un compte. */
async function joinPoste(s: Awaited<ReturnType<typeof setup>>, name: string, token: string): Promise<BackendApp> {
  const b = app(name);
  await b.call('sync.join', { url: s.url, profile: 'poste', token, directory: join(root, 'espaces', name) });
  return b;
}

/** Portée servie enregistrée par le poste (`sync_state.served_scope`). */
function servedScope(b: BackendApp): { accountId: string; projects: string[]; reduced: boolean } | null {
  const row = b.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`);
  return row ? (JSON.parse(row.value) as { accountId: string; projects: string[]; reduced: boolean }) : null;
}

describe('R-48 lot L1 : tirage filtré par compte', () => {
  it('opérations hors portée retenues au point ; portée complète servie au compte qui lit tout ; numéros sautés', async () => {
    const s = await setup();
    const b = await joinPoste(s, 'B', s.louToken);
    const c = await joinPoste(s, 'C', s.camilleToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    await c.call('access.selectAccount', { accountId: s.camille.id });

    // A écrit : objet sur Alpha (servi à tous), objet sur Beta (hors portée de Lou), lien Alpha↔Beta (les deux
    // extrémités exigées : hors portée de Lou), puis un second objet sur Beta — la file de Lou finit hors portée.
    const alphaItem = (await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Alpha après jonction' })).id;
    const betaItem = (await s.a.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Beta après jonction' })).id;
    const lien = (await s.a.call('links.create', { projectId: s.alpha, fromId: s.itemA, toId: s.itemB, kind: 'depends_on' })).id;
    const betaItem2 = (await s.a.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Beta encore' })).id;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 4 });
    const pointDb = s.p.requireSession().db;
    const seqOf = (entityId: string) => pointDb.get<{ seq: number }>(`SELECT seq FROM sync_authority_log WHERE EXISTS (SELECT 1 FROM json_each(entities) WHERE value = ?)`, entityId)!.seq;

    // Réponses réelles du point, par jeton : Lou ne reçoit que l'opération d'Alpha ; ses numéros sont sautés
    // (2, 3, 4 hors portée) ; `last` rend le dernier numéro appliqué du point pour les deux comptes.
    const seqAlpha = seqOf(alphaItem);
    const seqBeta = seqOf(betaItem);
    const seqLien = seqOf(lien);
    const seqBeta2 = seqOf(betaItem2);
    const pourLou = await pull(s.url, s.louToken);
    expect(pourLou.ops.map((o) => o.seq)).toEqual([seqAlpha]);
    expect(pourLou.last).toBe(seqBeta2);
    const pourCamille = await pull(s.url, s.camilleToken);
    expect(pourCamille.ops.map((o) => o.seq)).toEqual([seqAlpha, seqBeta, seqLien, seqBeta2]);
    expect(pourCamille.last).toBe(seqBeta2);

    // Poste restreint : l'opération d'Alpha appliquée, celles de Beta jamais reçues ni rejouées ;
    // `last_seq` rejoint le dernier numéro du point en sautant les numéros hors portée (réponse vide adoptée).
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0, lastSeq: seqBeta2 });
    const bdb = b.requireSession().db;
    expect(bdb.get('SELECT 1 AS x FROM items WHERE id = ?', alphaItem)).toBeTruthy();
    expect(bdb.get('SELECT 1 AS x FROM items WHERE id = ?', betaItem)).toBeUndefined();
    expect(bdb.get('SELECT 1 AS x FROM items WHERE id = ?', betaItem2)).toBeUndefined();
    // Le lien Alpha→Beta arrive sous forme de document `link-end` (L5-2) : la ligne `links` est posée
    // directement avec son extrémité de remplacement `link_ends` nommant la cible — la cible elle-même reste
    // absente de la copie (attente durcie : avant L5-2 le lien n'était pas remis du tout).
    expect(bdb.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(1);
    const end = bdb.get<{ link_id: string; item_id: string; project_id: string }>(`SELECT link_id, item_id, project_id FROM link_ends`)!;
    expect(end).toMatchObject({ link_id: lien, item_id: s.itemB, project_id: s.beta });
    expect(bdb.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_received WHERE outcome = 'failed'`)!.n).toBe(0);

    // Poste du compte qui lit tout : toutes les opérations, lien compris.
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true, received: 4, receivedFailed: 0, lastSeq: seqBeta2 });
    const cdb = c.requireSession().db;
    expect(cdb.get('SELECT 1 AS x FROM items WHERE id = ?', betaItem2)).toBeTruthy();
    expect(cdb.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(1);
  });

  it('portées `account` et « origine seule » au tirage : lignes du journal adressées (module témoin)', async () => {
    const s = await setup();
    // Opérations écrites directement au journal du point (aucune méthode d'essai n'écrit les tables témoins) :
    // chacune désigne une ligne témoin par `entities` (objets touchés) et `createdIds`/paramètre de premier niveau.
    const pdb = s.p.requireSession().db;
    const write = (id: string, entityId: string) =>
      pdb.run(
        `INSERT INTO sync_authority_log (id, node, op, status, received_at, entities) VALUES (?, 'n-temoin', ?, 'applied', ?, ?)`,
        id,
        JSON.stringify({ id, method: 'temoin.ecrire', params: { id: entityId }, createdIds: [entityId], baseRevs: {}, accountId: s.camille.id, accountName: 'Camille', hlc: formatHlc({ wall: Date.now(), counter: 0, node: 'n-temoin' }), at: new Date().toISOString(), node: 'n-temoin' }),
        new Date().toISOString(),
        JSON.stringify([entityId]),
      );
    const oPrefs = newId();
    const oJointBeta = newId();
    const oJointAlpha = newId();
    const oOrpheline = newId();
    const oEspace = newId();
    write(oPrefs, 'p-camille'); // portée `account` : le compte de Camille seulement
    write(oJointBeta, 'j-b'); // jonction vers Beta : hors portée de Lou
    write(oJointAlpha, 'j-a'); // jonction vers Alpha : servie à Lou
    write(oOrpheline, 'j-orpheline'); // jonction absente : « origine seule », jamais remise
    write(oEspace, 'sans-ligne'); // aucune ligne trouvée : servie (portée espace)

    const louIds = (await pull(s.url, s.louToken)).ops.map((o) => o.id);
    const camilleIds = (await pull(s.url, s.camilleToken)).ops.map((o) => o.id);
    expect(louIds).toEqual([oJointAlpha, oEspace]);
    expect(camilleIds).toEqual([oPrefs, oJointBeta, oJointAlpha, oEspace]);
  });

  it('suppression franche avant le tirage : la portée apprise au rejeu fait encore foi (`sync_entity_scope`)', async () => {
    const s = await setup();
    const b = await joinPoste(s, 'B', s.louToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    // Un lien Alpha↔Alpha (dans la portée de Lou) et un lien Alpha↔Beta (hors portée), créés **puis retirés** avant
    // que les postes ne tirent : au moment du tirage, les lignes n'existent plus au point (suppression franche) —
    // sans la portée gardée au journal (`sync_entity_scope`), rien ne répondrait et les quatre opérations passeraient.
    const itemA2 = (await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Second objet Alpha' })).id;
    const lienIn = (await s.a.call('links.create', { projectId: s.alpha, fromId: s.itemA, toId: itemA2, kind: 'depends_on' })).id;
    const lienOut = (await s.a.call('links.create', { projectId: s.alpha, fromId: s.itemA, toId: s.itemB, kind: 'depends_on' })).id;
    await s.a.call('links.delete', { id: lienIn });
    await s.a.call('links.delete', { id: lienOut });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 5 });
    const pointDb = s.p.requireSession().db;
    // Un objet retiré est nommé par sa création et sa suppression : `MIN` rend le premier numéro qui le désigne.
    const seqOf = (entityId: string) => pointDb.get<{ seq: number }>(`SELECT MIN(seq) AS seq FROM sync_authority_log WHERE EXISTS (SELECT 1 FROM json_each(entities) WHERE value = ?)`, entityId)!.seq;
    const seqItem = seqOf(itemA2);
    const seqIn = seqOf(lienIn);
    const seqOut = seqOf(lienOut);
    expect(pointDb.get('SELECT 1 AS x FROM links WHERE id = ?', lienIn)).toBeUndefined();
    expect(pointDb.get('SELECT 1 AS x FROM links WHERE id = ?', lienOut)).toBeUndefined();

    // Lou : le lien Alpha↔Alpha lui est servi, création et suppression (sa copie applique les deux, au net rien) ;
    // le lien Alpha↔Beta est retenu aux deux numéros. Camille reçoit les cinq opérations dans l'ordre.
    const pourLou = await pull(s.url, s.louToken);
    expect(pourLou.ops.map((o) => o.seq)).toEqual([seqItem, seqIn, seqIn + 2]);
    const pourCamille = await pull(s.url, s.camilleToken);
    expect(pourCamille.ops.map((o) => o.seq)).toEqual([seqItem, seqIn, seqOut, seqIn + 2, seqOut + 2]);

    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, received: 3, receivedFailed: 0, lastSeq: seqOut + 2 });
    const bdb = b.requireSession().db;
    expect(bdb.get('SELECT 1 AS x FROM items WHERE id = ?', itemA2)).toBeTruthy();
    expect(bdb.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(0);
  });

  it('décision 8C (2026-10-15) : objet créé avant `sync.0012` et disparu sans mémoire de portée — portée de son opération de création', async () => {
    const s = await setup();
    const itemA2 = (await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Second objet Alpha' })).id;
    const lienIn = (await s.a.call('links.create', { projectId: s.alpha, fromId: s.itemA, toId: itemA2, kind: 'depends_on' })).id;
    const lienOut = (await s.a.call('links.create', { projectId: s.alpha, fromId: s.itemA, toId: s.itemB, kind: 'depends_on' })).id;
    await s.a.call('links.delete', { id: lienIn });
    await s.a.call('links.delete', { id: lienOut });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 5 });
    const pointDb = s.p.requireSession().db;
    // Point mis à jour après coup : `sync.0012` appliquée après ces opérations, aucune portée gardée au journal pour
    // ces objets disparus (la mémoire n'existait pas encore à leur rejeu).
    pointDb.run('DELETE FROM sync_entity_scope WHERE entity_id IN (?, ?)', lienIn, lienOut);
    pointDb.run(`UPDATE _migrations SET applied_at = '9999-12-31T00:00:00.000Z' WHERE id = 'sync.0012_entity_scope'`);
    expect(pointDb.get('SELECT 1 AS x FROM sync_entity_scope WHERE entity_id IN (?, ?)', lienIn, lienOut)).toBeUndefined();
    const seqOf = (entityId: string) => pointDb.get<{ seq: number }>(`SELECT MIN(seq) AS seq FROM sync_authority_log WHERE EXISTS (SELECT 1 FROM json_each(entities) WHERE value = ?)`, entityId)!.seq;
    const seqItem = seqOf(itemA2);
    const seqIn = seqOf(lienIn);
    const seqOut = seqOf(lienOut);
    // Lou (Alpha seulement) : le lien Alpha↔Beta reste retenu, création et suppression — avant la décision 8C, les deux
    // opérations partaient à tous les comptes. Le lien Alpha↔Alpha lui est servi ; Camille reçoit tout.
    expect((await pull(s.url, s.louToken)).ops.map((o) => o.seq)).toEqual([seqItem, seqIn, seqIn + 2]);
    expect((await pull(s.url, s.camilleToken)).ops.map((o) => o.seq)).toEqual([seqItem, seqIn, seqOut, seqIn + 2, seqOut + 2]);
    // Protocole 2 (`op.scopes`) : même décision ; la création du lien Alpha↔Beta porte les deux projets.
    const authority = authorities.at(-1)!;
    const v2 = (await authority.pull({ accountId: s.lou.id, accountName: 'Lou', active: true }, 0, { v2: true })) as PullResponseV2;
    expect(v2.ops.map((o) => o.seq)).toEqual([seqItem, seqIn, seqIn + 2]);
    const v2Camille = (await authority.pull({ accountId: s.camille.id, accountName: 'Camille', active: true }, 0, { v2: true })) as PullResponseV2;
    const deletion = v2Camille.ops.find((o) => o.seq === seqOut + 2)!;
    expect(deletion.scopes.map((sc) => (sc.kind === 'project' ? sc.projectId : sc.kind)).sort()).toEqual([s.alpha, s.beta].sort());
    // Témoin : sur un point né avec `sync.0012`, un objet disparu sans mémoire n'était pas un objet de projet — son
    // opération reste servie à tous (retraits de contenus, KD-5) ; ici, la suppression du lien Alpha↔Beta repasse donc à
    // Lou (sa création, qui désigne directement l'objet de Beta, reste retenue).
    pointDb.run(`UPDATE _migrations SET applied_at = '2000-01-01T00:00:00.000Z' WHERE id = 'sync.0012_entity_scope'`);
    expect((await pull(s.url, s.louToken)).ops.map((o) => o.seq)).toEqual([seqItem, seqIn, seqIn + 2, seqOut + 2]);
  });

  it('8C complété (2026-10-15) : objet disparu de portée introuvable (journal antérieur à `sync.0012`) — retenu pour tous, écart consigné, poste réaligné ; objet d’espace présent ou point récent : servi', async () => {
    const s = await setup();
    const b = await joinPoste(s, 'B', s.louToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    const pdb = s.p.requireSession().db;
    const authority = authorities.at(-1)!;
    const writeOp = (entities: string[]): number => {
      const id = newId();
      pdb.run(
        `INSERT INTO sync_authority_log (id, node, op, status, received_at, entities) VALUES (?, 'n-temoin', ?, 'applied', ?, ?)`,
        id,
        JSON.stringify({ id, method: 'temoin.supprimer', params: {}, createdIds: [], baseRevs: {}, accountId: s.camille.id, accountName: 'Camille', hlc: formatHlc({ wall: Date.now(), counter: 0, node: 'n-temoin' }), at: new Date().toISOString(), node: 'n-temoin' }),
        new Date().toISOString(),
        JSON.stringify(entities),
      );
      return pdb.get<{ seq: number }>('SELECT seq FROM sync_authority_log WHERE id = ?', id)!.seq;
    };
    // Objet de l'état initial supprimé avant `sync.0012` : ni ligne, ni mémoire, ni opération de création, ni ligne
    // vivante ailleurs. Objet d'espace encore présent : le compte de Lou.
    const fantome = newId();
    const seqFantome = writeOp([fantome]);
    const seqEspace = writeOp([s.lou.id]);
    pdb.run(`UPDATE _migrations SET applied_at = '9999-12-31T00:00:00.000Z' WHERE id = 'sync.0012_entity_scope'`);
    const lou = { accountId: s.lou.id, accountName: 'Lou', active: true };
    const camille = { accountId: s.camille.id, accountName: 'Camille', active: true };
    const caps = [SYNC_CAP_REALIGN_SIGNAL];
    const pullFor = async (who: typeof lou, withCaps: boolean) => (await authority.pull(who, seqFantome - 1, { v2: true, ...(withCaps ? { caps } : {}) })) as PullResponseV2;

    // Poste qui sait se réaligner : l'opération est retenue pour tous (lecteurs du projet comme les autres), le
    // réalignement est demandé ; l'objet d'espace présent n'est jamais pris pour un objet de portée introuvable.
    for (const who of [lou, camille]) {
      const res = await pullFor(who, true);
      expect(res.ops.map((o) => o.seq)).toEqual([seqEspace]);
      expect(res.realignRequired).toEqual({ seqs: [seqFantome] });
    }
    // Écart consigné au point, une fois.
    expect(JSON.parse(pdb.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'unscoped_withheld'`)!.value)).toEqual([seqFantome]);
    // Poste sans la capacité : comme avant (il n'a pas d'autre moyen de retirer sa copie), rien ne lui est signalé.
    const legacy = await pullFor(lou, false);
    expect(legacy.ops.map((o) => o.seq)).toEqual([seqFantome, seqEspace]);
    expect(legacy.realignRequired).toBeUndefined();
    // Point né avec `sync.0012` (aucune opération antérieure) : un identifiant inconnu est un objet d'espace.
    pdb.run(`UPDATE _migrations SET applied_at = '2000-01-01T00:00:00.000Z' WHERE id = 'sync.0012_entity_scope'`);
    const recent = await pullFor(lou, true);
    expect(recent.ops.map((o) => o.seq)).toEqual([seqFantome, seqEspace]);
    expect(recent.realignRequired).toBeUndefined();
    pdb.run(`UPDATE _migrations SET applied_at = '9999-12-31T00:00:00.000Z' WHERE id = 'sync.0012_entity_scope'`);

    // Poste de Lou : la demande est reçue et le réalignement a lieu dans la même synchronisation.
    const r = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(r).toMatchObject({ ok: true, realigned: true });
    expect(b.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key IN ('needs_realign', 'realign_requested')`)).toBeUndefined();
  });

  it('MC88-U-9, décision 9A (2026-10-15) : opération mixte (lignes d’Alpha + ligne « origine seule ») — écart consigné au point, réalignement demandé et fait par le poste', async () => {
    const s = await setup();
    const b = await joinPoste(s, 'B', s.louToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    // Opération écrite au journal du point : elle désigne une jonction vers Alpha (lue par Lou) et la jonction orpheline.
    const pdb = s.p.requireSession().db;
    const mixte = newId();
    pdb.run(
      `INSERT INTO sync_authority_log (id, node, op, status, received_at, entities) VALUES (?, 'n-temoin', ?, 'applied', ?, ?)`,
      mixte,
      JSON.stringify({ id: mixte, method: 'temoin.ecrire', params: {}, createdIds: [], baseRevs: {}, accountId: s.camille.id, accountName: 'Camille', hlc: formatHlc({ wall: Date.now(), counter: 0, node: 'n-temoin' }), at: new Date().toISOString(), node: 'n-temoin' }),
      new Date().toISOString(),
      JSON.stringify(['j-a', 'j-orpheline']),
    );
    const seq = pdb.get<{ seq: number }>('SELECT seq FROM sync_authority_log WHERE id = ?', mixte)!.seq;
    const authority = authorities.at(-1)!;
    const lou = { accountId: s.lou.id, accountName: 'Lou', active: true };
    // Retenue pour tous (MC87-A-3) ; signal rendu au seul poste qui annonce la capacité (forme stricte d'un ancien poste).
    const withCap = (await authority.pull(lou, seq - 1, { v2: true, caps: [SYNC_CAP_REALIGN_SIGNAL] })) as PullResponseV2;
    expect(withCap.ops.map((o) => o.id)).not.toContain(mixte);
    expect(withCap.realignRequired).toEqual({ seqs: [seq] });
    expect(((await authority.pull(lou, seq - 1, { v2: true })) as PullResponseV2).realignRequired).toBeUndefined();
    // Écart consigné une fois au point.
    expect(JSON.parse(pdb.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'mixed_withheld'`)!.value)).toEqual([seq]);
    // Un compte dont aucun projet de l'opération n'est lu : rien à réaligner. (Compte témoin sans droit.)
    const zoe = await s.a.call('access.createAccount', { name: 'Zoé' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const zoeAuth = { accountId: zoe.id, accountName: 'Zoé', active: true };
    expect(((await authority.pull(zoeAuth, seq - 1, { v2: true, caps: [SYNC_CAP_REALIGN_SIGNAL] })) as PullResponseV2).realignRequired).toBeUndefined();
    // Poste de Lou : la demande est notée et le réalignement a lieu dans la même synchronisation.
    const r = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; needsRealign?: boolean };
    expect(r).toMatchObject({ ok: true, realigned: true });
    expect(r.needsRealign).toBeUndefined();
    expect(b.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key IN ('needs_realign', 'realign_requested')`)).toBeUndefined();
    expect(b.requireSession().db.get(`SELECT 1 AS x FROM events WHERE action = 'sync.realigned'`)).toBeTruthy();
  });

  it('9A, contre-revue du 2026-10-15 : la demande du point est gardée même si la fin du tirage échoue après l’avance du curseur', async () => {
    const s = await setup();
    const b = await joinPoste(s, 'B', s.louToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    const pdb = s.p.requireSession().db;
    const mixte = newId();
    pdb.run(
      `INSERT INTO sync_authority_log (id, node, op, status, received_at, entities) VALUES (?, 'n-temoin', ?, 'applied', ?, ?)`,
      mixte,
      JSON.stringify({ id: mixte, method: 'temoin.ecrire', params: {}, createdIds: [], baseRevs: {}, accountId: s.camille.id, accountName: 'Camille', hlc: formatHlc({ wall: Date.now(), counter: 0, node: 'n-temoin' }), at: new Date().toISOString(), node: 'n-temoin' }),
      new Date().toISOString(),
      JSON.stringify(['j-a', 'j-orpheline']),
    );
    // Le tirage reçoit la demande, puis échoue en fin de cycle (extrémités de liens en file, par exemple).
    const svc = b.requireSession().service<SyncService>('sync', () => {
      throw new Error('service sync absent');
    });
    const flush = vi.spyOn(svc as unknown as { flushPendingLinkEnds(): void }, 'flushPendingLinkEnds').mockImplementationOnce(() => {
      throw new Error('panne fictive en fin de tirage');
    });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: false });
    expect(flush).toHaveBeenCalledTimes(1);
    // Le curseur a passé l'opération mixte : le point ne la renvoie plus, mais la demande est gardée.
    expect(b.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key = 'realign_requested'`)).toBeTruthy();
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(b.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key IN ('needs_realign', 'realign_requested')`)).toBeUndefined();
  });

  it('8C, revue indépendante du 2026-10-15 : point né avec `sync.0012` — objets de l’espace servis sans aucun balayage du journal', async () => {
    const s = await setup();
    // Objets de l'espace (comptes : tables de portée « espace », jamais dans les tables à portée réductible).
    for (const name of ['Témoin 1', 'Témoin 2', 'Témoin 3']) await s.a.call('access.createAccount', { name });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const pdb = s.p.requireSession().db;
    const all = pdb.all.bind(pdb);
    let scans = 0;
    vi.spyOn(pdb, 'all').mockImplementation(((sql: string, ...params: unknown[]) => {
      if (sql.includes('instr(op')) scans++;
      return all(sql, ...params);
    }) as typeof pdb.all);
    const authority = authorities.at(-1)!;
    const res = (await authority.pull({ accountId: s.lou.id, accountName: 'Lou', active: true }, 0, { v2: true })) as PullResponseV2;
    expect(res.ops.length).toBeGreaterThan(0);
    expect(scans).toBe(0);
  });

  it('9A, revue indépendante du 2026-10-15 : la demande du point survit à la fermeture d’un ancien signal de portée dans la même synchronisation', async () => {
    const s = await setup();
    const b = await joinPoste(s, 'B', s.louToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    // Reste d'un réalignement précédent en échec : signal de portée encore ouvert, alors que les portées sont de
    // nouveau égales (la synchronisation le fermera).
    const bdb = b.requireSession().db;
    const served = JSON.parse(bdb.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`)!.value) as { projects: string[] };
    const stale = { served: { accountId: s.lou.id, projects: served.projects }, current: { accountId: s.lou.id, projects: [] }, detectedAt: new Date().toISOString(), resolvedAt: null, source: 'poste' };
    bdb.run(`INSERT INTO sync_state (key, value) VALUES ('scope_changed', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, JSON.stringify(stale));
    bdb.run(`INSERT INTO sync_state (key, value) VALUES ('needs_realign', '1') ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
    // Opération mixte retenue au point (lignes d'Alpha, lue par Lou, et ligne orpheline « origine seule »).
    const pdb = s.p.requireSession().db;
    const mixte = newId();
    pdb.run(
      `INSERT INTO sync_authority_log (id, node, op, status, received_at, entities) VALUES (?, 'n-temoin', ?, 'applied', ?, ?)`,
      mixte,
      JSON.stringify({ id: mixte, method: 'temoin.ecrire', params: {}, createdIds: [], baseRevs: {}, accountId: s.camille.id, accountName: 'Camille', hlc: formatHlc({ wall: Date.now(), counter: 0, node: 'n-temoin' }), at: new Date().toISOString(), node: 'n-temoin' }),
      new Date().toISOString(),
      JSON.stringify(['j-a', 'j-orpheline']),
    );
    const r = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(r).toMatchObject({ ok: true, realigned: true });
    const after = b.requireSession().db;
    expect(after.get(`SELECT 1 AS x FROM sync_state WHERE key IN ('needs_realign', 'realign_requested')`)).toBeUndefined();
    expect(after.get(`SELECT 1 AS x FROM events WHERE action = 'sync.realigned'`)).toBeTruthy();
  });

  it('`served_scope` périmée à la réinscription sous un autre compte, gardée sous le même', async () => {
    const s = await setup();
    const b = await joinPoste(s, 'B', s.louToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    expect(servedScope(b)).toEqual({ accountId: s.lou.id, projects: [s.alpha], reduced: true });

    // Réinscription sous le même compte : la portée servie décrit toujours la copie reçue — conservée.
    await b.call('sync.register', { confirm: true });
    expect(servedScope(b)).toEqual({ accountId: s.lou.id, projects: [s.alpha], reduced: true });

    // Réinscription sous un autre compte (le compte de Camille existe dans la copie : portée espace) : la portée
    // servie décrivait la copie du compte précédent — périmée, cohérente avec `token_account`.
    await b.call('access.selectAccount', { accountId: s.camille.id });
    await b.call('sync.setToken', { token: s.camilleToken });
    await b.call('sync.register', { confirm: true });
    const db = b.requireSession().db;
    expect(JSON.parse(db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'token_account'`)!.value)).toMatchObject({ id: s.camille.id });
    expect(servedScope(b)).toBeNull();
  });
});

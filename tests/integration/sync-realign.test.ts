/**
 * Réalignement de la copie locale sur la portée du compte (R-48, ADR-K11 §B.1 ; lot L2-c de K) :
 * « copie préparée côté point, transfert des données propres au poste, échange ».
 *
 * Couvert :
 * - **perte de projet** : le point sert l'état réduit sans le projet retiré ; la copie est remplacée par
 *   renommages (ancienne copie supprimée, dossier de préparation absent) ; `last_seq` aligné sur l'état servi ;
 *   `served_scope` réécrite ; `needs_realign` retiré ; identifiant de copie et nœud conservés ; historique
 *   propre au poste reporté (`isStationHistory`, plage `realign`) ; tables propres filtrées par projet ;
 *   dossiers de fichiers propres écartés ; journal gardé avec nouveaux `local_seq` ; écriture en attente des
 *   objets perdus passée `local` / « hors de votre portée » ; écriture en attente du projet gardé réappliquée ;
 *   opération non rejouable marquée « à appliquer au retour » ; conflit du projet gardé conservé, celui du
 *   projet perdu retiré ; clés étrangères cohérentes ; aucune ligne hors portée ;
 * - **gain de projet** : la copie réalignée reçoit les lignes du projet nouvellement lisible ;
 * - **« à appliquer au retour » au tirage** : une opération marquée qui revient du point est rejouée malgré sa
 *   présence au journal, sa marque effacée ;
 * - **refus** : état non réduit servi (en-tête `x-pos-reduced` absent) ou archive illisible → réalignement
 *   refusé, copie précédente conservée et rouverte, `needs_realign` conservé.
 *
 * Essais unitaires du report (audit de portée, clés étrangères, dépendantes orphelines) :
 * `tests/unit/realign-report.test.ts`.
 */
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, renameSync: vi.fn(actual.renameSync) };
});
const nativeFs = await vi.importActual<typeof import('node:fs')>('node:fs');
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, initialHlc, POS_REDUCED_HEADER } from '../../src/core/sync';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { differingTables, replicatedFingerprints, replicatedFingerprintsInScope } from '../../src/backend/modules/sync/concordance';
import { REALIGN_PREPARED_KEY, recoverRealignResidues } from '../../src/backend/modules/sync/realign';
import { retiredStationEventRanges } from '../../src/backend/modules/sync/station';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SHA_GARDE = 'c'.repeat(64);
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

/**
 * Module témoin (reprend celui de `sync-join-reduit.test.ts`, enrichi pour L2-c) : portées `account`/`project`,
 * fichiers gérés — et déclarations propres au poste : `temoin_poste` (table filtrée par projet),
 * `temoin_station_fichiers` (table propres désignant des fichiers par projet), `temoin-station` (dossier sous
 * `files/`), `temoin_evenement` (genre d'historique propre au poste).
 */
function temoin(): BackendModule {
  return {
    id: 'temoin',
    migrations: [
      {
        id: 'temoin.0001_scopes',
        description: 'tables de test des portées R-48 et des données propres au poste (L2-c)',
        up: (db) =>
          db.exec(`
            CREATE TABLE temoin_prefs (id TEXT PRIMARY KEY, account_id TEXT, data TEXT);
            CREATE TABLE temoin_cibles (id TEXT PRIMARY KEY, project_id TEXT);
            CREATE TABLE temoin_joint (id TEXT PRIMARY KEY, cible_id TEXT);
            CREATE TABLE temoin_fichiers (id TEXT PRIMARY KEY, project_id TEXT, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);
            CREATE TABLE temoin_poste (id TEXT PRIMARY KEY, project_id TEXT, data TEXT);
            CREATE TABLE temoin_station_fichiers (id TEXT PRIMARY KEY, project_id TEXT, file_path TEXT NOT NULL, poste_id TEXT REFERENCES temoin_poste(id));
            CREATE TABLE temoin_shares (id TEXT PRIMARY KEY, project_id TEXT, kind TEXT, author_account_id TEXT, sha256 TEXT, size INTEGER, state TEXT, state_at TEXT, state_by_account_id TEXT, retention_due_at TEXT, retention_auto INTEGER);
            CREATE TABLE temoin_contenus (share_id TEXT NOT NULL, direction TEXT NOT NULL, account_id TEXT NOT NULL, project_id TEXT, kind TEXT, sha256 TEXT, size INTEGER, content BLOB, state TEXT NOT NULL, received_at TEXT, notice TEXT, PRIMARY KEY (share_id, direction, account_id));
            CREATE TABLE temoin_file (id TEXT PRIMARY KEY, method TEXT, params TEXT, created_at TEXT, account_id TEXT, account_name TEXT);
          `),
      },
    ],
    replication: {
      replicatedTables: ['temoin_prefs', 'temoin_cibles', 'temoin_joint', 'temoin_fichiers', 'temoin_shares'],
      stationTables: ['temoin_poste', 'temoin_station_fichiers', 'temoin_contenus', 'temoin_file'],
      stationFileDirs: ['temoin-station'],
      stationEventKinds: ['temoin_evenement'],
      managedFiles: [{ table: 'temoin_fichiers', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
      // Contenus partagés (L2-f) : partages répliqués, copies propres au poste — filtrées au réalignement.
      sharedContent: {
        sharesTable: 'temoin_shares',
        methods: { publish: ['temoin.sharePublish'], stop: ['temoin.shareStop'], purge: ['temoin.sharePurge'] },
        contentTable: 'temoin_contenus',
        outboxTable: 'temoin_file',
        outboxMethods: [],
      },
    },
    tableScopes: {
      temoin_prefs: { kind: 'account', column: 'account_id', noAccountValues: ['local'] },
      temoin_cibles: { kind: 'project', project: { column: 'project_id' } },
      temoin_joint: { kind: 'project', project: { column: 'cible_id', via: [{ table: 'temoin_cibles', key: 'id', column: 'project_id' }] } },
      temoin_fichiers: { kind: 'project', project: { column: 'project_id' } },
      temoin_shares: { kind: 'project', project: { column: 'project_id' } },
    },
  };
}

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
 * Espace d'équipe à deux projets ; Noor collaboratrice (lecture+écriture) sur Alpha et Beta — deux attributions,
 * celle de Beta retirable (`assignBeta`). Camille administre ; point démarré sur l'archive ; A inscrite.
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
  const noor = await a.call('access.createAccount', { name: 'Noor' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const collab = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const assignAlpha = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } });
  // Lignes témoins : deux cibles (une par projet) pour le filtrage des tables propres du poste.
  const db = a.requireSession().db;
  db.run(`INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', ?), ('c-b', ?)`, alpha, beta);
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
  const noorToken = await token(noor.id);
  const camilleToken = await token(camille.id);
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: camilleToken });
  await a.call('sync.register');
  return { a, p, url, seen, alpha, beta, itemA, itemB, camille, lou, noor, assignAlpha, assignBeta, collab, louToken, noorToken, camilleToken };
}

async function joinPoste(s: Awaited<ReturnType<typeof setup>>, name: string, token: string, pointUrl?: string): Promise<{ b: BackendApp; dir: string }> {
  const b = app(name);
  const dir = join(root, 'espaces', name);
  await b.call('sync.join', { url: pointUrl ?? s.url, profile: 'poste', token, directory: dir });
  return { b, dir };
}

const stateOf = (b: BackendApp, key: string) => b.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, key)?.value ?? null;

/** Opération du journal façonnée pour l'essai (jamais envoyée si `node` n'est pas celui du poste). */
function craftOp(
  b: BackendApp,
  op: { id?: string; method?: string; params?: unknown; createdIds?: string[]; baseRevs?: Record<string, number>; accountId: string; accountName: string; node: string; state?: 'pending' | 'local'; reason?: string | null; hlc?: string },
): string {
  const id = op.id ?? newId();
  b.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    id,
    op.method ?? 'items.update',
    JSON.stringify(op.params ?? {}),
    JSON.stringify(op.createdIds ?? []),
    JSON.stringify(op.baseRevs ?? {}),
    op.accountId,
    op.accountName,
    new Date().toISOString(),
    op.hlc ?? formatHlc(initialHlc(op.node)),
    op.node,
    op.state ?? 'pending',
    op.reason ?? null,
    new Date().toISOString(),
  );
  return id;
}

describe('R-48 lot L2-c : réalignement de la copie sur la portée du compte', () => {
  it('perte de projet : copie préparée par le point, données propres au poste reportées, échange', async () => {
    const s = await setup();
    const { b, dir } = await joinPoste(s, 'B', s.noorToken);
    const copyId = stateOf(b, 'copy_id');
    const nodeName = (await b.call('sync.node')).node!;
    await b.call('access.selectAccount', { accountId: s.noor.id });
    const db = () => b.requireSession().db;
    // Écriture en attente sur le projet gardé : à réappliquer au réalignement (effet absent de l'état réduit).
    const localAlpha = (await b.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Locale sur Alpha' })).id;
    // Écriture en attente sur le projet perdu : envoyée puis refusée au point (droit retiré) — gardée « refusée ».
    const localBeta = (await b.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Locale sur Beta' })).id;
    // Historique propre au poste : refus tracé (`access.denied`, isStationHistory — MC65-K-1) et genre déclaré.
    await b.call('access.selectAccount', { accountId: s.lou.id });
    await expect(b.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Refusée' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await b.call('access.selectAccount', { accountId: s.noor.id });
    const deniedBefore = db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    expect(deniedBefore).toBeGreaterThan(0);
    db().run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, ?, ?, ?, NULL, 'temoin_evenement', 'te-1', 'temoin.action', '[]', '{}', NULL)`,
      newId(),
      new Date().toISOString(),
      s.noor.id,
      'Noor',
    );
    // Tables propres au poste des modules : une ligne par projet ; dépendante de la ligne de Beta (clé étrangère).
    db().run(`INSERT INTO temoin_poste (id, project_id, data) VALUES ('tp-a', ?, 'garde'), ('tp-b', ?, 'perdu')`, s.alpha, s.beta);
    db().run(
      `INSERT INTO temoin_station_fichiers (id, project_id, file_path, poste_id) VALUES ('tsf-a', ?, 'files/temoin-station/garde/note.txt', 'tp-a'), ('tsf-b', ?, 'files/temoin-station/perdu/note.txt', 'tp-b')`,
      s.alpha,
      s.beta,
    );
    mkdirSync(join(dir, 'files', 'temoin-station', 'garde'), { recursive: true });
    writeFileSync(join(dir, 'files', 'temoin-station', 'garde', 'note.txt'), 'gardé');
    mkdirSync(join(dir, 'files', 'temoin-station', 'perdu'), { recursive: true });
    writeFileSync(join(dir, 'files', 'temoin-station', 'perdu', 'note.txt'), 'perdu');
    // Contenu du magasin désigné par une ligne encore en portée : porté dans la copie nouvelle.
    db().run(`INSERT INTO temoin_fichiers (id, project_id, path, sha256, size) VALUES ('f-garde', ?, 'files/temoin-station/garde/note.txt', ?, 5)`, s.alpha, SHA_GARDE);
    mkdirSync(join(dir, 'files', '.contents'), { recursive: true });
    writeFileSync(join(dir, 'files', '.contents', SHA_GARDE), 'contenu gardé');
    // Journal : opérations en attente façonnées sous le compte de Camille (jamais envoyées — l'envoi ne porte
    // que les écritures du titulaire du jeton, Noor) : sur objet gardé (réappliquée : son effet est refait dans
    // la copie nouvelle), sur objet perdu (→ « hors de votre portée »), sur objet absent (→ « à appliquer au
    // retour » à la réapplication) ; conflits par projet.
    const itemRev = db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemA)!.rev;
    const opCamille = craftOp(b, { params: { id: s.itemA, rev: itemRev, title: 'Retouche Camille' }, baseRevs: { [s.itemA]: itemRev }, accountId: s.camille.id, accountName: 'Camille', node: nodeName });
    const opLost = craftOp(b, { params: { id: localBeta, rev: 1 }, baseRevs: { [localBeta]: 1 }, accountId: s.camille.id, accountName: 'Camille', node: nodeName });
    const opGhost = craftOp(b, { params: { id: 'fantome-inexistant', rev: 1 }, accountId: s.camille.id, accountName: 'Camille', node: nodeName });
    db().run(
      `INSERT INTO sync_conflicts (id, op_id, kind, message, entity_kind, entity_id, project_id, fields, account_id, detected_at, state) VALUES ('cf-garde', ?, 'reference', 'garde', 'item', ?, ?, '[]', ?, ?, 'open'), ('cf-perdu', ?, 'reference', 'perdu', 'item', ?, ?, '[]', ?, ?, 'open')`,
      newId(),
      s.itemA,
      s.alpha,
      s.noor.id,
      new Date().toISOString(),
      newId(),
      s.itemB,
      s.beta,
      s.noor.id,
      new Date().toISOString(),
    );
    // Perte de Beta pour Noor au point ; le poste synchronise : envoi, tirage, puis réalignement.
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; needsRealign?: boolean; lastSeq: number | null; message: string };

    // Échange fait : résultat, signal clos, portée servie réécrite, numéro d'ordre de l'état servi.
    expect(res.ok).toBe(true);
    expect(res.realigned).toBe(true);
    expect(res.needsRealign).toBeUndefined();
    expect(res.message).toContain('réalignement effectué');
    expect(stateOf(b, 'needs_realign')).toBeNull();
    expect(stateOf(b, 'served_scope')).toBe(JSON.stringify({ accountId: s.noor.id, projects: [s.alpha], reduced: true }));
    expect(Number(stateOf(b, 'last_seq'))).toBe(res.lastSeq);
    expect(JSON.parse(stateOf(b, 'scope_changed') ?? '{}')).toMatchObject({ resolvedAt: expect.any(String) });
    // Identité conservée : même dossier, même copie, même nœud.
    expect(stateOf(b, 'copy_id')).toBe(copyId);
    expect(await b.call('sync.node')).toMatchObject({ state: 'registered', node: nodeName, tokenAccountId: s.noor.id });
    // Copie réduite à Alpha : projet, objet et lignes de Beta absents ; Alpha gardé.
    expect(db().all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
    expect(db().get('SELECT 1 AS x FROM items WHERE id = ?', s.itemB)).toBeUndefined();
    expect(db().get('SELECT 1 AS x FROM items WHERE id = ?', s.itemA)).toBeTruthy();
    // Écriture en attente du projet gardé : réappliquée dans la copie nouvelle (objet présent, toujours à envoyer).
    expect(db().get('SELECT 1 AS x FROM items WHERE id = ?', localAlpha)).toBeTruthy();
    // Écriture du projet perdu déjà refusée par le point : gardée « refusée », jamais perdue.
    expect(db().get<{ state: string }>(`SELECT state FROM sync_ops WHERE created_ids LIKE ?`, `%${localBeta}%`)?.state).toBe('refused');
    // Opération en attente désignant seulement des objets perdus : `local` / « hors de votre portée ».
    expect(db().get<{ state: string; reason: string | null }>('SELECT state, reason FROM sync_ops WHERE id = ?', opLost)).toEqual({ state: 'local', reason: 'out-of-scope' });
    // Opération non rejouable : gardée « à envoyer », marque « à appliquer au retour ».
    expect(db().get<{ state: string; reason: string | null }>('SELECT state, reason FROM sync_ops WHERE id = ?', opGhost)).toEqual({ state: 'pending', reason: 'at-return' });
    // Écriture d'un autre compte encore à envoyer : réappliquée dans la copie nouvelle (son effet y manquait),
    // gardée « à envoyer » pour son propre poste.
    expect(db().get<{ title: string }>('SELECT title FROM items WHERE id = ?', s.itemA)!.title).toBe('Retouche Camille');
    expect(db().get<{ state: string }>('SELECT state FROM sync_ops WHERE id = ?', opCamille)!.state).toBe('pending');
    // Journal gardé : toutes les lignes recopiées, nouveaux numéros dans l'ordre.
    const ops = db().all<{ local_seq: number }>('SELECT local_seq FROM sync_ops ORDER BY local_seq');
    expect(ops.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ops.map((r) => r.local_seq)).size).toBe(ops.length);
    // Historique propre au poste reporté (ordre gardé) + plage « realign » relevée ; trace `sync.realigned`.
    expect(db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n).toBe(deniedBefore);
    expect(db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'temoin_evenement'`)!.n).toBe(1);
    expect(db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'sync.realigned'`)!.n).toBe(1);
    const ranges = retiredStationEventRanges(db()).filter((r) => r.context === 'realign');
    expect(ranges.length).toBe(1);
    expect(ranges[0]!.count).toBeGreaterThanOrEqual(deniedBefore + 1);
    // Tables propres au poste filtrées par projet ; dépendante orpheline de la ligne de Beta retirée aussi.
    expect(db().all<{ id: string }>('SELECT id FROM temoin_poste ORDER BY id').map((r) => r.id)).toEqual(['tp-a']);
    expect(db().all<{ id: string }>('SELECT id FROM temoin_station_fichiers ORDER BY id').map((r) => r.id)).toEqual(['tsf-a']);
    // Dossiers propres au poste : entrée du projet gardé portée, celle du projet perdu écartée.
    expect(existsSync(join(dir, 'files', 'temoin-station', 'garde', 'note.txt'))).toBe(true);
    expect(existsSync(join(dir, 'files', 'temoin-station', 'perdu'))).toBe(false);
    // Contenu désigné par une ligne encore en portée : porté dans le magasin de la copie nouvelle.
    expect(existsSync(join(dir, 'files', '.contents', SHA_GARDE))).toBe(true);
    // Conflit du projet gardé conservé, celui du projet perdu retiré (noté dans `sync.realigned`).
    expect(db().get('SELECT 1 AS x FROM sync_conflicts WHERE id = ?', 'cf-garde')).toBeTruthy();
    expect(db().get('SELECT 1 AS x FROM sync_conflicts WHERE id = ?', 'cf-perdu')).toBeUndefined();
    // Clés étrangères cohérentes ; rien hors portée ; dossier de préparation et ancienne copie absents.
    expect(db().all('PRAGMA foreign_key_check')).toEqual([]);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE project_id NOT IN (SELECT id FROM projects)')!.n).toBe(0);
    expect(existsSync(join(root, 'espaces', '.B.preparation-pos'))).toBe(false);
    expect(existsSync(join(root, 'espaces', '.B.realign-ancien'))).toBe(false);

    // La synchronisation suivante n'a plus rien du titulaire à envoyer (écriture déjà appliquée ; les lignes
    // d'autres comptes attendent leur propre poste) ; la copie réalignée synchronise sans nouveau réalignement.
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0 });
    expect(stateOf(b, 'needs_realign')).toBeNull();
  });

  it('files d’état vécues non reportées : `pending_link_ends` et `realign_prepared` exclus du report (CTRL nº8)', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-files', s.noorToken);
    // Deux clés vécues par l'ancienne copie : file d'extrémités en attente (document bien formé dont l'objet
    // source est absent — non posable, donc encore en file au moment de l'échange) et marque de promotion
    // résiduelle. Reportées : la première recréerait un lien retiré au point ; la seconde ferait passer une
    // préparation incomplète pour complète.
    b.requireSession().db.run(
      `INSERT INTO sync_state (key, value) VALUES ('pending_link_ends', ?), (?, '7')`,
      JSON.stringify([
        {
          kind: 'link-end',
          id: 'lien-perime',
          document: {
            link: { id: 'lien-perime', projectId: s.alpha, fromId: 'objet-absent', toId: 'cible-absente', kind: 'dependency' },
            end: { linkId: 'lien-perime', toId: 'cible-absente' },
          },
        },
      ]),
      REALIGN_PREPARED_KEY,
    );
    // Perte de Beta pour Noor au point ; le poste réaligne.
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(res.realigned).toBe(true);
    // L'état servi fait foi pour les extrémités ; aucune des deux files n'a traversé l'échange.
    expect(stateOf(b, 'pending_link_ends')).toBeNull();
    expect(stateOf(b, REALIGN_PREPARED_KEY)).toBeNull();
    expect(b.requireSession().db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
  });

  it('gain de projet : la copie réalignée reçoit les lignes du projet nouvellement lisible', async () => {
    const s = await setup();
    // Lou ne lit qu'Alpha à la jonction ; la lecture de Beta lui est ensuite accordée au point.
    const { b, dir } = await joinPoste(s, 'B-gain', s.louToken);
    await b.call('access.selectAccount', { accountId: s.lou.id });
    const db = () => b.requireSession().db;
    expect(db().all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
    await s.a.call('access.assign', { accountId: s.lou.id, roleId: s.collab.id, scope: { kind: 'project', projectId: s.beta } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res.realigned).toBe(true);
    expect(res.message).toContain('ajouté');
    // Le projet gagné arrive par l'état réduit : lignes, objet et cible de Beta présents.
    expect(db().all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(db().get('SELECT 1 AS x FROM items WHERE id = ?', s.itemB)).toBeTruthy();
    expect(db().get('SELECT 1 AS x FROM temoin_cibles WHERE id = ?', 'c-b')).toBeTruthy();
    expect(stateOf(b, 'needs_realign')).toBeNull();
    expect(JSON.parse(stateOf(b, 'served_scope') ?? '{}').projects).toEqual([s.alpha, s.beta].sort());
    expect(db().all('PRAGMA foreign_key_check')).toEqual([]);
    expect(existsSync(dir)).toBe(true);
  });

  it('« à appliquer au retour » : opération marquée revenue du point — rejouée malgré le journal, marque effacée', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-retour', s.noorToken);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    const db = () => b.requireSession().db;
    const x1 = (await b.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'avant' })).id;
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    const node = (await b.call('sync.node')).node!;
    const rev = db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', x1)!.rev;
    // Écriture marquée « à appliquer au retour » : envoyée, appliquée au point, revenue au tirage — l'exception
    // à la règle de saut (`sync_received ∪ sync_ops`) la fait rejouer ici : l'effet manquant s'applique.
    const opId = craftOp(b, {
      params: { id: x1, rev, title: 'après' },
      baseRevs: { [x1]: rev },
      accountId: s.noor.id,
      accountName: 'Noor',
      node,
      reason: 'at-return',
    });
    const res = await b.call('sync.syncNow');
    expect(res.ok).toBe(true);
    expect(db().get<{ title: string }>('SELECT title FROM items WHERE id = ?', x1)!.title).toBe('après');
    expect(db().get<{ reason: string | null }>('SELECT reason FROM sync_ops WHERE id = ?', opId)!.reason).toBeNull();
    expect(db().get<{ outcome: string }>('SELECT outcome FROM sync_received WHERE id = ?', opId)).toBeTruthy();
  });

  it('refus : état complet servi sans l’en-tête `x-pos-reduced` — copie conservée, signal gardé', async () => {
    const s = await setup();
    // Relais : tout est passé sauf la réponse `/v1/snapshot`, renvoyée sans `x-pos-reduced` (état non réduit :
    // il ne peut jamais remplacer une copie de portée — le réalignement refuse avant tout transfert).
    const up = new URL(s.url);
    const relay = createServer((req, res) => {
      const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        const headers = { ...r.headers };
        if ((req.url ?? '').startsWith('/v1/snapshot')) delete headers[POS_REDUCED_HEADER];
        res.writeHead(r.statusCode ?? 500, headers);
        r.pipe(res);
      });
      req.pipe(u);
    });
    relays.push(relay);
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    const relayUrl = `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;
    const { b } = await joinPoste(s, 'B-refus-reduit', s.noorToken, relayUrl);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; needsRealign?: boolean; message: string };
    expect(res.ok).toBe(true);
    expect(res.realigned).toBe(false);
    expect(res.needsRealign).toBe(true);
    expect(res.message).toContain('réduit');
    // Copie précédente conservée et rouverte : les deux projets toujours présents, la demande gardée.
    const db = b.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(stateOf(b, 'needs_realign')).toBe('1');
  });

  it('refus : archive illisible — copie conservée, espace rouvert', async () => {
    const s = await setup();
    // Relais : `/v1/snapshot` renvoie des octets qui ne sont pas une archive (en-têtes valides pour passer les
    // premiers contrôles) — la restauration dans la copie de préparation échoue, jamais échangée. La demande de
    // la jonction (sans nœud annoncé) passe : seule celle du réalignement (nœud en en-tête) est corrompue.
    const up = new URL(s.url);
    const relay = createServer((req, res) => {
      if ((req.url ?? '').startsWith('/v1/snapshot') && req.headers['x-pos-node']) {
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'x-pos-sync-seq': '999', [POS_REDUCED_HEADER]: '1' });
        res.end(Buffer.from('pas-une-archive-du-tout'));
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
    const { b, dir } = await joinPoste(s, 'B-archive', s.noorToken, relayUrl);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; needsRealign?: boolean; message: string };
    expect(res.ok).toBe(true);
    expect(res.realigned).toBe(false);
    expect(res.needsRealign).toBe(true);
    // Copie précédente intacte et rouverte ; aucun dossier de préparation laissé.
    const db = b.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(stateOf(b, 'needs_realign')).toBe('1');
    expect(existsSync(join(dir, '..', '.B-archive.preparation-pos'))).toBe(false);
  });

  it('L2-d/e/f : renvoi hors portée jamais fait, intégrité verte, copies de contenus filtrées au réalignement', async () => {
    const s = await setup();
    // Partages au point (table répliquée : l'état servi fait foi) — « s-alpha » projet gardé, « s-beta » projet
    // retiré ensuite ; servis tous deux à la jonction (Noor lit encore Alpha et Beta), « s-beta » disparaît de
    // l'état réduit servi après retrait de Beta.
    s.p.requireSession().db.run(
      `INSERT INTO temoin_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id) VALUES
        ('s-alpha', ?, 'fichier', ?, 'sa', 3, 'active', 't', ?), ('s-beta', ?, 'fichier', ?, 'sb', 3, 'active', 't', ?)`,
      s.alpha,
      s.lou.id,
      s.lou.id,
      s.beta,
      s.lou.id,
      s.lou.id,
    );
    const { b } = await joinPoste(s, 'B-def', s.noorToken);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    const db = () => b.requireSession().db;
    const nodeName = (await b.call('sync.node')).node!;
    // Copies reçues propres au poste, dont une orpheline (« s-orpheline » : ligne de partage absente — retirée au
    // cycle, jamais gardée ; L2-f).
    db().run(
      `INSERT INTO temoin_contenus (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice) VALUES
        ('s-alpha', 'received', ?, ?, 'fichier', 'ca', 3, X'01', 'masked', 't', 'notice gardee'),
        ('s-beta', 'received', ?, ?, 'fichier', 'cb', 3, X'02', 'received', 't', NULL),
        ('s-orpheline', 'received', ?, ?, 'fichier', 'co', 3, X'03', 'received', 't', NULL)`,
      s.noor.id,
      s.alpha,
      s.noor.id,
      s.beta,
      s.noor.id,
      s.alpha,
    );
    db().run(`INSERT INTO sync_content_copies (share_id, account_id, first_seen_at) VALUES ('s-alpha', ?, 't'), ('s-beta', ?, 't'), ('s-orpheline', ?, 't')`, s.noor.id, s.noor.id, s.noor.id);
    // Historique propre au poste reporté avec la plage `realign` (lue par le contrôle d'intégrité, L2-e).
    db().run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, ?, ?, ?, NULL, 'temoin_evenement', 'te-def', 'temoin.action', '[]', '{}', NULL)`,
      newId(),
      new Date().toISOString(),
      s.noor.id,
      'Noor',
    );
    // Locales renvoyables sous un ancien nœud : l'une désignant un objet du projet perdu (→ hors de portée au
    // réalignement), l'autre le projet gardé (reste renvoyable — « toute autre opération reste envoyable »).
    const opOldBeta = craftOp(b, { method: 'items.update', params: { id: s.itemB, rev: 1 }, baseRevs: { [s.itemB]: 1 }, accountId: s.noor.id, accountName: 'Noor', node: nodeName, state: 'local', reason: 'old-node' });
    const revA = db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemA)!.rev;
    const opOldAlpha = craftOp(b, { method: 'items.update', params: { id: s.itemA, rev: revA, title: 'Renvoyée' }, baseRevs: { [s.itemA]: revA }, accountId: s.noor.id, accountName: 'Noor', node: nodeName, state: 'local', reason: 'old-node' });
    // Perte de Beta pour Noor au point ; le poste synchronise : envoi, tirage, réalignement.
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res.ok).toBe(true);
    expect(res.realigned).toBe(true);
    // L'orpheline (copie sans ligne de partage) a été retirée au cycle — jamais gardée (L2-f, contents.ts).
    expect(res.message).toContain('copie(s) retirée(s)');

    // L2-f : la reçue du partage gardé est reportée avec son état « masquée » et sa notice ; la reçue du partage
    // perdu, l'orpheline et leurs suivis `sync_content_copies` sont retirés.
    expect(db().all<{ share_id: string }>('SELECT share_id FROM sync_content_copies').map((x) => x.share_id)).toEqual(['s-alpha']);
    expect(db().all('SELECT share_id, direction, state, notice FROM temoin_contenus ORDER BY share_id')).toEqual([
      { share_id: 's-alpha', direction: 'received', state: 'masked', notice: 'notice gardee' },
    ]);
    // La locale sur Beta est passée « hors de votre portée » au réalignement ; journal : `realigned` présenté.
    expect(db().get<{ state: string; reason: string | null }>('SELECT state, reason FROM sync_ops WHERE id = ?', opOldBeta)).toEqual({ state: 'local', reason: 'out-of-scope' });
    const journal = (await b.call('sync.journal')) as { realigned?: { removed: number; added: number; outOfScope: number } | null };
    expect(journal.realigned).toMatchObject({ removed: 1, added: 0, outOfScope: 1 });

    // L2-d : renvoi explicite d'une hors-portée — refusé : locale, marquée, jamais repartie.
    const r1 = (await b.call('sync.syncNow', { resend: [opOldBeta] })) as { sent: number };
    expect(r1.sent).toBe(0);
    expect(db().get<{ state: string; reason: string | null }>('SELECT state, reason FROM sync_ops WHERE id = ?', opOldBeta)).toEqual({ state: 'local', reason: 'out-of-scope' });
    // Renvoi d'une locale portant sur le projet retiré (non marquée au réalignement — objet non résolvable ici) :
    // marquée « hors de votre portée », jamais envoyée ; l'autre renvoyable part et s'applique au point.
    const opPost = craftOp(b, { method: 'projects.update', params: { id: s.beta, name: 'X' }, accountId: s.noor.id, accountName: 'Noor', node: nodeName, state: 'local', reason: 'old-node' });
    const r2 = (await b.call('sync.syncNow', { resend: [opPost, opOldAlpha] })) as { sent: number };
    expect(r2.sent).toBe(1);
    expect(db().get<{ state: string; reason: string | null }>('SELECT state, reason FROM sync_ops WHERE id = ?', opPost)).toEqual({ state: 'local', reason: 'out-of-scope' });
    // L'opération renvoyée a été appliquée au point (le propre renvoi n'est jamais rejoué sur sa copie).
    expect(s.p.requireSession().db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', s.itemA)!.title).toBe('Renvoyée');
    // Une « à envoyer » portant sur le projet retiré n'est jamais envoyée : marquée hors de portée au cycle.
    const opPendingBeta = craftOp(b, { method: 'access.assign', params: { accountId: s.lou.id, roleId: 'r-x', scope: { kind: 'project', projectId: s.beta } }, accountId: s.noor.id, accountName: 'Noor', node: nodeName });
    const r3 = (await b.call('sync.syncNow')) as { sent: number; message: string };
    expect(r3.sent).toBe(0);
    expect(db().get<{ state: string; reason: string | null }>('SELECT state, reason FROM sync_ops WHERE id = ?', opPendingBeta)).toEqual({ state: 'local', reason: 'out-of-scope' });
    expect(r3.message).toContain('hors de votre portée');

    // L2-e : contrôle d'intégrité de l'historique vert après réalignement — plages `initial-state`/`join`/`scope`/
    // `realign` lues sans fausse lacune (Noor n'a la permission qu'en projet ; la lecture se fait sous l'admin).
    await b.call('access.selectAccount', { accountId: s.camille.id });
    const audit = (await b.call('backup.auditIntegrity')) as { ok: boolean; missing: number; protections: { noUpdate: boolean; noDelete: boolean } };
    expect(audit).toMatchObject({ ok: true, missing: 0, protections: { noUpdate: true, noDelete: true } });
  });

  it('L2-f : documents de copie du protocole 2 au tirage — posés, remplacés, retirés par `withdraw`', async () => {
    const s = await setup();
    // Relais : injecte des `copies` dans chaque réponse de tirage du point (le point ne les sert pas encore :
    // l'essai vérifie la réception seule — `authority.ts` rend `copies: []`).
    const up = new URL(s.url);
    let inject = false;
    const copies = [
      { kind: 'item', id: 'itm-copie-1', seq: 500, document: { id: 'itm-copie-1', projectId: 'p-x', ref: 'A-1', typeKey: 'action', title: 'Copie servie', fields: {}, rev: 3, updatedAt: '2026-10-08T00:00:00.000Z' } },
      { kind: 'project', id: 'p-copie', seq: 501, document: { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } } },
      { kind: 'withdraw', copyKind: 'item', id: 'itm-copie-2', seq: 502 },
    ];
    const relay = createServer((req, res) => {
      if (inject && (req.url ?? '').startsWith('/v1/ops') && req.method === 'GET') {
        const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
          const chunks: Buffer[] = [];
          r.on('data', (c) => chunks.push(c as Buffer));
          r.on('end', () => {
            try {
              const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { copies?: unknown[] };
              body.copies = copies;
              const out = Buffer.from(JSON.stringify(body), 'utf8');
              const headers = { ...r.headers, 'content-length': String(out.length) };
              delete headers['transfer-encoding'];
              res.writeHead(r.statusCode ?? 500, headers);
              res.end(out);
            } catch {
              res.writeHead(500);
              res.end();
            }
          });
        });
        req.pipe(u);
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
    const { b } = await joinPoste(s, 'B-copies', s.noorToken, relayUrl);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    const db = () => b.requireSession().db;
    // Une copie déjà gardée dont le point rend le `withdraw` : retirée au tirage.
    db().run(`INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES ('item', 'itm-copie-2', 1, '{}', 't')`);
    inject = true;
    const res = (await b.call('sync.syncNow')) as { ok: boolean; message: string };
    expect(res.ok).toBe(true);
    expect(res.message).toContain('document(s) de copie du point appliqué(s)');
    const kept = db().all<{ kind: string; id: string; seq: number; document: string }>('SELECT kind, id, seq, document FROM sync_copy_documents ORDER BY kind, id');
    expect(kept.map((x) => `${x.kind}:${x.id}`)).toEqual(['item:itm-copie-1', 'project:p-copie']);
    expect(kept[0]!.seq).toBe(500);
    expect(JSON.parse(kept[0]!.document)).toMatchObject({ id: 'itm-copie-1', title: 'Copie servie' });
    // Tirage suivant : `withdraw` rejoué — idempotent ; remplacement entier sans perte (même lignes).
    const res2 = (await b.call('sync.syncNow')) as { ok: boolean };
    expect(res2.ok).toBe(true);
    expect(db().all<{ id: string }>('SELECT id FROM sync_copy_documents ORDER BY kind, id').map((x) => x.id)).toEqual(['itm-copie-1', 'p-copie']);
  });
});

/**
 * Lot L2-g (arbitrages `REP-20261008-1930-K-L2g`, revue CTRL nº7 D1) : sérialisation d'un seul cycle par espace,
 * reprise des reliquats à l'ouverture (dossiers voisins à nom fixe = marqueur de progression), idempotence du
 * second cycle, point qui avance pendant l'échange, concordance bornée à la portée du compte.
 */
describe('R-48 lot L2-g : interruption, reprise, idempotence, concordance bornée', () => {
  const dirNeighbors = (name: string) => ({
    dir: join(root, 'espaces', name),
    prep: join(root, 'espaces', `.${name}.preparation-pos`),
    retired: join(root, 'espaces', `.${name}.realign-ancien`),
  });

  it('sérialisation : un second syncNow pendant le cycle est refusé proprement — un seul cycle à la fois', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-serie', s.noorToken);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    // La garde est posée avant le premier échange réseau : le second appel la voit à coup sûr (D1).
    const results = (await Promise.all([b.call('sync.syncNow'), b.call('sync.syncNow')])) as { ok: boolean; message: string }[];
    const busy = results.find((r) => !r.ok);
    const done = results.find((r) => r.ok);
    expect(done).toBeTruthy();
    expect(busy?.message).toContain('déjà en cours');
    // Garde levée à la fin du cycle : la synchronisation suivante tourne normalement.
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
  });

  it('sérialisation : un second syncNow pendant le réalignement refuse — un seul échange a lieu', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-serie-ra', s.noorToken);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const results = (await Promise.all([b.call('sync.syncNow'), b.call('sync.syncNow')])) as { ok: boolean; realigned?: boolean; message: string }[];
    const done = results.find((r) => r.ok);
    const busy = results.find((r) => !r.ok);
    expect(done?.realigned).toBe(true);
    expect(busy?.message).toContain('déjà en cours');
    // Un seul réalignement : copie réduite à Alpha, reliquats absents, demande close.
    const { dir, prep, retired } = dirNeighbors('B-serie-ra');
    expect(dir).toBeTruthy();
    expect(existsSync(prep)).toBe(false);
    expect(existsSync(retired)).toBe(false);
    expect(stateOf(b, 'needs_realign')).toBeNull();
    expect(b.requireSession().db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
  });

  it('idempotence : le cycle suivant ne réaligne pas — même portée servie, aucun nouveau signal', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-idem', s.noorToken);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const snapshots = () => s.seen.filter((u) => u.startsWith('GET /v1/snapshot')).length;
    const before = snapshots();
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res.realigned).toBe(true);
    expect(snapshots()).toBe(before + 1); // un seul état réduit demandé
    const served = stateOf(b, 'served_scope');
    const signal = stateOf(b, 'scope_changed');
    // Mesure consignée dans le bilan (L2-g, arbitrage 6) — relevée aussi pour le rapport du chantier.
    expect(res.message).toMatch(/en \d+(?:[,.]\d+)? s \(état reçu .+, copie préparée .+\)/);
    console.log(`MESURE-REALIGNEMENT ${res.message.match(/en \d+(?:[,.]\d+)? s \(état reçu [^)]+\)/)?.[0]}`);
    // Cycle suivant : portée servie identique — le point ne re-signalise pas, pas de second réalignement.
    const res2 = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; needsRealign?: boolean; message: string };
    expect(res2.ok).toBe(true);
    expect(res2.realigned).toBeUndefined();
    expect(res2.needsRealign).toBeUndefined();
    expect(res2.message).not.toContain('réalignement');
    expect(snapshots()).toBe(before + 1);
    expect(stateOf(b, 'served_scope')).toBe(served);
    expect(stateOf(b, 'scope_changed')).toBe(signal); // signal clos, jamais réécrit
    expect(stateOf(b, 'needs_realign')).toBeNull();
    expect(b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'sync.scope_changed'`)!.n).toBe(1);
  });

  it('reprise : reliquats retirés à l’ouverture quand l’espace est la copie cohérente', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-rep1', s.noorToken);
    await b.call('workspace.close');
    const { dir, prep, retired } = dirNeighbors('B-rep1');
    // Reliquats d'un réalignement mort avant l'échange : préparation entamée + copie mise de côté restée.
    mkdirSync(prep, { recursive: true });
    writeFileSync(join(prep, 'fragment.txt'), 'x');
    mkdirSync(retired, { recursive: true });
    await b.call('workspace.open', { directory: dir });
    expect(existsSync(prep)).toBe(false);
    expect(existsSync(retired)).toBe(false);
    expect(b.requireSession().db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
  });

  it('reprise : échange interrompu entre les renommages — la copie mise de côté est remise en place', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-rep2', s.noorToken);
    const { dir, prep, retired } = dirNeighbors('B-rep2');
    // Signal de portée encore ouvert dans la copie servie : il survit à la reprise (le cycle suivant reprend).
    b.requireSession().db.run(`INSERT INTO sync_state (key, value) VALUES ('needs_realign', '1')`);
    await b.call('workspace.close');
    // Fenêtre entre « espace → .realign-ancien » et « .preparation-pos → espace » : processus mort ici.
    renameSync(dir, retired);
    mkdirSync(prep, { recursive: true });
    writeFileSync(join(prep, 'fragment.txt'), 'x');
    expect(existsSync(dir)).toBe(false);
    // Redémarrage du poste (nouvelle application sur les mêmes réglages) : le balayage des reliquats au démarrage
    // restaure la copie cohérente avant toute ouverture — l'espace rejoint est dans les récents.
    const b2 = app('B-rep2');
    await b2.call('workspace.open', { directory: dir });
    // L'ancienne copie (cohérente) est de nouveau l'espace ; la préparation interrompue est retirée.
    expect(existsSync(retired)).toBe(false);
    expect(existsSync(prep)).toBe(false);
    const db = b2.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(stateOf(b2, 'needs_realign')).toBe('1');
  });

  it('reprise : préparation complète seule promue — « à envoyer » passées « à appliquer au retour »', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-rep3', s.noorToken);
    const { dir, prep } = dirNeighbors('B-rep3');
    const copyId = stateOf(b, 'copy_id');
    const node = (await b.call('sync.node')).node!;
    await b.call('workspace.close');
    // Copie de préparation complète laissée par un arrêt entre la fin du report et l'échange : marque posée
    // (comme `reportStationData` en fin de geste), une opération encore « à envoyer ».
    cpSync(dir, prep, { recursive: true });
    const pdb = new SqliteDb(join(prep, 'workspace.sqlite'));
    pdb.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, updated_at) VALUES ('op-reprise', 'items.update', '{}', '[]', '{}', ?, 'Noor', ?, ?, ?, 'pending', NULL, 1, ?)`,
      s.noor.id,
      new Date().toISOString(),
      formatHlc(initialHlc(node)),
      node,
      new Date().toISOString(),
    );
    pdb.run(`INSERT INTO sync_state (key, value) VALUES (?, '7')`, REALIGN_PREPARED_KEY);
    pdb.close();
    rmSync(dir, { recursive: true });
    // Redémarrage du poste (nouvelle application sur les mêmes réglages) : la copie préparée complète, seule
    // restante, est promue à la place de l'espace par le balayage des reliquats au démarrage.
    const b2 = app('B-rep3');
    await b2.call('workspace.open', { directory: dir });
    // Promue à la place de l'espace : identifiant de copie conservé, marque consommée, opération marquée
    // « à appliquer au retour » (jamais sautée par la règle « connue » à sa remise du point).
    expect(stateOf(b2, 'copy_id')).toBe(copyId);
    expect(stateOf(b2, REALIGN_PREPARED_KEY)).toBeNull();
    const op = b2.requireSession().db.get<{ state: string; reason: string | null }>(`SELECT state, reason FROM sync_ops WHERE id = 'op-reprise'`);
    expect(op).toEqual({ state: 'pending', reason: 'at-return' });
    expect(b2.requireSession().db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
  });

  it('reprise : renommage de la copie complète bloqué — marque gardée, copie jamais retirée, promotion reprise', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-rep4', s.noorToken);
    const { dir, prep } = dirNeighbors('B-rep4');
    await b.call('workspace.close');
    // Copie préparée complète (marque posée) ; espace disparu entre le report et l'échange.
    cpSync(dir, prep, { recursive: true });
    // Base de la copie encore ouverte : le renommage du dossier est refusé sous Windows (handle ouvert dans
    // l'arbre). La copie complète garde sa marque et n'est jamais retirée comme « préparation incomplète »
    // (CTRL nº8, MC106-1 — la marque était consommée avant le renommage).
    const pdb = new SqliteDb(join(prep, 'workspace.sqlite'));
    pdb.run(`INSERT INTO sync_state (key, value) VALUES (?, '7')`, REALIGN_PREPARED_KEY);
    rmSync(dir, { recursive: true });
    // POSIX autorise ce renommage malgré le handle ouvert : injecter le refus du système, à la frontière FS.
    // Sous Windows, garder l’épreuve du verrou réel ; aucune exception attendue n’est supprimée.
    const realRename = nativeFs.renameSync;
    const renameFailure = process.platform === 'win32' ? null : vi.mocked(fs.renameSync).mockImplementation((from, to) => {
      if (String(from) === prep && String(to) === dir) throw Object.assign(new Error('Renommage bloqué (fixture POSIX)'), { code: 'EPERM' });
      return realRename(from, to);
    });
    try {
      expect(() => recoverRealignResidues(dir)).toThrow();
      expect(existsSync(prep)).toBe(true);
      expect(pdb.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, REALIGN_PREPARED_KEY)?.value).toBe('7');
    } finally {
      renameFailure?.mockImplementation(realRename);
      pdb.close();
    }
    // Verrou levé : la reprise suivante promeut la copie et consomme la marque dans la copie promue.
    expect(recoverRealignResidues(dir)).toBe('restored');
    expect(existsSync(prep)).toBe(false);
    const promoted = new SqliteDb(join(dir, 'workspace.sqlite'));
    expect(promoted.get(`SELECT 1 AS x FROM sync_state WHERE key = ?`, REALIGN_PREPARED_KEY)).toBeUndefined();
    promoted.close();
  });

  it('le point avance pendant l’échange : last_seq := n ne masque pas le signal ni les opérations suivantes', async () => {
    const s = await setup();
    // Relais : après avoir servi l'état réduit demandé par le réalignement (nœud annoncé — la jonction ne le
    // porte pas), il rend Beta à Noor au point : le point avance à n+1 pendant que la copie s'échange à n.
    const up = new URL(s.url);
    let advanced: Promise<unknown> | null = null;
    const relay = createServer((req, res) => {
      const realignFetch = (req.url ?? '').startsWith('/v1/snapshot') && typeof req.headers['x-pos-node'] === 'string';
      const u = httpRequest({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
        if (realignFetch && !advanced) {
          // L'état servi est figé (réponse terminée) : l'écriture au point prend seq n+1 pendant que la copie
          // s'échange encore à n côté poste (restauration, report, renommages, réouverture).
          advanced = new Promise<void>((done) => res.once('finish', done)).then(async () => {
            await s.a.call('access.assign', { accountId: s.noor.id, roleId: s.collab.id, scope: { kind: 'project', projectId: s.beta } });
            await s.a.call('sync.syncNow');
            return true;
          });
        }
      });
      req.pipe(u);
    });
    relays.push(relay);
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    const relayUrl = `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;
    const { b } = await joinPoste(s, 'B-avance', s.noorToken, relayUrl);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    const db = () => b.requireSession().db;
    // Noor perd Beta : le réalignement sert l'état à n ; pendant l'échange, Beta lui est rendue (n+1).
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; lastSeq: number | null };
    expect(res.realigned).toBe(true);
    expect(db().all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
    await advanced; // l'écriture du point est posée avant le cycle suivant
    // `last_seq := n` n'a rien masqué : le cycle suivant voit le nouveau signal de portée et réaligne à n′.
    const res2 = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res2.realigned).toBe(true);
    expect(db().all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    expect(db().get('SELECT 1 AS x FROM items WHERE id = ?', s.itemB)).toBeTruthy();
    expect(stateOf(b, 'needs_realign')).toBeNull();
    // Le signal précédent reste clos ; le nouveau est clos par le second réalignement — jamais écrasé.
    expect(JSON.parse(stateOf(b, 'scope_changed') ?? '{}')).toMatchObject({ resolvedAt: expect.any(String) });
  });

  it('concordance bornée : la copie réduite et le point concordent sur la portée servie — le plein tableau ne se réactive pas', async () => {
    const s = await setup();
    const { b } = await joinPoste(s, 'B-concord', s.noorToken);
    await b.call('access.selectAccount', { accountId: s.noor.id });
    await s.a.call('access.unassign', { id: s.assignBeta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const modules = [...BACKEND_MODULES, temoin()];
    const scope = JSON.parse(stateOf(b, 'served_scope')!) as { accountId: string; projects: string[] };
    const view = { accountId: scope.accountId, readableProjects: new Set(scope.projects) };
    // Bornée à la portée servie (mêmes lignes que l'état réduit) : aucune divergence — l'audit du réalignement
    // garantit déjà « rien hors portée » ; les lignes en portée sont identiques ici et au point.
    expect(differingTables(replicatedFingerprintsInScope(b.requireSession().db, modules, view), replicatedFingerprintsInScope(s.p.requireSession().db, modules, view))).toEqual([]);
    // Plein tableau : les lignes hors portée du point divergent — preuve qu'elle ne doit jouer qu'à
    // l'inscription d'origine (`last_seq === null`), jamais après un réalignement (last_seq posé ici).
    expect(stateOf(b, 'last_seq')).not.toBeNull();
    expect(differingTables(replicatedFingerprints(b.requireSession().db, modules), replicatedFingerprints(s.p.requireSession().db, modules)).length).toBeGreaterThan(0);
  });
});

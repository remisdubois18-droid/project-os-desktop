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
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, initialHlc, POS_REDUCED_HEADER } from '../../src/core/sync';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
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
          `),
      },
    ],
    replication: {
      replicatedTables: ['temoin_prefs', 'temoin_cibles', 'temoin_joint', 'temoin_fichiers'],
      stationTables: ['temoin_poste', 'temoin_station_fichiers'],
      stationFileDirs: ['temoin-station'],
      stationEventKinds: ['temoin_evenement'],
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
  op: { id?: string; method?: string; params?: unknown; createdIds?: string[]; baseRevs?: Record<string, number>; accountId: string; accountName: string; node: string; reason?: string | null; hlc?: string },
): string {
  const id = op.id ?? newId();
  b.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 1, ?)`,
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
});

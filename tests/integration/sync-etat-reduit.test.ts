/**
 * État initial **réduit** à la portée du compte (R-48, ADR-K11 v4 §B.1 ; lot L1 de K) :
 * - `GET /v1/snapshot?reduced=1` : archive servie réduite aux projets lus par le compte du jeton — lignes des tables
 *   à portée `project`/`link`/`account` hors de sa vue retirées de la copie (jamais du point), numéros d'historique
 *   retirés relevés par plages (`sync_station_event_ranges`, contexte `scope`, projet, sans contenu), clés étrangères
 *   cohérentes, données propres au poste retirées (contexte `initial-state`) ; sans le paramètre : état complet
 *   (comportement antérieur, inchangé) ;
 * - `reduceToScope` : portées `account` (valeur d'un autre compte ou « aucun compte »), « origine seule » (jonction
 *   absente ou nulle), fichiers gérés (`pathColumn`) et contenus du magasin reprunés après retrait des lignes.
 * Le tirage par compte (`pull` filtré à la portée du jeton, `sync-pull-filtre.test.ts`) est fait depuis la suite de
 * L1 ; le réalignement réduit est livré (`src/backend/modules/sync/realign.ts`, lot L2-c : `served_scope`,
 * `scope_changed` clos, `needs_realign` retiré à l'échange) ; `sync.join` demande
 * l'état réduit au point et l'applique (bloc couvert par `sync-join-reduit.test.ts`).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { linkEndCharge } from '../../src/backend/modules/sync/link-ends';
import { reduceToScope } from '../../src/backend/modules/sync/reduced';
import { retiredStationEventRanges } from '../../src/backend/modules/sync/station';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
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

function app(name: string, modules: BackendModule[] = [...BACKEND_MODULES]): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules });
}

async function http(url: string, method: string, path: string, token: string, body?: unknown) {
  return fetch(`${url}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

/** Espace d'équipe à deux projets, Lou lectrice d'Alpha seulement ; point démarré sur son archive. */
async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const itemA = (await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Objet Alpha' })).id;
  const itemB = (await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta' })).id;
  // Seul lien inter-projets réel (ADR-K11 §D, T1) : extrémité cible dans Beta, hors de la vue de Lou.
  await a.call('links.create', { projectId: alpha, fromId: itemA, toId: itemB, kind: 'depends_on' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'));
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  const token = (accountId: string) => http(url, 'POST', '/v1/tokens', BOOT, { accountId }).then((r) => r.json() as Promise<{ token: string }>);
  const louToken = (await token(lou.id)).token;
  const camilleToken = (await token(camille.id)).token;
  return { a, p, url, alpha, beta, itemA, itemB, camille, lou, louToken, camilleToken };
}

/** Archive servie restaurée dans un dossier neuf (contrôles de `backup.restore`), puis lue directement. */
async function restoreServed(a: BackendApp, res: Response, name: string): Promise<SqliteDb> {
  expect(res.status).toBe(200);
  const file = join(root, `${name}.zip`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const copy = join(root, 'espaces', name);
  await a.call('backup.restore', { path: file, directory: copy });
  return new SqliteDb(join(copy, 'workspace.sqlite'));
}

describe('R-48 lot L1 : état initial réduit à la portée du compte', () => {
  it('GET /v1/snapshot?reduced=1 : copie réduite aux projets lus ; défaut : état complet ; administrateur : tout', async () => {
    const s = await setup();

    // Lou lit Alpha seulement : Beta, ses objets, ses événements et le lien vers lui sont absents de la copie servie.
    const reduced = await restoreServed(s.a, await http(s.url, 'GET', '/v1/snapshot?reduced=1', s.louToken), 'copie-reduite');
    try {
      expect(reduced.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id)).toEqual([s.alpha]);
      expect(reduced.all<{ id: string }>('SELECT id FROM items ORDER BY id').map((r) => r.id)).toEqual([s.itemA]);
      // Lien `depends_on` Alpha → Beta : remis **avec** son extrémité de remplacement (lot L5-2, « remis avec
      // extrémité » — T1 dépassé pour ce cas) ; la charge D8 désigne l'objet réel, jamais le projet.
      const link = reduced.get<{ id: string; project_id: string; to_id: string }>('SELECT id, project_id, to_id FROM links')!;
      expect(link).toMatchObject({ project_id: s.alpha, to_id: s.itemB });
      const ends = reduced.all<{ link_id: string; item_id: string; project_id: string; title: string | null; category: string | null; deleted: number | null; computed_at: string | null }>(
        'SELECT link_id, item_id, project_id, title, category, deleted, computed_at FROM link_ends',
      );
      expect(ends).toHaveLength(1);
      expect(ends[0]).toMatchObject({ link_id: link.id, item_id: s.itemB, project_id: s.beta, title: 'Objet Beta', deleted: 0 });
      expect(ends[0]!.computed_at).toBeTruthy();
      expect(reduced.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', s.beta)!.n).toBe(0);
      expect(reduced.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', s.alpha)!.n).toBeGreaterThan(0);
      // Plages de numéros retirés, contexte `scope`, projet Beta (sans contenu) — lues par le contrôle d'intégrité.
      const scope = retiredStationEventRanges(reduced).filter((r) => r.context === 'scope');
      expect(new Set(scope.map((r) => r.projectId))).toEqual(new Set([s.beta]));
      expect(scope.reduce((n, r) => n + r.count, 0)).toBeGreaterThan(0);
      // Données propres au poste du point retirées à la préparation (contexte `initial-state`).
      expect(reduced.get<{ n: number }>('SELECT COUNT(*) AS n FROM access_local_choices')!.n).toBe(0);
      // Portée espace : comptes et droits gardés entiers (décisions de lecture identiques sur le poste).
      expect(reduced.get<{ n: number }>('SELECT COUNT(*) AS n FROM access_accounts')!.n).toBe(2);
      expect(reduced.all('PRAGMA foreign_key_check')).toEqual([]);
    } finally {
      reduced.close();
    }

    // Sans le paramètre : la réduction est déduite de la portée réelle du compte (audit 2026-10-09 — avant, un
    // compte restreint recevait l'archive complète). Lou : réduit comme `?reduced=1` ; Camille (tout lit) : complet.
    const louSansParam = await restoreServed(s.a, await http(s.url, 'GET', '/v1/snapshot', s.louToken), 'copie-lou-sans-param');
    try {
      expect(louSansParam.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id)).toEqual([s.alpha]);
      expect(louSansParam.all<{ id: string }>('SELECT id FROM items ORDER BY id').map((r) => r.id)).toEqual([s.itemA]);
      expect(louSansParam.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', s.beta)!.n).toBe(0);
      expect(louSansParam.all('PRAGMA foreign_key_check')).toEqual([]);
    } finally {
      louSansParam.close();
    }
    const full = await restoreServed(s.a, await http(s.url, 'GET', '/v1/snapshot', s.camilleToken), 'copie-complete');
    try {
      expect(full.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
    } finally {
      full.close();
    }

    // Camille lit les deux projets : son état réduit contient les deux.
    const admin = await restoreServed(s.a, await http(s.url, 'GET', '/v1/snapshot?reduced=1', s.camilleToken), 'copie-admin');
    try {
      expect(admin.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id).sort()).toEqual([s.alpha, s.beta].sort());
      expect(admin.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(1);
    } finally {
      admin.close();
    }
  });

  it('reduceToScope : portée compte, « origine seule », fichiers gérés et contenus reprunés', async () => {
    // Module témoin : portées `account` (préférences), `project` avec et sans jonction, fichiers gérés (C5).
    const temoin = (): BackendModule => ({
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
    });
    env = testEnv();
    root = env.root;
    const modules = [...BACKEND_MODULES, temoin()];
    const a = app('Camille', modules);
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
    await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const files = join(root, 'espaces', 'A', 'files');
    mkdirSync(join(files, '.contents'), { recursive: true });
    writeFileSync(join(files, 'doc-alpha.txt'), 'alpha');
    writeFileSync(join(files, 'doc-beta.txt'), 'beta');
    const shaA = 'a'.repeat(64);
    const shaB = 'b'.repeat(64);
    writeFileSync(join(files, '.contents', shaA), 'contenu alpha');
    writeFileSync(join(files, '.contents', shaB), 'contenu beta');
    const db = a.requireSession().db;
    db.run(`INSERT INTO temoin_prefs (id, account_id, data) VALUES ('p-lou', ?, 'l'), ('p-camille', ?, 'c'), ('p-locale', 'local', 'x')`, lou.id, camille.id);
    db.run(`INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', ?), ('c-b', ?)`, alpha, beta);
    db.run(`INSERT INTO temoin_joint (id, cible_id) VALUES ('j-a', 'c-a'), ('j-b', 'c-b'), ('j-orpheline', 'absente')`);
    db.run(
      `INSERT INTO temoin_fichiers (id, project_id, path, sha256, size) VALUES ('f-a', ?, 'files/doc-alpha.txt', ?, 5), ('f-b', ?, 'files/doc-beta.txt', ?, 4)`,
      alpha,
      shaA,
      beta,
      shaB,
    );
    const archive = join(root, 'etat.zip');
    await a.call('backup.create', { destination: archive });
    const copy = join(root, 'espaces', 'copie');
    await a.call('backup.restore', { path: archive, directory: copy });

    // Fournisseur d'extrémité du point : la session de l'espace complet (aucun lien dans cet espace — jamais
    // sollicité ici ; couvert par link-ends-remise.test.ts).
    const removal = await reduceToScope(copy, modules, { accountId: lou.id, readableProjects: new Set([alpha]) }, (itemId) => linkEndCharge(a.requireSession(), itemId));

    const out = new SqliteDb(join(copy, 'workspace.sqlite'));
    try {
      expect(out.all<{ id: string }>('SELECT id FROM temoin_prefs ORDER BY id').map((r) => r.id)).toEqual(['p-lou']);
      expect(out.all<{ id: string }>('SELECT id FROM temoin_cibles ORDER BY id').map((r) => r.id)).toEqual(['c-a']);
      expect(out.all<{ id: string }>('SELECT id FROM temoin_joint ORDER BY id').map((r) => r.id)).toEqual(['j-a']);
      expect(out.all<{ id: string }>('SELECT id FROM temoin_fichiers ORDER BY id').map((r) => r.id)).toEqual(['f-a']);
      expect(out.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', beta)!.n).toBe(0);
      expect(out.all('PRAGMA foreign_key_check')).toEqual([]);
    } finally {
      out.close();
    }
    expect(removal.originOnly).toEqual([{ table: 'temoin_joint', rowId: 'j-orpheline' }]);
    expect(removal.noAccount).toBe(1);
    expect(new Set(removal.eventRanges.map((r) => r.projectId))).toEqual(new Set([beta]));
    // Fichier du projet hors portée retiré de la copie, contenu du magasin repruné ; les deux gardés pour Alpha.
    expect(existsSync(join(copy, 'files', 'doc-alpha.txt'))).toBe(true);
    expect(existsSync(join(copy, 'files', 'doc-beta.txt'))).toBe(false);
    expect(existsSync(join(copy, 'files', '.contents', shaA))).toBe(true);
    expect(existsSync(join(copy, 'files', '.contents', shaB))).toBe(false);
    expect(removal.files).toBe(1);
    expect(removal.contents).toBe(1);
  });
});

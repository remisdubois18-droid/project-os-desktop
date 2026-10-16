/**
 * État réduit du point : retrait du dossier de travail (audit lecture seule B3, `PointAuthority.snapshot`).
 *
 * Établi par lecture des sources, non exécuté sous Windows : le point est lancé par le binaire d'Electron
 * (`ELECTRON_RUN_AS_NODE=1`, `point-admin/process.ts`), dont `rmSync` passe par `std::filesystem::remove_all` de libc++ et
 * refuse en EPERM un fichier à l'attribut lecture seule. Or `workDir/espace` est une restauration complète de l'espace du
 * point, ses contenus du magasin en 0o400 (`backup/archive.ts`). Le `finally rmSync(workDir)` levait : l'état réduit,
 * pourtant fabriqué, était jeté (jonction d'un compte à portée partielle et réalignement impossibles) et une copie des
 * données de l'équipe restait dans le temporaire du point. `node` (STL de Microsoft) supprime ces fichiers : les essais
 * lancés sous `node` ne le voyaient pas.
 *
 * Panne injectée à la frontière du système de fichiers (aucun NTFS sous Linux), sur le modèle de
 * `tests/unit/documents-xlsb-cleanup.test.ts` :
 * - `libcxx` imite ce `rmSync` : refus EPERM tant que la cible (sous `pos-point-etat-`) contient un fichier sans droit
 *   d'écriture ;
 * - `rmRefused` : `fs.promises.rm` refuse aussi (retrait impossible), pour éprouver la consignation.
 * Scénario choisi pour ne toucher que B3 : contenu du magasin dans le projet lu par Lou seulement, rien à retirer de la
 * copie de préparation (B2, `station.ts`, autre chantier, n'est pas appelé).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fault = vi.hoisted(() => ({ libcxx: 0, rmRefused: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const readOnlyInside = (path: string): boolean => {
    try {
      if (real.statSync(path).isFile()) return (real.statSync(path).mode & 0o200) === 0;
      return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => (real.statSync(`${path}/${name}`).mode & 0o200) === 0);
    } catch {
      return false;
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    if (fault.libcxx && /pos-point-etat-/.test(text) && readOnlyInside(text)) {
      fault.libcxx++;
      throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm' });
    }
    return real.rmSync(path, options);
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    const text = String(path);
    if (fault.rmRefused && /pos-point-etat-/.test(text)) {
      fault.rmRefused++;
      throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${text}'`), { code: 'EPERM', syscall: 'unlink' });
    }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

/**
 * Ordre de l'état réduit (relecture du chantier retraits-async, 2026-10-16) : le retrait des données propres au poste
 * (`removeStationData`, désormais asynchrone) doit être terminé avant la réduction à la portée — un `await` oublié
 * n'était remarqué par aucun essai (le compilateur ne le signale pas). Enveloppes transparentes hors de `order.on`.
 */
const order = vi.hoisted(() => ({ on: false, stationDone: false, reducedSawDone: [] as boolean[] }));
vi.mock('../../src/backend/modules/sync/station', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/modules/sync/station')>();
  return {
    ...real,
    removeStationData: async (...args: Parameters<typeof real.removeStationData>) => {
      if (!order.on) return real.removeStationData(...args);
      order.stationDone = false;
      await new Promise((r) => setTimeout(r, 50));
      const value = await real.removeStationData(...args);
      order.stationDone = true;
      return value;
    },
  };
});
vi.mock('../../src/backend/modules/sync/reduced', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/modules/sync/reduced')>();
  return {
    ...real,
    reduceToScope: (...args: Parameters<typeof real.reduceToScope>) => {
      if (order.on) order.reducedSawDone.push(order.stationDone);
      return real.reduceToScope(...args);
    },
  };
});

import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { POS_REDUCED_HEADER } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SHA_ALPHA = 'a'.repeat(64);
let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
/** Dossiers de travail du point déjà présents avant l'essai (autres fichiers d'essai en parallèle) : ignorés. */
let before = new Set<string>();
const workDirs = () => readdirSync(tmpdir()).filter((name) => name.startsWith('pos-point-etat-') && !before.has(name));

beforeEach(() => {
  Object.assign(fault, { libcxx: 0, rmRefused: 0 });
  Object.assign(order, { on: false, stationDone: false, reducedSawDone: [] });
  before = new Set(readdirSync(tmpdir()).filter((name) => name.startsWith('pos-point-etat-')));
});
afterEach(async () => {
  Object.assign(fault, { libcxx: 0, rmRefused: 0 });
  vi.restoreAllMocks();
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  const { rmSync } = await vi.importActual<typeof import('node:fs')>('node:fs');
  for (const name of workDirs()) rmSync(join(tmpdir(), name), { recursive: true, force: true });
  env.cleanup();
});

/** Module témoin : fichiers gérés (C5) d'un projet, contenu désigné dans le magasin de l'espace. */
function temoin(): BackendModule {
  return {
    id: 'temoin',
    migrations: [
      {
        id: 'temoin.0001_fichiers',
        description: 'fichiers gérés de test',
        up: (db) => db.exec(`CREATE TABLE temoin_fichiers (id TEXT PRIMARY KEY, project_id TEXT, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);`),
      },
    ],
    replication: {
      replicatedTables: ['temoin_fichiers'],
      managedFiles: [{ table: 'temoin_fichiers', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
    },
    tableScopes: { temoin_fichiers: { kind: 'project', project: { column: 'project_id' } } },
  };
}

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: [...BACKEND_MODULES, temoin()] });
}

/** Espace d'équipe à deux projets ; Lou lit Alpha seulement ; un contenu au magasin (Alpha) ; point démarré. */
async function setup() {
  env = testEnv();
  const a = app('Camille');
  const dirA = join(env.root, 'espaces', 'A');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Objet Alpha' });
  await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta' });
  await a.call('access.enableTeam', { confirm: true });
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const files = join(dirA, 'files');
  mkdirSync(join(files, '.contents'), { recursive: true });
  writeFileSync(join(files, 'doc-alpha.txt'), 'alpha');
  writeFileSync(join(files, '.contents', SHA_ALPHA), 'contenu alpha');
  a.requireSession().db.run(`INSERT INTO temoin_fichiers (id, project_id, path, sha256, size) VALUES ('f-a', ?, 'files/doc-alpha.txt', ?, 5)`, alpha, SHA_ALPHA);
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
  const louToken = ((await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId: lou.id }) })).json()) as { token: string }).token;
  return { a, p, url, alpha, beta, lou, louToken };
}

describe('état réduit du point : dossier de travail retiré sans rmSync (audit B3)', () => {
  it('rmSync du point sous Windows imité (contenus restaurés en lecture seule) : état réduit servi, jonction de Lou réussie, rien ne reste', async () => {
    const s = await setup();
    fault.libcxx = 1;
    const b = app('B');
    const dir = join(env.root, 'espaces', 'B');
    // Avant la correction : `finally rmSync(workDir)` levait EPERM — état réduit jeté, 500, repli sans `reduced` (même
    // chemin pour un compte à portée partielle), jonction impossible.
    const joined = await b.call('sync.join', { url: s.url, profile: 'poste', token: s.louToken, directory: dir });
    expect(joined.node).not.toBe('');
    const db = b.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
    expect(existsSync(join(dir, 'files', '.contents', SHA_ALPHA))).toBe(true);
    expect(db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`)?.value).toContain('"reduced":true');
    // Demande directe : même état réduit, en-tête posé.
    const direct = await fetch(`${s.url}/v1/snapshot?reduced=1`, { headers: { authorization: `Bearer ${s.louToken}` } });
    expect(direct.status).toBe(200);
    expect(direct.headers.get(POS_REDUCED_HEADER)).toBe('1');
    await direct.arrayBuffer();
    // Aucun refus de l'imitation rencontré (compteur inchangé) : plus aucun `rmSync` sur le dossier de travail.
    expect(fault.libcxx).toBe(1);
    // Aucune copie des données de l'équipe laissée dans le temporaire du point.
    expect(workDirs()).toEqual([]);
  }, 120_000);

  it('ordre : les données propres au poste sont retirées de la copie de travail avant la réduction à la portée', async () => {
    const s = await setup();
    order.on = true;
    const res = await fetch(`${s.url}/v1/snapshot?reduced=1`, { headers: { authorization: `Bearer ${s.louToken}` } });
    expect(res.status).toBe(200);
    expect(res.headers.get(POS_REDUCED_HEADER)).toBe('1');
    await res.arrayBuffer();
    order.on = false;
    expect(order.reducedSawDone).toEqual([true]);
  }, 120_000);

  it('retrait impossible (refus persistant) : l’état réduit est servi quand même, l’échec est consigné avec le dossier nommé', async () => {
    const s = await setup();
    Object.assign(fault, { libcxx: 1, rmRefused: 1 });
    const errors = vi.spyOn(console, 'error');
    const res = await fetch(`${s.url}/v1/snapshot?reduced=1`, { headers: { authorization: `Bearer ${s.louToken}` } });
    expect(res.status).toBe(200);
    expect(res.headers.get(POS_REDUCED_HEADER)).toBe('1');
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0);
    const left = workDirs();
    expect(left).toHaveLength(1);
    const notes = errors.mock.calls.map((c) => String(c[0])).filter((m) => m.startsWith('[point] Dossier de travail de l’état réduit non retiré'));
    expect(notes).toEqual([`[point] Dossier de travail de l’état réduit non retiré (EPERM) : ${join(tmpdir(), left[0]!)} — il contient une copie des données de l’équipe ; supprimez-le.`]);
    expect(fault.rmRefused).toBeGreaterThan(1);
  }, 120_000);
});

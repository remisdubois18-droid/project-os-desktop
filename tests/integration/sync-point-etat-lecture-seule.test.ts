/**
 * État réduit du point (audit lecture seule B3, `PointAuthority.snapshot`) sur de **vrais** fichiers en lecture seule,
 * sans panne injectée : la copie de préparation `pos-point-etat-*` (restauration complète de l'espace du point) porte ses
 * contenus du magasin en 0o400, soit l'attribut lecture seule sous Windows.
 *
 * Fait pour le rejeu de la recette Windows sous le Node d'Electron (étape « Read-only removals under Electron's Node ») :
 * en production, le point est lancé par le binaire d'Electron en mode Node (`point-admin/process.ts`), dont `rmSync`
 * (libc++) refuse ces fichiers ; `node` (STL de Microsoft) et Linux les suppriment. Ici, l'autorité du point tourne dans le
 * processus de l'essai, donc sous le même Node. Sous `node` ou sous Linux, ces essais passent avant comme après la
 * correction (`2b12a76f`, vérifié sous Linux) ; sous le Node d'Electron de Windows, le `finally rmSync(workDir)` d'avant
 * levait EPERM : état réduit jeté (HTTP 500), jonction d'un compte à portée partielle impossible, copie des données de
 * l'équipe laissée dans le temporaire du point. Imitation de ce `rmSync` : `tests/integration/sync-point-etat-retrait.test.ts`.
 *
 * Seule enveloppe de `node:fs` : une **observation** du retrait du dossier de travail (`rmSync` ou `fs.promises.rm`,
 * appel transmis tel quel), qui relève les fichiers sans droit d'écriture présents à cet instant. Elle prouve que le
 * dossier retiré contenait bien des fichiers en lecture seule (sans quoi « rien ne reste » ne prouverait rien).
 * Scénario de `sync-point-etat-retrait` : contenu du magasin dans le projet lu par Lou seulement.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

/** Retraits du dossier de travail observés : chemin, fonction, fichiers sans droit d'écriture (chemins relatifs, `/`). */
const observed = vi.hoisted(() => ({ removals: [] as { path: string; via: 'rmSync' | 'rm'; readOnly: string[] }[] }));
/** Relève, sans rien changer, les fichiers sans droit d'écriture d'un dossier de travail du point au moment de son retrait. */
const observer = vi.hoisted(() => (real: Pick<typeof import('node:fs'), 'lstatSync' | 'readdirSync'>, via: 'rmSync' | 'rm') => (path: unknown): void => {
  const text = String(path);
  if (!/pos-point-etat-[^\\/]*$/.test(text)) return;
  let readOnly: string[] = [];
  try {
    readOnly = (real.readdirSync(text, { recursive: true }) as string[]).filter((name) => (real.lstatSync(`${text}/${name}`).mode & 0o200) === 0).map((name) => name.replaceAll('\\', '/'));
  } catch {
    /* dossier absent (déjà retiré) : rien à relever ; l'appel est transmis tel quel */
  }
  observed.removals.push({ path: text, via, readOnly });
});
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const observe = observer(real, 'rmSync');
  const rmSync: typeof real.rmSync = (path, options) => {
    observe(path);
    return real.rmSync(path, options);
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const observe = observer(await vi.importActual<typeof import('node:fs')>('node:fs'), 'rm');
  const rm: typeof real.rm = async (path, options) => {
    observe(path);
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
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
import { removeTreeSync } from '../../src/backend/util/files';
import { POS_REDUCED_HEADER } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SHA_ALPHA = 'a'.repeat(64);
/** Contenu du magasin restauré dans la copie de préparation (0o400), relatif au dossier de travail. */
const RESTORED_CONTENT = `espace/files/.contents/${SHA_ALPHA}`;
let env: TestEnv;
let server: Server | null = null;
let errors: MockInstance<typeof console.error>;
const authorities: PointAuthority[] = [];
/** Dossiers de travail du point déjà présents avant l'essai : ignorés. */
let before = new Set<string>();
const workDirs = () => readdirSync(tmpdir()).filter((name) => name.startsWith('pos-point-etat-') && !before.has(name));
const notRemoved = () => errors.mock.calls.map((c) => String(c[0])).filter((m) => m.startsWith('[point] Dossier de travail de l’état réduit non retiré'));
/** Retraits observés d'un dossier de travail qui contenait la copie restaurée en lecture seule. */
const readOnlyRemovals = () => observed.removals.filter((r) => r.readOnly.includes(RESTORED_CONTENT));

beforeEach(() => {
  observed.removals.length = 0;
  before = new Set(readdirSync(tmpdir()).filter((name) => name.startsWith('pos-point-etat-')));
  errors = vi.spyOn(console, 'error');
});
afterEach(async () => {
  vi.restoreAllMocks();
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  // Pas de rmSync : sous le Node d'Electron (Windows), il refuserait un dossier resté (contenus en lecture seule).
  for (const name of workDirs()) removeTreeSync(join(tmpdir(), name));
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
  return { url, alpha, louToken };
}

describe('état réduit du point : dossier de travail à contenus réellement en lecture seule (audit B3)', () => {
  it('jonction de Lou (portée partielle) : état réduit servi, dossier de travail retiré alors qu’il contenait la copie restaurée en lecture seule, rien ne reste', async () => {
    const s = await setup();
    const b = app('B');
    const dir = join(env.root, 'espaces', 'B');
    const joined = await b.call('sync.join', { url: s.url, profile: 'poste', token: s.louToken, directory: dir });
    expect(joined.node).not.toBe('');
    const db = b.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
    expect(existsSync(join(dir, 'files', '.contents', SHA_ALPHA))).toBe(true);
    expect(db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`)?.value).toContain('"reduced":true');
    // Non-vacuité : le dossier retiré contenait bien le contenu restauré sans droit d'écriture (0o400 ; 0o444 rapporté
    // sous Windows pour l'attribut lecture seule).
    expect(readOnlyRemovals().length, JSON.stringify(observed.removals)).toBeGreaterThanOrEqual(1);
    expect(workDirs()).toEqual([]);
    expect(notRemoved()).toEqual([]);
  }, 120_000);

  it('deux demandes directes successives de l’état réduit : chacune servie, chaque dossier de travail retiré, aucune trace d’échec', async () => {
    const s = await setup();
    for (let i = 0; i < 2; i++) {
      const res = await fetch(`${s.url}/v1/snapshot?reduced=1`, { headers: { authorization: `Bearer ${s.louToken}` } });
      expect(res.status).toBe(200);
      expect(res.headers.get(POS_REDUCED_HEADER)).toBe('1');
      expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0);
      expect(workDirs()).toEqual([]);
    }
    expect(new Set(readOnlyRemovals().map((r) => r.path)).size).toBe(2);
    expect(notRemoved()).toEqual([]);
  }, 120_000);
});

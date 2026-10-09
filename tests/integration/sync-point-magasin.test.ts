/**
 * Revue MC36-KP-2, KP-3 : démarrage du point face à son magasin des contenus.
 * - processus réel (`main.ts`) : magasin d'une version plus récente → sortie 2 avec le message exact (jamais « Espace du
 *   point illisible ») ; fichier inchangé ;
 * - magasin plus récent en mode WAL (revue MC38-K36-8) : refusé sans ouverture en écriture, mode du journal inchangé ;
 * - magasin verrouillé ou illisible (revue MC38-K36-4) : message exact, jamais « Espace du point illisible » ;
 * - erreur du balayage au démarrage (déclaration dont la table manque) : consignée, le point démarre et sert.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { CONTENT_STORE_VERSION, ContentStore } from '../../src/backend/sync-server/contents';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

async function archiveOf(modules?: BackendModule[]) {
  env = testEnv();
  const a = env.makeApp({ settingsDir: join(env.root, 'reglages-A'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore(), ...(modules ? { modules } : {}) });
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('access.enableTeam', { confirm: true });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  return archive;
}

function run(script: string, data: string, archive: string): Promise<{ code: number | null; out: string; kill: () => void }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script], { env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: BOOT, POS_SYNC_DATA: data, POS_SYNC_ARCHIVE: archive }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const on = (d: Buffer) => {
      out += String(d);
      if (/LISTENING \d+/.test(out)) done({ code: null, out, kill: () => child.kill('SIGKILL') });
    };
    child.stdout!.on('data', on);
    child.stderr!.on('data', on);
    child.on('exit', (code) => done({ code, out, kill: () => undefined }));
  });
}

describe('MC36-KP-2 : magasin des contenus au démarrage du point', () => {
  it('processus réel : magasin plus récent → sortie 2, message exact, fichier inchangé', async () => {
    const archive = await archiveOf();
    const { buildSync } = await import('esbuild');
    const script = join(env.root, 'point.cjs');
    buildSync({ entryPoints: [join(process.cwd(), 'src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
    const data = join(env.root, 'point');
    const first = await run(script, data, archive);
    expect(first.code).toBeNull();
    first.kill();
    await new Promise((r) => setTimeout(r, 200));
    const file = join(data, 'contenus-du-point.sqlite');
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA user_version = ${CONTENT_STORE_VERSION + 1}`);
    db.close();
    const before = readFileSync(file);
    const second = await run(script, data, archive);
    expect(second.code).toBe(2);
    expect(second.out).toMatch(/Magasin des contenus du point d’une version plus récente \(3, attendue 2 au plus\) : point arrêté, rien n’est modifié/);
    expect(second.out).not.toMatch(/Espace du point illisible/);
    expect(readFileSync(file).equals(before)).toBe(true);
  }, 60_000);

  it('MC38-K36-8 : magasin plus récent en mode WAL : refusé, mode du journal et fichier inchangés', () => {
    env = testEnv();
    const data = join(env.root, 'point');
    mkdirSync(data, { recursive: true });
    const file = join(data, 'contenus-du-point.sqlite');
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA journal_mode = WAL; CREATE TABLE contents (x); PRAGMA user_version = ${CONTENT_STORE_VERSION + 1}`);
    db.close();
    const before = readFileSync(file);
    // Octets 18 et 19 de l'en-tête : 2 = WAL (1 = journal ordinaire).
    expect([before[18], before[19]]).toEqual([2, 2]);
    expect(() => new ContentStore(data)).toThrow(/Magasin des contenus du point d’une version plus récente \(3, attendue 2 au plus\)/);
    expect(readFileSync(file).equals(before)).toBe(true);
    const check = new DatabaseSync(file, { readOnly: true });
    expect((check.prepare('PRAGMA journal_mode').get() as { journal_mode: string }).journal_mode).toBe('wal');
    check.close();
  });

  it('MC38-K36-4 : magasin illisible ou verrouillé par une autre connexion : message exact, fichier inchangé', () => {
    env = testEnv();
    const data = join(env.root, 'point');
    mkdirSync(data, { recursive: true });
    const file = join(data, 'contenus-du-point.sqlite');
    writeFileSync(file, 'ceci n’est pas un magasin '.repeat(40));
    const garbage = readFileSync(file);
    expect(() => new ContentStore(data)).toThrow(/Magasin des contenus du point verrouillé ou illisible \(.*contenus-du-point\.sqlite : .*\) : point arrêté, rien n’est modifié/);
    expect(readFileSync(file).equals(garbage)).toBe(true);
    writeFileSync(file, '');
    new ContentStore(data).close();
    const holder = new DatabaseSync(file);
    holder.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE');
    try {
      expect(() => new ContentStore(data)).toThrow(/Magasin des contenus du point verrouillé ou illisible \(.*locked.*\)/);
    } finally {
      holder.exec('ROLLBACK');
      holder.close();
    }
    new ContentStore(data).close();
    // Lisible mais verrouillé en écriture (version 0 lue, tables à créer) : même message, à l'ouverture en écriture.
    writeFileSync(file, '');
    const writer = new DatabaseSync(file);
    writer.exec('CREATE TABLE autre (a); BEGIN IMMEDIATE; INSERT INTO autre VALUES (1)');
    try {
      expect(() => new ContentStore(data)).toThrow(/Magasin des contenus du point verrouillé ou illisible \(.*locked.*\)/);
    } finally {
      writer.exec('ROLLBACK');
      writer.close();
    }
  }, 30_000);

  it('lot transport-flux : nouvelle installation = version 2, table sans `data`, dossier des octets créé ; dédoublonné et effacé', () => {
    env = testEnv();
    const data = join(env.root, 'point');
    mkdirSync(data, { recursive: true });
    const store = new ContentStore(data);
    try {
      const file = join(data, 'contenus-du-point.sqlite');
      const check = new DatabaseSync(file, { readOnly: true });
      try {
        expect((check.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(2);
        expect((check.prepare('PRAGMA table_info(contents)').all() as { name: string }[]).some((c) => c.name === 'data')).toBe(false);
      } finally {
        check.close();
      }
      const dir = join(data, 'contenus-du-point');
      expect(existsSync(dir)).toBe(true);
      // Hors de l'espace du point : frère de `espace`, jamais dedans.
      expect(dir.startsWith(join(data, 'espace'))).toBe(false);

      // Dédoublonné entre projets : deux lignes, un seul fichier ; le dernier couple retiré efface le fichier.
      const bytes = new TextEncoder().encode('contenu dédoublonné');
      const sha = ContentStore.digest(bytes);
      store.put(sha, 'p1', 'camille', bytes);
      store.put(sha, 'p2', 'camille', bytes);
      expect(readdirSync(dir)).toEqual([sha]);
      expect(store.get(sha, 'p1')).toMatchObject({ size: bytes.length });
      expect(readFileSync(store.get(sha, 'p2')!.file).equals(Buffer.from(bytes))).toBe(true);
      expect(store.remove(sha, 'p1')).toBe(true);
      expect(existsSync(join(dir, sha))).toBe(true); // encore référencé par p2
      expect(store.remove(sha, 'p2')).toBe(true);
      expect(existsSync(join(dir, sha))).toBe(false); // réécrit de zéros puis supprimé
    } finally {
      store.close();
    }
  });

  it('lot transport-flux : migration réelle 1 → 2 — octets servis à l’identique, table reconstruite sans `data`', () => {
    env = testEnv();
    const data = join(env.root, 'point');
    mkdirSync(data, { recursive: true });
    const file = join(data, 'contenus-du-point.sqlite');
    const b1 = new TextEncoder().encode('contenu un');
    const b2 = Buffer.alloc(3 * 1024 * 1024, 0x42); // ~3 Mio : au-delà d'un seul tampon
    const s1 = ContentStore.digest(b1);
    const s2 = ContentStore.digest(b2);
    // Vrai magasin v1 : BLOBs dans la table, `user_version = 1`.
    const v1 = new DatabaseSync(file);
    v1.exec(`
      CREATE TABLE contents (sha256 TEXT NOT NULL, project_id TEXT NOT NULL, size INTEGER NOT NULL, account_id TEXT NOT NULL, uploaded_at TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY (sha256, project_id));
      CREATE TABLE deliveries (id INTEGER PRIMARY KEY AUTOINCREMENT, sha256 TEXT NOT NULL, project_id TEXT NOT NULL, account_id TEXT NOT NULL, delivered_at TEXT NOT NULL);
      PRAGMA user_version = 1;
    `);
    v1.prepare('INSERT INTO contents VALUES (?, ?, ?, ?, ?, ?)').run(s1, 'alpha', b1.length, 'camille', '2026-10-01T00:00:00Z', b1);
    v1.prepare('INSERT INTO contents VALUES (?, ?, ?, ?, ?, ?)').run(s2, 'alpha', b2.length, 'camille', '2026-10-01T00:00:00Z', b2);
    v1.prepare('INSERT INTO contents VALUES (?, ?, ?, ?, ?, ?)').run(s2, 'beta', b2.length, 'lou', '2026-10-01T01:00:00Z', b2);
    v1.prepare('INSERT INTO deliveries (sha256, project_id, account_id, delivered_at) VALUES (?, ?, ?, ?)').run(s1, 'alpha', 'bob', '2026-10-02T00:00:00Z');
    v1.close();

    const store = new ContentStore(data);
    try {
      const check = new DatabaseSync(file, { readOnly: true });
      try {
        expect((check.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(2);
        // Table reconstruite : plus de colonne `data`.
        expect((check.prepare('PRAGMA table_info(contents)').all() as { name: string }[]).some((c) => c.name === 'data')).toBe(false);
      } finally {
        check.close();
      }
      // Octets servis à l'identique, dédoublonnés : deux projets, un fichier.
      const dir = join(data, 'contenus-du-point');
      expect(readdirSync(dir).sort()).toEqual([s1, s2].sort());
      expect(readFileSync(store.get(s1, 'alpha')!.file).equals(Buffer.from(b1))).toBe(true);
      expect(readFileSync(store.get(s2, 'alpha')!.file).equals(b2)).toBe(true);
      expect(readFileSync(store.get(s2, 'beta')!.file).equals(b2)).toBe(true);
      expect(store.deliveries(s1, 'alpha')).toBe(1);
    } finally {
      store.close();
    }
  });

  it('lot transport-flux : reprise après interruption — fichiers déjà écrits sautés, table basculée reprise, temporaires retirés', () => {
    env = testEnv();
    const data = join(env.root, 'point');
    mkdirSync(data, { recursive: true });
    const file = join(data, 'contenus-du-point.sqlite');
    const b1 = new TextEncoder().encode('déjà migré');
    const b2 = new TextEncoder().encode('à migrer');
    const s1 = ContentStore.digest(b1);
    const s2 = ContentStore.digest(b2);
    const dir = join(data, 'contenus-du-point');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, s1), b1); // écrit avant l'interruption — sauté à la reprise
    writeFileSync(join(dir, '.tmp-reste'), 'reste de temporaire'); // retiré à l'ouverture
    const v1 = new DatabaseSync(file);
    v1.exec(`
      CREATE TABLE contents (sha256 TEXT NOT NULL, project_id TEXT NOT NULL, size INTEGER NOT NULL, account_id TEXT NOT NULL, uploaded_at TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY (sha256, project_id));
      CREATE TABLE deliveries (id INTEGER PRIMARY KEY AUTOINCREMENT, sha256 TEXT NOT NULL, project_id TEXT NOT NULL, account_id TEXT NOT NULL, delivered_at TEXT NOT NULL);
      PRAGMA user_version = 1;
    `);
    v1.prepare('INSERT INTO contents VALUES (?, ?, ?, ?, ?, ?)').run(s1, 'alpha', b1.length, 'camille', '2026-10-01T00:00:00Z', b1);
    v1.prepare('INSERT INTO contents VALUES (?, ?, ?, ?, ?, ?)').run(s2, 'alpha', b2.length, 'camille', '2026-10-01T00:00:00Z', b2);
    v1.close();

    const store = new ContentStore(data);
    store.close();
    expect(readdirSync(dir).sort()).toEqual([s1, s2].sort()); // temporaire retiré, les deux contenus servis

    // Seconde forme d'interruption : table déjà reconstruite (sans `data`), version pas encore reposée.
    const data2 = join(env.root, 'point2');
    mkdirSync(join(data2, 'contenus-du-point'), { recursive: true });
    writeFileSync(join(data2, 'contenus-du-point', s1), b1);
    const half = new DatabaseSync(join(data2, 'contenus-du-point.sqlite'));
    half.exec(`
      CREATE TABLE contents (sha256 TEXT NOT NULL, project_id TEXT NOT NULL, size INTEGER NOT NULL, account_id TEXT NOT NULL, uploaded_at TEXT NOT NULL, PRIMARY KEY (sha256, project_id));
      CREATE TABLE deliveries (id INTEGER PRIMARY KEY AUTOINCREMENT, sha256 TEXT NOT NULL, project_id TEXT NOT NULL, account_id TEXT NOT NULL, delivered_at TEXT NOT NULL);
      PRAGMA user_version = 1;
    `);
    half.prepare('INSERT INTO contents VALUES (?, ?, ?, ?, ?)').run(s1, 'alpha', b1.length, 'camille', '2026-10-01T00:00:00Z');
    half.close();
    const store2 = new ContentStore(data2);
    try {
      expect(store2.get(s1, 'alpha')).toMatchObject({ size: b1.length });
      const check2 = new DatabaseSync(join(data2, 'contenus-du-point.sqlite'), { readOnly: true });
      try {
        expect((check2.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(2);
      } finally {
        check2.close();
      }
    } finally {
      store2.close();
    }
  });

  it('erreur du balayage : consignée, le point démarre', async () => {
    const broken: BackendModule = {
      id: 'casse',
      migrations: [],
      replication: { sharedContent: { sharesTable: 'table_absente', methods: { publish: [], stop: [], purge: [] }, contentTable: 'absente_c', outboxTable: 'absente_o', outboxMethods: [] } },
    };
    const archive = await archiveOf();
    const p = env.makeApp({ settingsDir: join(env.root, 'reglages-P'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore(), modules: [...BACKEND_MODULES, broken] });
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const authority = new PointAuthority(p, join(env.root, 'point'));
    expect(logged.mock.calls.map((c) => String(c[0])).join('\n')).toMatch(/Balayage des contenus impossible \(.*no such table.*\) : rien d’un partage arrêté n’est servi/);
    expect(authority.pointId).toBeTruthy();
    authority.close();
  });
});

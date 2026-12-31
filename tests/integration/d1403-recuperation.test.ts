/**
 * D-1403 : récupérer un Espace de travail dont la base est abîmée. Chaque essai abîme une copie, puis passe par la commande de l'application et
 * rouvre ce qu'elle a rendu : l'original ne bouge pas, rien n'est faux, et tout ce qui manque est dit.
 */
import { closeSync, copyFileSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, truncateSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => ({ unreadable: null as RegExp | null, failures: Infinity }));
/** Le système d'exploitation refuse de lire ; la copie, elle, est la vraie. */
vi.mock('../../src/backend/util/fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/util/fs')>();
  const failing = new Set<number>();
  return {
    ...real,
    withReadFd: <T>(path: string, use: (fd: number) => Promise<T>) =>
      real.withReadFd(path, async (fd) => {
        if (disk.unreadable?.test(path)) failing.add(fd);
        try {
          return await use(fd);
        } finally {
          failing.delete(fd);
        }
      }),
    readAsync: (...args: Parameters<typeof real.readAsync>) => {
      if (!failing.has(args[0]) || disk.failures === 0) return real.readAsync(...args);
      disk.failures--;
      return Promise.reject(Object.assign(new Error('EIO: i/o error, read'), { code: 'EIO', syscall: 'read' }));
    },
  };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { PageReader, type Hole } from '../../src/backend/db/page-reader';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { readKeyFile, StationKeyStore } from '../../src/backend/workspace/keys';
import type { SalvageResult } from '../../src/core/contracts/api/backup';
import { openWorkspaceDb, testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-essai';
type Row = Record<string, unknown>;
let env: TestEnv;
let source: string;
let docId: string;
let roots: Record<string, number>;
let pages: number;
let items: Row[];
let projects: Row[];

/** Tirages toujours les mêmes : un échec se rejoue. */
function dice(seed: number): (max: number) => number {
  let x = seed;
  return (max) => {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    return x % max;
  };
}
function smash(directory: string, ...numbers: number[]): void {
  const fd = openSync(join(directory, 'workspace.sqlite'), 'r+');
  for (const n of numbers) writeSync(fd, Buffer.alloc(200, 0xa5), 0, 200, (n - 1) * 4096 + 500);
  closeSync(fd);
}
let copies = 0;
/** Copie de l'Espace de travail, à abîmer. */
function copyOf(directory = source): string {
  const dir = join(env.root, `abime-${++copies}`);
  cpSync(directory, dir, { recursive: true });
  return dir;
}
const target = () => join(env.root, `rendu-${copies}`);
const dbOf = (directory: string) => readFileSync(join(directory, 'workspace.sqlite'));

/** Récupère `bad`, vérifie que rien n'y a bougé, et ouvre le résultat. */
async function salvage(bad: string, app = env.makeApp()): Promise<{ app: BackendApp; result: SalvageResult }> {
  const before = dbOf(bad);
  const listed = readdirSync(bad).sort();
  const result = await app.call('backup.salvage', { path: bad, directory: target() });
  expect(dbOf(bad).equals(before)).toBe(true);
  expect(readdirSync(bad).sort()).toEqual(listed);
  await app.call('workspace.open', { directory: result.directory });
  return { app, result };
}
/** Fiches ou projets de l'original, retrouvés tels quels ; les dates refaites d'après l'historique suivent à quelques millisecondes. */
function compare(app: BackendApp, table: 'items' | 'projects', was: Row[]): { missing: Row[] } {
  const now = new Map(app.requireSession().db.all<Row>(`SELECT * FROM ${table}`).map((r) => [r.id, r]));
  const missing: Row[] = [];
  for (const row of was) {
    const got = now.get(row.id);
    if (!got) {
      missing.push(row);
      continue;
    }
    for (const at of ['created_at', 'updated_at']) {
      expect(Math.abs(Date.parse(String(got[at])) - Date.parse(String(row[at])))).toBeLessThan(1000);
      got[at] = row[at];
    }
    expect(got).toEqual(row);
  }
  return { missing };
}

beforeAll(async () => {
  env = testEnv();
  source = join(env.workspacesDir, 'origine');
  const app = env.makeApp();
  await app.call('workspace.create', { directory: source, name: 'Service informatique', password: PW, rememberOnStation: true });
  const file = join(env.root, 'plan.txt');
  writeFileSync(file, 'plan de reprise');
  for (const code of ['A', 'B', 'C']) {
    const projectId = (await app.call('projects.create', { name: `Chantier ${code}`, code, methodKey: 'builtin.simple' })).id;
    for (let i = 0; i < 40; i++) {
      const made = await app.call('items.create', { projectId, typeKey: 'action', title: `Tâche ${i} é`, fields: { description: i % 10 === 0 ? 'long '.repeat(3000) : `texte ${i}` } });
      if (i % 3 === 0) await app.call('items.update', { id: made.id, rev: made.rev, title: `Tâche ${i} revue`, fields: { description: null } });
      if (i === 7) await app.call('items.delete', { id: made.id, rev: made.rev } as never);
    }
    if (code === 'A') docId = (await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: file, title: 'Plan' })).item.id;
  }
  app.dispose();
  const db = openWorkspaceDb(source, env.settingsDir, { readOnly: true });
  roots = Object.fromEntries(db.all<{ name: string; rootpage: number }>('SELECT name, rootpage FROM sqlite_master').map((r) => [r.name, r.rootpage]));
  pages = db.get<{ page_count: number }>('PRAGMA page_count')!.page_count;
  items = db.all('SELECT * FROM items');
  projects = db.all('SELECT * FROM projects');
  db.close();
}, 60_000);
afterAll(() => env.cleanup());

describe('lecture page par page', () => {
  it('une base saine rend les mêmes lignes et les mêmes index que SQLite', () => {
    const path = join(source, 'workspace.sqlite');
    const key = new StationKeyStore(env.settingsDir, null).get(readKeyFile(source)!.keyId)!.key;
    const db = new SqliteDb(path, { key, readOnly: true });
    const reader = new PageReader(path, key);
    for (const n of reader.scan()) expect(n).toBeGreaterThan(0);
    expect([reader.damaged.size, reader.declared]).toEqual([0, reader.pages]);
    expect([...reader.rows(1, [])].map((r) => r.values[1]).sort()).toEqual(Object.keys(roots).sort());
    const counts = new Map<string, number>();
    for (const t of db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")) {
      const holes: Hole[] = [];
      const mine = [...reader.rows(roots[t.name]!, holes)];
      const columns = db.all<{ name: string; type: string; pk: number }>(`PRAGMA table_info("${t.name}")`);
      const pk = columns.filter((c) => c.pk > 0);
      const alias = pk.length === 1 && pk[0]!.type.toUpperCase() === 'INTEGER' ? pk[0]!.name : null;
      const theirs = db.all<Row>(`SELECT rowid AS "#", * FROM "${t.name}" ORDER BY rowid`);
      expect(holes).toEqual([]);
      expect(mine.map((r) => Object.fromEntries([['#', Number(r.rowid)], ...columns.map((c, i) => [c.name, c.name === alias ? Number(r.rowid) : (r.values[i] ?? null)])])), t.name).toEqual(theirs);
      counts.set(t.name, theirs.length);
    }
    for (const x of db.all<{ name: string; tbl_name: string; sql: string | null }>("SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'index'")) {
      const entries = [...reader.entries(roots[x.name]!)];
      expect(entries).not.toContain(null);
      if (!/\bWHERE\b/i.test(x.sql ?? '')) expect(entries.length, x.name).toBe(counts.get(x.tbl_name));
    }
    expect(reader.orphans()).toEqual([]);
    reader.close();
    db.close();
  });
});

describe('récupération', () => {
  it('page des projets perdue : l’ouverture propose la récupération, et les projets reviennent d’après l’historique', async () => {
    const bad = copyOf();
    smash(bad, roots.projects!);
    const app = env.makeApp();
    await expect(app.call('workspace.open', { directory: bad })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { restore: true, salvage: true } });
    const { result } = await salvage(bad, app);
    expect(result).toMatchObject({
      workspace: { name: 'Service informatique' },
      pages: { total: pages, damaged: 1 },
      summary: { projects: 3, items: items.length },
      rebuilt: { count: 3, names: [{ kind: 'project', name: 'Chantier A', ref: 'A', project: null }, { name: 'Chantier B' }, { name: 'Chantier C' }] },
      lost: { count: 0, names: [] },
      others: [],
      unplaced: 0,
      methods: [],
      files: { unread: [] },
      filesKeyLost: false,
      team: false,
    });
    expect(result.files.copied).toBeGreaterThan(0);
    expect(compare(app, 'projects', projects).missing).toEqual([]);
    expect(compare(app, 'items', items).missing).toEqual([]);
    // Le document se lit, le Journal est continu et dit la récupération, une fiche neuve prend un numéro libre.
    const doc = await app.call('documents.get', { documentId: docId });
    expect(doc.item.title).toBe('Plan');
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    expect(await app.call('backup.auditIntegrity')).toMatchObject({ ok: true, chain: { altered: 0, unchained: 0 }, missing: 0 });
    const event = app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE action = 'backup.salvaged'")!;
    expect(JSON.parse(event.data)).toMatchObject({ summary: `Espace de travail récupéré d’une base abîmée (1 morceau illisible sur ${pages} ; refaits d’après l’historique : 3 ; projets et fiches perdus : 0)` });
    const fresh = await app.call('items.create', { projectId: String(projects[0]!.id), typeKey: 'action', title: 'Après' });
    expect(items.map((r) => r.ref)).toContain('A-40');
    expect(fresh.ref).toBe('A-41');
    // Rouvrir l'espace d'un mot de passe : le même qu'avant.
    app.dispose();
    const other = env.makeApp({ settingsDir: join(env.root, 'autre-poste') });
    await expect(other.call('workspace.open', { directory: result.directory })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await other.call('workspace.open', { directory: result.directory, password: PW });
    other.dispose();
  });

  it('projet refait d’après l’historique : une simple trace n’y change rien (D-1208)', async () => {
    const bad = copyOf();
    const db = openWorkspaceDb(bad, env.settingsDir);
    const add = (action: string, field: string, after: string) =>
      db.run(
        "INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id) VALUES (?, '2027-01-01T00:00:00.000Z', 'x', 'Une autre personne', ?, 'project', ?, ?, ?, NULL, NULL)",
        ...[`trace-${action}`, String(projects[0]!.id), String(projects[0]!.id), action, JSON.stringify([{ field, before: null, after }])],
      );
    add('team.settled', 'name', 'Autre nom');
    add('updated', 'description', 'Vraie suite');
    db.close();
    smash(bad, roots.projects!);
    const { app } = await salvage(bad);
    expect(app.requireSession().db.get('SELECT name, description, updated_by FROM projects WHERE id = ?', String(projects[0]!.id))).toEqual({ name: 'Chantier A', description: 'Vraie suite', updated_by: 'Une autre personne' });
  });

  it.each([
    ['page de tête', () => [1]],
    ['liste des migrations et son index', () => [roots._migrations!, roots.sqlite_autoindex__migrations_1!]],
    ['méthodes', () => [roots.method_versions!, roots.sqlite_autoindex_method_versions_1!], [{ label: 'Méthode', count: null }]],
    ['contenus gardés', () => [roots.stored_contents!, roots.sqlite_autoindex_stored_contents_1!]],
    ['compteurs', () => [roots.ref_counters!]],
  ] as [string, () => number[], SalvageResult['others']?][])('%s : aucune fiche ne manque', async (_, where, others = []) => {
    const bad = copyOf();
    smash(bad, ...where());
    const { app, result } = await salvage(bad);
    expect(result).toMatchObject({ rebuilt: { count: 0 }, lost: { count: 0 }, others, unplaced: 0, methods: [], filesKeyLost: false });
    expect(compare(app, 'projects', projects).missing).toEqual([]);
    expect(compare(app, 'items', items).missing).toEqual([]);
    expect((await app.call('items.create', { projectId: String(projects[0]!.id), typeKey: 'action', title: 'Après' })).ref).toBe('A-41');
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    app.dispose();
  });

  it('nom et réglages perdus : le nom vient du poste, et les fichiers gardés illisibles sont annoncés', async () => {
    const bad = copyOf();
    smash(bad, roots.workspace_meta!);
    const { app, result } = await salvage(bad);
    expect(result).toMatchObject({ filesKeyLost: true, others: [{ label: 'Nom et réglages de l’Espace de travail', count: null }] });
    expect(result.workspace).toEqual({ id: app.requireSession().info.id, name: `abime-${copies}` });
    // La version courante se lit ; celle que l'application gardait chiffrée est à reprendre d'une sauvegarde.
    expect(await app.call('backup.filesToCheck')).toEqual([expect.objectContaining({ problem: 'missing', title: 'Plan', version: '1' })]);
    expect(compare(app, 'items', items).missing).toEqual([]);
    app.dispose();
  });

  it('pages au hasard : aucune fiche fausse, et chaque fiche qui manque est comptée', async () => {
    for (let seed = 1; seed <= 12; seed++) {
      const bad = copyOf();
      const roll = dice(seed);
      smash(bad, ...Array.from({ length: 25 }, () => 2 + roll(pages - 1)));
      const { app, result } = await salvage(bad);
      const gone = compare(app, 'items', items).missing.length + compare(app, 'projects', projects).missing.length;
      const said = result.lost.count + result.others.filter((o) => ['Élément', 'Projet'].includes(o.label)).reduce((n, o) => n + (o.count ?? Infinity), 0);
      expect(said, `tirage ${seed}`).toBeGreaterThanOrEqual(gone);
      app.dispose();
      rmSync(bad, { recursive: true });
      rmSync(result.directory, { recursive: true });
    }
  }, 120_000);

  it('fichier coupé en deux : les pages qui manquent sont comptées', async () => {
    const bad = copyOf();
    truncateSync(join(bad, 'workspace.sqlite'), Math.floor(pages / 2) * 4096 + 100);
    const { app, result } = await salvage(bad);
    expect(result.pages.total).toBe(pages);
    expect(result.pages.damaged).toBeGreaterThanOrEqual(pages - Math.floor(pages / 2) - 1);
    app.dispose();
  });

  it('fichiers illisibles : nommés, le reste est récupéré, et l’Espace de travail les met « à vérifier »', async () => {
    const bad = copyOf();
    smash(bad, roots.projects!);
    disk.unreadable = /[\\/]files[\\/]/;
    try {
      const { app, result } = await salvage(bad);
      expect(result.files).toEqual({ copied: 0, unread: expect.arrayContaining([expect.stringMatching(/^files\/.*\.txt$/)]) as string[] });
      expect(await app.call('backup.filesToCheck')).toEqual([expect.objectContaining({ problem: 'missing', title: 'Plan' })]);
      app.dispose();
    } finally {
      disk.unreadable = null;
    }
  });

  it('un disque qui hésite : le fichier refusé une fois est relu, et copié', async () => {
    const bad = copyOf();
    smash(bad, roots.projects!);
    Object.assign(disk, { unreadable: /[\\/]files[\\/]documents/, failures: 1 });
    try {
      const { app, result } = await salvage(bad);
      expect(result.files).toEqual({ copied: 2, unread: [] });
      app.dispose();
    } finally {
      Object.assign(disk, { unreadable: null, failures: Infinity });
    }
  });
});

describe('refus', () => {
  const refused = async (bad: string, directory = target(), app = env.makeApp()) => {
    const e: unknown = await app.call('backup.salvage', { path: bad, directory }).then(() => null, (x: unknown) => x);
    app.dispose();
    expect(readdirSync(env.root).filter((n) => n.includes('.restauration-'))).toEqual([]);
    return e;
  };

  it('mot de passe demandé sur un autre poste, refusé s’il est faux, sans rien créer', async () => {
    const bad = copyOf();
    smash(bad, 1);
    const app = env.makeApp({ settingsDir: join(env.root, 'poste-neuf') });
    await expect(app.call('backup.salvage', { path: bad, directory: target() })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await expect(app.call('backup.salvage', { path: bad, directory: target(), password: 'autre-mot-de-passe' })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    expect(existsSync(target())).toBe(false);
    const result = await app.call('backup.salvage', { path: bad, directory: target(), password: PW });
    await app.call('workspace.open', { directory: result.directory });
    expect(compare(app, 'items', items).missing).toEqual([]);
    app.dispose();
  });

  it('rien à lire : toutes les pages perdues, fichier vide, base non chiffrée', async () => {
    const all = copyOf();
    smash(all, ...Array.from({ length: pages }, (_, i) => i + 1));
    expect(await refused(all)).toMatchObject({ code: 'WORKSPACE_INVALID', details: { restore: true } });
    const empty = copyOf();
    truncateSync(join(empty, 'workspace.sqlite'), 0);
    expect(await refused(empty)).toMatchObject({ code: 'WORKSPACE_INVALID', details: { restore: true } });
    const plain = copyOf();
    rmSync(join(plain, 'workspace.sqlite'));
    new SqliteDb(join(plain, 'workspace.sqlite')).exec('CREATE TABLE t (x)');
    expect(await refused(plain)).toMatchObject({ code: 'WORKSPACE_INVALID', message: expect.stringContaining('ne sont pas chiffrées') as string });
  });

  it('dossier déjà occupé, dossier abîmé lui-même, espace ouvert ici', async () => {
    const bad = copyOf();
    mkdirSync(target());
    writeFileSync(join(target(), 'note.txt'), 'à moi');
    expect(await refused(bad)).toMatchObject({ code: 'WORKSPACE_EXISTS' });
    expect(readdirSync(target())).toEqual(['note.txt']);
    expect(await refused(bad, join(bad, 'dedans'))).toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(bad, 'dedans'))).toBe(false);
    const app = env.makeApp();
    await app.call('workspace.open', { directory: bad });
    expect(await refused(bad, target() + '-2', app)).toMatchObject({ code: 'CONFLICT' });
  });

  it('annulée en route : rien ne reste', async () => {
    const bad = copyOf();
    smash(bad, roots.projects!);
    const app = env.makeApp();
    const work = app.call('backup.salvage', { path: bad, directory: target() });
    const settled = expect(work).rejects.toMatchObject({ code: 'CANCELLED' });
    for (let done = false; !done; ) {
      await new Promise((r) => setImmediate(r));
      done = (await app.call('backup.cancel')).cancelled;
    }
    await settled;
    expect(existsSync(target())).toBe(false);
    app.dispose();
  });

  it('l’Espace de travail change pendant la lecture : la récupération s’arrête', async () => {
    const bad = copyOf();
    smash(bad, roots.projects!);
    const app = env.makeApp();
    const work = expect(app.call('backup.salvage', { path: bad, directory: target() })).rejects.toMatchObject({ code: 'CONFLICT' });
    await new Promise((r) => setImmediate(r));
    copyFileSync(join(source, 'workspace.sqlite'), join(bad, 'workspace.sqlite'));
    await work;
    expect(existsSync(target())).toBe(false);
    app.dispose();
  });
});

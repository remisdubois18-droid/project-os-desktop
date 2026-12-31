/**
 * D-1403, relecture du 30/12 : les cas qui arrêtaient toute la récupération, ceux où une ligne fausse pouvait entrer, et une base préparée pour
 * faire tourner la lecture en rond.
 */
import { createCipheriv, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { closeSync, copyFileSync, cpSync, mkdirSync, openSync, readFileSync, truncateSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ModuleMigrations } from '../../src/backend/db/migrations';
import { PageReader } from '../../src/backend/db/page-reader';
import { quoteIdent, SqliteDb } from '../../src/backend/db/sqlite';
import { fillFrom, type Filled } from '../../src/backend/modules/backup/salvage/fill';
import { readKeyFile, StationKeyStore } from '../../src/backend/workspace/keys';
import { openWorkspaceDb, testEnv, type TestEnv } from '../helpers/backend';

const PAGE = 4096;
const USABLE = 4016;
const file = (directory: string) => join(directory, 'workspace.sqlite');
const run = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);

let env: TestEnv;
let source: string;
let key: Uint8Array;
let modules: ModuleMigrations[];
/** La base avant les vingt dernières fiches du chantier B. */
let before: Buffer;
let roots: Record<string, number>;
let titles: string[];
let truth: Map<string, Map<string, string>>;

const dump = (db: SqliteDb, table: string) =>
  new Map(db.all<Record<string, unknown>>(`SELECT rowid AS "#", * FROM ${quoteIdent(table)}`).map((r) => [String(r['#']), JSON.stringify(Object.values(r).map((v) => (v instanceof Uint8Array ? Buffer.from(v).toString('hex') : v)))]));

beforeAll(async () => {
  env = testEnv();
  source = join(env.workspacesDir, 'origine');
  const app = env.makeApp();
  modules = app.modules.map((m) => ({ module: m.id, migrations: [...m.migrations] }));
  await app.call('workspace.create', { directory: source, name: 'Service informatique', password: 'mot-de-passe-essai', rememberOnStation: true });
  const make = async (projectId: string, n: number) => {
    for (let i = 0; i < n; i++) await app.call('items.create', { projectId, typeKey: 'action', title: `Tâche ${i}`, fields: { description: `texte ${i}` } });
  };
  await make((await app.call('projects.create', { name: 'Chantier A', code: 'A', methodKey: 'builtin.simple' })).id, 40);
  const second = (await app.call('projects.create', { name: 'Chantier B', code: 'B', methodKey: 'builtin.simple' })).id;
  await make(second, 20);
  await app.call('workspace.close');
  before = readFileSync(file(source));
  await app.call('workspace.open', { directory: source });
  await make(second, 20);
  app.dispose();
  key = new StationKeyStore(env.settingsDir, null).get(readKeyFile(source)!.keyId)!.key;
  const db = openWorkspaceDb(source, env.settingsDir, { readOnly: true });
  roots = Object.fromEntries(db.all<{ name: string; rootpage: number }>('SELECT name, rootpage FROM sqlite_master').map((r) => [r.name, r.rootpage]));
  titles = db.all<{ x: string }>("SELECT ref || ' ' || title AS x FROM items ORDER BY x").map((r) => r.x);
  truth = new Map(db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name <> '_migrations'").map(({ name }) => [name, dump(db, name)]));
  db.close();
}, 60_000);
afterAll(() => env.cleanup());

let copies = 0;
function copyOf(): string {
  const dir = join(env.root, `abime-${++copies}`);
  cpSync(source, dir, { recursive: true });
  return dir;
}
function smash(path: string, numbers: readonly number[]): void {
  const fd = openSync(path, 'r+');
  for (const n of numbers) writeSync(fd, Buffer.alloc(200, 0xa5), 0, 200, (n - 1) * PAGE + 500);
  closeSync(fd);
}
/** Récupère par la commande de l'application, et ouvre le résultat. */
async function salvage(bad: string) {
  const app = env.makeApp();
  const result = await app.call('backup.salvage', { path: bad, directory: join(env.root, `rendu-${copies}`) });
  await app.call('workspace.open', { directory: result.directory });
  const now = app.requireSession().db.all<{ x: string }>("SELECT ref || ' ' || title AS x FROM items ORDER BY x").map((r) => r.x);
  app.dispose();
  return { result, titles: now };
}
/** Page de structure qui décrit cette table. */
function schemaPageOf(table: string): number {
  const reader = new PageReader(file(source), key);
  const walk = (n: number): number | undefined => {
    const page = reader.page(n)!;
    const head = n === 1 ? 100 : 0;
    if (page[head] !== 5) return page.includes(Buffer.from(`table${table}${table}`)) ? n : undefined;
    for (let i = 0; i < page.readUInt16BE(head + 3); i++) {
      const found = walk(page.readUInt32BE(page.readUInt16BE(head + 12 + i * 2)));
      if (found) return found;
    }
    return walk(page.readUInt32BE(head + 8));
  };
  const found = walk(1);
  reader.close();
  return found!;
}

describe('une perte n’arrête pas la récupération', () => {
  it.each<[string, () => number[]]>([
    ['les 64 premières pages', () => run(1, 64)],
    ['64 pages à partir de la 17e', () => run(17, 64)],
    ['64 pages à partir de la 321e', () => run(321, 64)],
    ['le carnet des migrations et la structure d’une table à index calculé', () => [schemaPageOf('team_links'), roots['_migrations']!]],
    ['le carnet, son index et une page de structure', () => [schemaPageOf('message_templates'), roots['_migrations']!, roots['sqlite_autoindex__migrations_1']!]],
  ])('%s : les 80 fiches reviennent', async (_, lost) => {
    const bad = copyOf();
    smash(file(bad), lost());
    const { result, titles: now } = await salvage(bad);
    expect(now).toEqual(titles);
    expect(result.summary.projects).toBe(2);
  }, 60_000);
});

describe('rien de faux n’entre, rien n’est tu', () => {
  const fill = (path: string): { target: SqliteDb; filled: Filled } => {
    const reader = new PageReader(path, key);
    for (const _ of reader.scan());
    const target = new SqliteDb(':memory:');
    const steps = fillFrom(reader, target, modules, '1', '2026-12-30T00:00:00.000Z', true);
    let r = steps.next();
    while (!r.done) r = steps.next();
    reader.close();
    return { target, filled: r.value };
  };

  // Pages 9 et 17 : la racine du carnet des migrations n'y est pas, ses morceaux détachés cherchaient une table.
  it.each([2, 5, 9, 13, 17, 25, 33, 49])('16 pages perdues à partir de la %i', (from) => {
    const path = join(env.root, 'copie.sqlite');
    copyFileSync(file(source), path);
    smash(path, run(from, 16));
    const { target, filled } = fill(path);
    for (const t of filled.tables) {
      const was = truth.get(t.name)!;
      const now = dump(target, t.name);
      expect([...now].filter(([id, row]) => was.get(id) !== row), t.name).toEqual([]);
      if (t.whole) expect(now.size, t.name).toBe(was.size);
    }
    target.close();
  });

  it('une page revenue à un état ancien, bien signée : l’index la contredit, les fiches reviennent de l’historique et le doute est dit', async () => {
    const bad = copyOf();
    const reader = new PageReader(file(bad), key);
    const root = reader.page(roots['items']!)!;
    // La dernière feuille que la base d'avant avait déjà : les fiches ajoutées ensuite n'y sont pas.
    const leaves = [...run(0, root.readUInt16BE(3)).map((i) => root.readUInt32BE(root.readUInt16BE(12 + i * 2))), root.readUInt32BE(8)];
    const old = join(env.root, 'avant.sqlite');
    const fd = openSync(old, 'w');
    writeSync(fd, before);
    closeSync(fd);
    const was = new PageReader(old, key);
    const stale = leaves.findLast((n) => was.page(n) !== null && !was.page(n)!.equals(reader.page(n)!))!;
    reader.close();
    was.close();
    const target = openSync(file(bad), 'r+');
    writeSync(target, before, (stale - 1) * PAGE, PAGE, (stale - 1) * PAGE);
    closeSync(target);
    const { result, titles: now } = await salvage(bad);
    expect(now).toEqual(titles);
    expect(result.rebuilt.count).toBeGreaterThan(0);
  }, 60_000);
});

describe('base préparée par quelqu’un', () => {
  /** Écrit une page avec la bonne clé : elle est authentique, son contenu ne l'est pas. */
  function seal(path: string, pagesOf: Iterable<[number, Buffer]>): void {
    const fd = openSync(path, 'r+');
    const mac = pbkdf2Sync(key, readFileSync(path).subarray(0, 16).map((b) => b ^ 0x3a), 2, 32, 'sha512');
    for (const [n, plain] of pagesOf) {
      const iv = randomBytes(16);
      const cipher = createCipheriv('aes-256-cbc', key, iv).setAutoPadding(false);
      const body = Buffer.concat([cipher.update(plain.subarray(0, USABLE)), cipher.final(), iv]);
      const number = Buffer.alloc(4);
      number.writeUInt32LE(n);
      writeSync(fd, Buffer.concat([body, createHmac('sha512', mac).update(body).update(number).digest()]), 0, PAGE, (n - 1) * PAGE);
    }
    closeSync(fd);
  }
  const pageCount = () => readFileSync(file(source)).length / PAGE;
  const interior = (next: number): Buffer => {
    const page = Buffer.alloc(PAGE);
    page[0] = 5;
    page.writeUInt32BE(next, 8);
    return page;
  };

  it('20 000 pages qui se suivent en profondeur : le reste revient', async () => {
    const bad = copyOf();
    const first = pageCount() + 1;
    seal(file(bad), [[roots['links']!, interior(first)] as [number, Buffer], ...run(first, 20_000).map((n): [number, Buffer] => [n, interior(n + 1)])]);
    expect((await salvage(bad)).titles).toEqual(titles);
  }, 60_000);

  it('cases dont la suite tourne en rond : chaque page n’est relue que quelques fois', async () => {
    const bad = copyOf();
    const loop = pageCount() + 1;
    truncateSync(file(bad), (loop + 20_000) * PAGE);
    const around = Buffer.alloc(PAGE);
    around.writeUInt32BE(loop, 0);
    const leaf = Buffer.alloc(PAGE);
    leaf[0] = 13;
    leaf.writeUInt16BE(1000, 3);
    // Une même case, citée mille fois : 60 Mio annoncés, dont la suite est une page qui se cite elle-même.
    // La part gardée dans la page est la plus courte possible.
    const local = Math.floor(((USABLE - 12) * 32) / 255) - 23;
    const size = local + 15_000 * (USABLE - 4);
    const at = USABLE - local - 10;
    Buffer.from([0x80 | ((size >> 21) & 0x7f), 0x80 | ((size >> 14) & 0x7f), 0x80 | ((size >> 7) & 0x7f), size & 0x7f, 1]).copy(leaf, at);
    for (let i = 0; i < 1000; i++) leaf.writeUInt16BE(at, 8 + i * 2);
    leaf.writeUInt32BE(loop, at + 5 + local);
    seal(file(bad), [[loop, around], [roots['links']!, leaf]]);
    const read = vi.spyOn(PageReader.prototype, 'page');
    expect((await salvage(bad)).titles).toEqual(titles);
    expect(read.mock.calls.filter(([n]) => n === loop).length).toBeLessThan(5000);
    read.mockRestore();
  }, 60_000);
});

it('un projet rangé dans son dossier y reste : la copie le dit', async () => {
  const other = testEnv();
  try {
    const app = other.makeApp();
    const directory = join(other.workspacesDir, 'ws');
    await app.call('workspace.create', { directory, name: 'WS', password: 'mot-de-passe-essai', rememberOnStation: true });
    const projectId = (await app.call('projects.create', { name: 'Agence', code: 'A', methodKey: 'builtin.simple' })).id;
    const folderPath = join(other.root, 'Agence');
    mkdirSync(folderPath);
    await app.call('projectfolder.move', { projectId, folderPath });
    app.dispose();
    const db = openWorkspaceDb(directory, other.settingsDir, { readOnly: true });
    const root = db.get<{ rootpage: number }>("SELECT rootpage FROM sqlite_master WHERE name = 'links'")!.rootpage;
    db.close();
    smash(file(directory), [root]);
    const again = other.makeApp();
    const result = await again.call('backup.salvage', { path: directory, directory: join(other.root, 'rendu') });
    expect(result.projectFolders).toBe(true);
    await again.call('workspace.open', { directory: result.directory });
    expect(await again.call('projectfolder.state', { projectId })).toMatchObject({ status: 'reachable', folder: folderPath });
  } finally {
    other.cleanup();
  }
}, 60_000);

/**
 * Base neuve remplie de ce qui se lit encore d'une base abîmée (D-1403). La structure vient des migrations du logiciel, jamais du fichier abîmé ;
 * les lignes gardent leur numéro. Une ligne que la structure refuse est comptée, jamais arrangée.
 */
import { PosError } from '../../../../core/contracts/errors';
import { pushTo } from '../../../../core/domain/grouping';
import { migrate, type ModuleMigrations } from '../../../db/migrations';
import type { Hole, PageReader, TableRow } from '../../../db/page-reader';
import { quoteIdent, SqliteDb, type Db, type SqlValue } from '../../../db/sqlite';

/** Objet du fichier abîmé : une table ou un index, et la page dont il part. */
interface Placed {
  type: string;
  name: string;
  table: string;
  root: number;
  sql: string | null;
}

export interface FilledTable {
  name: string;
  /** Lignes reprises. */
  read: number;
  /** Lignes qu'avait la table ; `null` : on ne sait pas, et `whole` dit si elle est entière. */
  expected: number | null;
  whole: boolean;
}

export interface Trigger {
  name: string;
  table: string;
  sql: string;
}

export interface Filled {
  tables: FilledTable[];
  /** Lignes lues dont la table n'est pas connue avec certitude, laissées de côté. */
  unplaced: number;
  /** Clés que l'index d'une table cite et que ses lignes n'ont plus : une ligne supprimée n'y est plus citée, elle ne revient donc jamais. */
  lostKeys(table: string): SqlValue[][];
  /** Règles de la base, retirées pendant le remplissage : à remettre une fois les réparations faites. */
  triggers: readonly Trigger[];
}

const SCHEMA_TYPES: ReadonlySet<unknown> = new Set(['table', 'index', 'trigger', 'view']);

function placedOf({ values: [type, name, table, root, sql] }: TableRow): Placed | null {
  if (!SCHEMA_TYPES.has(type) || typeof name !== 'string' || typeof table !== 'string') return null;
  return { type: String(type), name, table, root: Number(root ?? 0), sql: typeof sql === 'string' ? sql : null };
}

/** Tables et index du fichier ; ceux d'une page perdue manquent. */
function schemaOf(reader: PageReader): Placed[] {
  const holes: Hole[] = [];
  const rows = [...reader.rows(1, holes)];
  // Page de tête perdue : les pages qui en partaient se reconnaissent à leur contenu.
  if (holes.length > 0) for (const root of reader.orphans()) if (reader.first(root)?.values.length === 5 && placedOf(reader.first(root)!)) rows.push(...reader.rows(root, []));
  return rows.flatMap((r) => placedOf(r) ?? []);
}

/** Migrations que la base avait reçues. Celles que ni leur carnet ni son index ne disent plus se reconnaissent à ce qu'elles ont créé. */
function appliedOf(reader: PageReader, placed: readonly Placed[], modules: readonly ModuleMigrations[], appVersion: string, now: string): ModuleMigrations[] {
  const known = new Set(modules.flatMap((m) => m.migrations.map((x) => x.id)));
  const table = placed.find((p) => p.type === 'table' && p.name === '_migrations');
  const index = placed.find((p) => p.name === 'sqlite_autoindex__migrations_1');
  const holes: Hole[] = [];
  const found = new Set<unknown>(table ? [...reader.rows(table.root, holes)].map((r) => r.values[0]) : []);
  const cited = index ? [...reader.entries(index.root)] : [null];
  for (const entry of cited) if (entry) found.add(entry[0]);
  const unknown = [...found].filter((id) => typeof id === 'string' && !known.has(id));
  if (unknown.length > 0) throw new PosError('WORKSPACE_TOO_NEW', 'Cet Espace de travail a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour, puis recommencez la récupération.', { unknownMigrations: unknown });
  if ((!table || holes.length > 0) && cited.includes(null)) {
    const texts = new Set(placed.map((p) => p.sql));
    if (texts.size === 0) return [...modules];
    const scratch = new SqliteDb(':memory:');
    try {
      const structure = () => new Set(scratch.all<{ sql: string | null }>("SELECT sql FROM sqlite_master WHERE name <> '_migrations'").map((x) => x.sql));
      let before = structure();
      const watched = modules.map((m) => ({
        module: m.module,
        migrations: m.migrations.map((x) => ({
          ...x,
          up: (db: Db) => {
            x.up(db);
            const after = structure();
            for (const sql of after) if (!before.has(sql) && texts.has(sql)) found.add(x.id);
            before = after;
          },
        })),
      }));
      migrate(scratch, watched, appVersion, now);
      // Structure de cette version-ci : elles y sont toutes, même celles qui n'ont rien créé.
      if ([...before].every((sql) => texts.has(sql))) return [...modules];
    } finally {
      scratch.close();
    }
  }
  return modules.map((m) => ({ module: m.module, migrations: m.migrations.slice(0, m.migrations.findLastIndex((x) => found.has(x.id)) + 1) }));
}

interface Column {
  name: string;
  type: string;
  pk: number;
}
const columnsIn = (db: Db, table: string): Column[] => db.all<Column>(`PRAGMA table_info(${quoteIdent(table)})`);

/** Colonnes de la table dans le fichier abîmé : celles de la même table neuve, sauf si son texte en dit d'autres. */
function sourceColumns(scratch: Db, target: Db, table: string, sql: string | null): string[] {
  const own = columnsIn(target, table).map((c) => c.name);
  const flat = (text: string | undefined | null) => text?.replace(/\s+/g, ' ');
  if (sql === null || flat(sql) === flat(target.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", table)?.sql) || !/^CREATE TABLE\b/i.test(sql)) return own;
  try {
    // Une seule instruction : `run` refuse la suite, `exec` la jouerait.
    scratch.run(sql);
    return columnsIn(scratch, table).map((c) => c.name);
  } catch {
    return own;
  }
}

/** Écrit les lignes d'une table à leur place, avec leur numéro. */
class Writer {
  private readonly known: Map<string, Column>;
  private readonly alias: string | undefined;

  constructor(private readonly db: Db, private readonly table: string, private readonly columns: readonly string[]) {
    const own = columnsIn(db, table);
    this.known = new Map(own.map((c) => [c.name, c]));
    const pk = own.filter((c) => c.pk > 0);
    // Une clé entière n'est pas dans la ligne : c'est son numéro.
    this.alias = pk.length === 1 && pk[0]!.type.toUpperCase() === 'INTEGER' ? pk[0]!.name : undefined;
  }

  /**
   * Faux si cette ligne ne peut pas être de cette table : trop de valeurs, un nombre gardé dans une colonne de texte (SQLite l'aurait écrit en
   * texte), ou une ligne que l'index de la table ne cite pas ainsi. Ne refuse jamais une vraie ligne de la table.
   */
  suits({ rowid, values }: TableRow, cited: CitedRows | null): boolean {
    if (values.length > this.columns.length) return false;
    if (values.some((v, i) => (typeof v === 'number' || typeof v === 'bigint') && this.known.get(this.columns[i]!)?.type.toUpperCase() === 'TEXT')) return false;
    if (cited === null) return true;
    const entry = cited.rows.get(BigInt(rowid));
    return entry !== undefined && cited.columns.every((name, i) => name === this.alias || same(entry[i], values[this.columns.indexOf(name)] ?? null));
  }

  write({ rowid, values }: TableRow): void {
    const named = values.flatMap((value, i): [string, SqlValue][] => {
      const name = this.columns[i];
      return name === undefined || name === this.alias || !this.known.has(name) ? [] : [[name, value]];
    });
    this.db.run(`INSERT INTO ${quoteIdent(this.table)} (rowid${named.map(([n]) => `, ${quoteIdent(n)}`).join('')}) VALUES (?${', ?'.repeat(named.length)})`, rowid, ...named.map(([, v]) => v));
  }
}

/** Ce qu'un index entier dit d'une table : les colonnes qu'il recopie, et leurs valeurs pour chaque numéro de ligne. */
interface CitedRows {
  columns: string[];
  rows: Map<bigint, SqlValue[]>;
}
const same = (a: SqlValue | undefined, b: SqlValue): boolean => (a instanceof Uint8Array && b instanceof Uint8Array ? Buffer.compare(a, b) === 0 : a === b);

const refused = (e: unknown): boolean => String((e as { code?: unknown } | null)?.code).startsWith('SQLITE_CONSTRAINT') || String((e as { code?: unknown } | null)?.code) === 'SQLITE_MISMATCH';

/** Lignes écrites d'un geste : au-delà, la main est rendue. */
const BATCH = 2000;

/** Un pas par lot de lignes ; la valeur rendue est la part faite, de 0 à 1. */
export function* fillFrom(reader: PageReader, target: SqliteDb, modules: readonly ModuleMigrations[], appVersion: string, now: string): Generator<number, Filled> {
  const placed = schemaOf(reader);
  const roots = new Map(placed.flatMap((p) => (p.type === 'table' ? [[p.name, p] as const] : [])));
  const indexes = new Map<string, Placed[]>();
  // Un index partiel ne cite qu'une partie des lignes.
  for (const p of placed) if (p.type === 'index' && !/\bWHERE\b/i.test(p.sql ?? '')) pushTo(indexes, p.table, p);

  target.exec('PRAGMA foreign_keys = OFF');
  migrate(target, appliedOf(reader, placed, modules, appVersion, now), appVersion, now);
  const triggers = target.all<Trigger>("SELECT name, tbl_name AS \"table\", sql FROM sqlite_master WHERE type = 'trigger'");
  // Le carnet des migrations vient d'être écrit par `migrate`.
  const names = target.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name <> '_migrations' ORDER BY rowid").map((r) => r.name);
  for (const t of triggers) target.exec(`DROP TRIGGER ${quoteIdent(t.name)}`);
  target.transaction(() => names.forEach((n) => target.run(`DELETE FROM ${quoteIdent(n)}`)));

  const scratch = new SqliteDb(':memory:');
  const writers = new Map(names.map((n) => [n, new Writer(target, n, sourceColumns(scratch, target, n, roots.get(n)?.sql ?? null))]));
  scratch.close();
  const counts = new Map(names.map((n) => [n, 0]));
  const missing = new Map<string, Hole[]>();
  /** Écrit ces lignes ; celles que la structure refuse laissent un trou. */
  const put = (name: string, rows: readonly TableRow[], holes: Hole[]): void =>
    target.transaction(() => {
      for (const row of rows) {
        try {
          writers.get(name)!.write(row);
          counts.set(name, counts.get(name)! + 1);
        } catch (e) {
          if (!refused(e)) throw e;
          holes.push({ after: null, upTo: null });
        }
      }
    });
  for (const [i, name] of names.entries()) {
    const root = roots.get(name)?.root;
    const holes: Hole[] = root === undefined ? [{ after: null, upTo: null }] : [];
    let batch: TableRow[] = [];
    for (const row of root === undefined ? [] : reader.rows(root, holes)) {
      if (batch.push(row) < BATCH) continue;
      put(name, batch, holes);
      batch = [];
      yield i / names.length;
    }
    put(name, batch, holes);
    if (holes.length > 0) missing.set(name, holes);
    yield (i + 1) / names.length;
  }
  const sequence = roots.get('sqlite_sequence');
  const setSequence = (rows: Iterable<TableRow>) => {
    for (const { values } of rows) target.run('UPDATE sqlite_sequence SET seq = max(seq, ?) WHERE name = ?', values[1], values[0]);
  };
  if (sequence) setSequence(reader.rows(sequence.root, []));

  /** Entrées de l'index d'une table, s'il se lit en entier. */
  const cited = new Map<string, CitedRows | null>();
  const citedBy = (table: string): CitedRows | null => {
    const known = cited.get(table);
    if (known !== undefined) return known;
    let found: CitedRows | null = null;
    for (const index of indexes.get(table) ?? []) {
      const columns = target.all<{ name: string | null }>(`PRAGMA index_info(${quoteIdent(index.name)})`).flatMap((c) => c.name ?? []);
      const entries = [...reader.entries(index.root)];
      if (columns.length === 0 || !entries.every((e) => e?.length === columns.length + 1)) continue;
      found = { columns, rows: new Map(entries.map((e) => [BigInt(e!.at(-1) as number | bigint), e!])) };
      break;
    }
    cited.set(table, found);
    return found;
  };

  // Morceaux détachés : la page qui menait à eux est perdue. Chacun est rendu à sa table seulement si une seule peut être la sienne.
  const rootless = names.filter((n) => !roots.has(n)).length + (sequence ? 0 : 1);
  const detached = missing.size > 0 ? reader.orphans() : [];
  const inside: Hole[] = [];
  let unplaced = 0;
  for (const root of detached) {
    const rows = [...reader.rows(root, inside)];
    yield 1;
    if (rows.length === 0) continue;
    if (!sequence && rows.every(({ values }) => values.length === 2 && counts.has(String(values[0])) && typeof values[1] === 'number')) {
      setSequence(rows);
      continue;
    }
    const [from, to] = [BigInt(rows[0]!.rowid), BigInt(rows.at(-1)!.rowid)];
    const fits = (name: string, holes: readonly Hole[]) =>
      holes.some((h) => (h.after === null || h.after < from) && (h.upTo === null || to <= h.upTo)) &&
      rows.every((r) => writers.get(name)!.suits(r, citedBy(name))) &&
      accepted(target, () => rows.forEach((r) => writers.get(name)!.write(r)));
    const possible = [...missing].filter(([name, holes]) => fits(name, holes));
    if (possible.length === 1) put(possible[0]![0], rows, []);
    else unplaced += rows.length;
  }
  // Seules des tables dont la place était perdue manquaient, et chacune a retrouvé son morceau : rien n'y manque.
  const located = [...missing.keys()].every((n) => !roots.has(n)) && detached.length === rootless && inside.length === 0 && unplaced === 0;

  const tables = names.map((name): FilledTable => {
    const read = counts.get(name)!;
    if (located || !missing.has(name)) return { name, read, expected: read, whole: true };
    const expected = citedBy(name)?.rows.size ?? null;
    return { name, read, expected, whole: expected !== null && expected <= read };
  });
  return {
    tables,
    unplaced,
    lostKeys: (table) => {
      const index = (indexes.get(table) ?? []).find((p) => p.name === `sqlite_autoindex_${table}_1`);
      if (!missing.has(table) || !index) return [];
      const columns = target.all<{ name: string }>(`PRAGMA index_info(${quoteIdent(index.name)})`).map((c) => c.name);
      const kept = `SELECT 1 AS x FROM ${quoteIdent(table)} WHERE ${columns.map((c) => `${quoteIdent(c)} IS ?`).join(' AND ')}`;
      return [...reader.entries(index.root)].flatMap((entry) => {
        const key = entry?.slice(0, columns.length);
        return key?.length === columns.length && !target.get(kept, ...key) ? [key] : [];
      });
    },
    triggers,
  };
}

/** Vrai si la table accepterait ces lignes ; rien n'est gardé. */
function accepted(db: Db, write: () => void): boolean {
  const undo = new Error('essai');
  try {
    db.transaction(() => {
      write();
      throw undo;
    });
    return true;
  } catch (e) {
    if (e === undo) return true;
    if (refused(e)) return false;
    throw e;
  }
}

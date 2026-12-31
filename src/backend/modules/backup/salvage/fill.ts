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

/** Tables et index du fichier ; ceux d'une page perdue manquent, et `holes` compte ces pages. */
function schemaOf(reader: PageReader): { placed: Placed[]; holes: number } {
  const holes: Hole[] = [];
  const rows = [...reader.rows(1, holes)];
  // Page de tête perdue : les pages qui en partaient se reconnaissent à leur contenu.
  if (holes.length > 0) for (const root of reader.orphans()) if (reader.first(root)?.values.length === 5 && placedOf(reader.first(root)!)) rows.push(...reader.rows(root, holes));
  return { placed: rows.flatMap((r) => placedOf(r) ?? []), holes: holes.length };
}

/**
 * Migrations que la base avait reçues. Quand ni leur carnet ni son index ne les disent toutes, elles se reconnaissent à la structure du fichier :
 * une migration est faite si un texte qu'elle a écrit s'y trouve, pas faite si un texte qu'elle remplace s'y trouve encore. Sans l'un ni l'autre,
 * elle est crue faite quand des pages de la structure sont perdues : c'est le cas courant, une base ouverte par cette version-ci.
 */
function appliedOf(reader: PageReader, { placed, holes: lostPages }: { placed: readonly Placed[]; holes: number }, modules: readonly ModuleMigrations[], appVersion: string, now: string): ModuleMigrations[] {
  const known = new Set(modules.flatMap((m) => m.migrations.map((x) => x.id)));
  const table = placed.find((p) => p.type === 'table' && p.name === '_migrations');
  const index = placed.find((p) => p.name === 'sqlite_autoindex__migrations_1');
  const holes: Hole[] = [];
  const found = new Set<unknown>(table ? [...reader.rows(table.root, holes)].map((r) => r.values[0]) : []);
  const cited = index ? [...reader.entries(index.root)] : [null];
  for (const entry of cited) if (entry) found.add(entry[0]);
  const unknown = [...found].filter((id) => typeof id === 'string' && !known.has(id));
  if (unknown.length > 0) throw new PosError('WORKSPACE_TOO_NEW', 'Cet Espace de travail a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour, puis recommencez la récupération.', { unknownMigrations: unknown });
  const upTo = (end: (ids: readonly string[]) => number): ModuleMigrations[] => modules.map((m) => ({ module: m.module, migrations: m.migrations.slice(0, end(m.migrations.map((x) => x.id))) }));
  const afterFound = (ids: readonly string[]): number => ids.findLastIndex((id) => found.has(id)) + 1;
  if ((!table || holes.length > 0) && cited.includes(null)) {
    const texts = new Set(placed.map((p) => p.sql));
    const undone = new Set<string>();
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
            for (const sql of before) if (!after.has(sql) && texts.has(sql)) undone.add(x.id);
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
    const guessed = upTo((ids) => {
      const refuted = ids.findIndex((id) => undone.has(id));
      return Math.max(afterFound(ids), lostPages === 0 ? 0 : refuted < 0 ? ids.length : refuted);
    });
    // Un module peut s'appuyer sur la migration d'un autre : un point d'arrêt où elles ne se jouent pas n'a jamais existé.
    const trial = new SqliteDb(':memory:');
    try {
      migrate(trial, guessed, appVersion, now);
      return guessed;
    } catch {
      return [...modules];
    } finally {
      trial.close();
    }
  }
  return upTo(afterFound);
}

interface Column {
  name: string;
  type: string;
  pk: number;
}
const columnsIn = (db: Db, table: string): Column[] => db.all<Column>(`PRAGMA table_info(${quoteIdent(table)})`);

/**
 * Vrai seulement pour une définition par liste de colonnes « CREATE TABLE [IF NOT EXISTS] [schéma.]nom ( … ) » : juste après le
 * nom vient une parenthèse, pas « AS … » (une table bâtie à partir d'une requête, qui ferait calculer la base). L'analyse saute
 * les blancs et les commentaires et respecte les guillemets du nom (`"`, `` ` ``, `[`), pour qu'une parenthèse cachée dans le nom
 * ou dans un commentaire ne fasse pas prendre une requête pour une liste de colonnes.
 */
function columnListTable(sql: string): boolean {
  let i = 0;
  const n = sql.length;
  const skip = (): void => {
    for (;;) {
      while (i < n && /\s/.test(sql[i]!)) i++;
      if (sql[i] === '-' && sql[i + 1] === '-') {
        i += 2;
        while (i < n && sql[i] !== '\n') i++;
      } else if (sql[i] === '/' && sql[i + 1] === '*') {
        i += 2;
        while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
        i += 2;
      } else return;
    }
  };
  const keyword = (): string => {
    const start = i;
    while (i < n && /[A-Za-z_]/.test(sql[i]!)) i++;
    return sql.slice(start, i).toLowerCase();
  };
  /** Consomme un identifiant quoté ou nu ; faux si un guillemet n'est pas refermé (texte malformé). */
  const name = (): boolean => {
    const q = sql[i];
    if (q === '"' || q === '`') {
      for (i++; i < n; i++) {
        if (sql[i] === q) {
          if (sql[i + 1] === q) i++; // guillemet doublé dans le nom
          else return !!(i++, true);
        }
      }
      return false;
    }
    if (q === '[') {
      for (i++; i < n && sql[i] !== ']'; i++);
      return sql[i] === ']' ? !!(i++, true) : false;
    }
    const start = i;
    while (i < n && /[A-Za-z0-9_$]/.test(sql[i]!)) i++;
    return i > start;
  };
  skip();
  if (keyword() !== 'create') return false;
  skip();
  if (keyword() !== 'table') return false;
  skip();
  const save = i;
  if (keyword() === 'if') {
    skip();
    if (keyword() !== 'not') return false;
    skip();
    if (keyword() !== 'exists') return false;
    skip();
  } else i = save;
  if (!name()) return false;
  skip();
  if (sql[i] === '.') {
    i++;
    skip();
    if (!name()) return false;
    skip();
  }
  return sql[i] === '(';
}

/** Colonnes de la table dans le fichier abîmé : celles de la même table neuve, sauf si son texte en dit d'autres. Exporté pour l'essai. */
export function sourceColumns(scratch: Db, target: Db, table: string, sql: string | null): string[] {
  const own = columnsIn(target, table).map((c) => c.name);
  const flat = (text: string | undefined | null) => text?.replace(/\s+/g, ' ');
  if (sql === null || flat(sql) === flat(target.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", table)?.sql) || !/^CREATE TABLE\b/i.test(sql)) return own;
  // On ne rejoue qu'une définition par liste de colonnes. Une table « … AS SELECT » (CTAS) ferait exécuter une requête du fichier
  // abîmé, dont le coût n'est pas borné par la règle « une seule instruction » (une sous-requête récursive sans limite ne rendrait
  // jamais la main) ; ses colonnes ne sont d'ailleurs pas déclarées. On retombe alors sur celles de la table neuve. Une liste de
  // colonnes, elle, ne fait qu'écrire au catalogue (les expressions ne sont pas évaluées ici).
  if (!columnListTable(sql)) return own;
  try {
    // Une seule instruction, sans requête : `run` refuse la suite, `exec` la jouerait.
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

/** Refus dû à la ligne : contrainte, type, ou index calculé qui ne sait pas la lire (`SQLITE_ERROR`, « malformed JSON »). Pas un disque plein. */
const refused = (e: unknown): boolean => /^SQLITE_(CONSTRAINT|MISMATCH$|ERROR$|TOOBIG$)/.test(String((e as { code?: unknown } | null)?.code));

/** Tables tenues par SQLite ou par `migrate` : rien de la personne. */
const OWN_TABLE = /^(sqlite_|_migrations$)/;

/** Lignes écrites d'un geste : au-delà, la main est rendue. */
const BATCH = 2000;

/**
 * Un pas par lot de lignes ; la valeur rendue est la part faite, de 0 à 1. `wiped` : dans cette base, une page mise au rebut a toujours été
 * vidée ; un morceau détaché n'y est donc jamais un ancien contenu.
 */
export function* fillFrom(reader: PageReader, target: SqliteDb, modules: readonly ModuleMigrations[], appVersion: string, now: string, wiped: boolean): Generator<number, Filled> {
  const schema = schemaOf(reader);
  const { placed } = schema;
  const roots = new Map(placed.flatMap((p) => (p.type === 'table' ? [[p.name, p] as const] : [])));
  const indexes = new Map<string, Placed[]>();
  // Un index partiel ne cite qu'une partie des lignes.
  for (const p of placed) if (p.type === 'index' && !/\bWHERE\b/i.test(p.sql ?? '')) pushTo(indexes, p.table, p);

  target.exec('PRAGMA foreign_keys = OFF');
  migrate(target, appliedOf(reader, schema, modules, appVersion, now), appVersion, now);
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
  let unplaced = 0;
  // Les autres tables du fichier : celles de SQLite et des migrations, et une table que cette version ne connaît pas, dont les lignes sont comptées.
  for (const [name, { root }] of roots) {
    if (counts.has(name)) continue;
    const rows = [...reader.rows(root, [])].length;
    if (!OWN_TABLE.test(name)) unplaced += rows;
  }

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
  const migrationIds = new Set<unknown>(modules.flatMap((m) => m.migrations.map((x) => x.id)));
  /** Morceau de la structure ou du carnet des migrations : rien de la personne. */
  const own = ({ values }: TableRow): boolean => values.length === 5 && (SCHEMA_TYPES.has(values[0]) || migrationIds.has(values[0]));
  const inside: Hole[] = [];
  for (const root of missing.size > 0 ? reader.orphans() : []) {
    const rows = [...reader.rows(root, inside)];
    yield 1;
    if (rows.length === 0 || rows.every(own)) continue;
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
    // Liste des pages au rebut perdue : ce morceau est peut-être un vieux contenu. Il ne revient que si l'index de la table le cite.
    if (possible.length === 1 && (wiped || reader.freeListWhole || citedBy(possible[0]![0]) !== null)) put(possible[0]![0], rows, []);
    else unplaced += rows.length;
  }
  // Seules des pages de la structure manquaient, et chaque morceau a retrouvé sa table : aucune ligne n'est perdue.
  const located = [...missing.keys()].every((n) => !roots.has(n)) && schema.holes >= reader.damaged.size && reader.declared <= reader.pages && inside.length === 0 && unplaced === 0;

  /**
   * Un index entier et sa table ne disent pas la même chose : l'une de leurs pages, pourtant bien signée, est restée à un état ancien (écriture
   * perdue lors d'une coupure). Rien ne dit laquelle.
   */
  function* disagrees(table: string): Generator<number, boolean> {
    for (const index of indexes.get(table) ?? []) {
      const columns = target.all<{ name: string | null }>(`PRAGMA index_info(${quoteIdent(index.name)})`).map((c) => c.name);
      if (columns.length === 0 || columns.includes(null)) continue;
      const there = `SELECT 1 AS x FROM ${quoteIdent(table)} WHERE rowid = ?${columns.map((c) => ` AND ${quoteIdent(c!)} IS ?`).join('')}`;
      let entries = 0;
      let [readable, odd] = [true, false];
      for (const entry of reader.entries(index.root)) {
        readable = entry?.length === columns.length + 1;
        if (!readable || odd) break;
        odd = !target.get(there, entry!.at(-1)!, ...entry!.slice(0, -1));
        if (++entries % BATCH === 0) yield 1;
      }
      if (readable && (odd || entries !== counts.get(table))) return true;
    }
    return false;
  }
  const tables: FilledTable[] = [];
  for (const name of names) {
    const read = counts.get(name)!;
    if (located || !missing.has(name)) {
      const whole = !(yield* disagrees(name));
      tables.push({ name, read, expected: whole ? read : null, whole });
    } else {
      const expected = citedBy(name)?.rows.size ?? null;
      tables.push({ name, read, expected, whole: expected !== null && expected <= read });
    }
    yield 1;
  }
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

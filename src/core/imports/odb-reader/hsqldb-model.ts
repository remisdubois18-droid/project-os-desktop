/**
 * Contenu d'une base HSQLDB 1.8 retrouvé depuis ses fichiers `script` et `log` (D-751). Une base enregistrée pendant qu'elle est
 * ouverte dans LibreOffice n'a souvent que son journal : les instructions y sont relues dans l'ordre. Aucune n'est exécutée.
 * Une instruction qui changerait une table et que ce fichier ne connaît pas arrête la lecture : jamais de données devinées.
 * Seules les lignes de la table demandée sont gardées.
 */
import { fail } from './errors';
import { SqlReader, type SqlToken } from './sql';
import type { RawColumn, RawValue } from './table';
import { kindOf, UNUSABLE, withoutPadding } from './table';
import { dateTime, decimalLiteral } from './values';

/** Lignes gardées en mémoire pendant la lecture ; la table finale doit tenir dans la limite d'un import. */
const MAX_LIVE_ROWS = 100_000;
const TYPES: Record<string, string> = {
  INTEGER: 'INTEGER', INT: 'INTEGER', IDENTITY: 'INTEGER', DOUBLE: 'DOUBLE', FLOAT: 'FLOAT', REAL: 'REAL', VARCHAR: 'VARCHAR', VARCHAR_IGNORECASE: 'VARCHAR',
  CHAR: 'CHAR', CHARACTER: 'CHAR', LONGVARCHAR: 'LONGVARCHAR', DATE: 'DATE', TIME: 'TIME', TIMESTAMP: 'TIMESTAMP', DATETIME: 'TIMESTAMP',
  DECIMAL: 'DECIMAL', NUMERIC: 'NUMERIC', BIT: 'BOOLEAN', BOOLEAN: 'BOOLEAN', TINYINT: 'TINYINT', SMALLINT: 'SMALLINT', BIGINT: 'BIGINT',
  BINARY: 'BINARY', VARBINARY: 'VARBINARY', LONGVARBINARY: 'LONGVARBINARY', OTHER: 'OBJECT', OBJECT: 'OBJECT',
};

interface Column extends RawColumn {
  notNull: boolean;
  default: SqlToken[];
  /** Longueur déclarée d'un texte. */
  length?: number;
}
export interface HsqldbTable {
  /** Rang de création : il suit la table même si elle change de nom. */
  serial: number;
  schema: string;
  name: string;
  kind: 'local' | 'external' | 'temporary';
  columns: Column[];
  key: string[];
  keyName: string | null;
  /** Position, dans `data`, de la racine de l'index principal, et nombre d'index ; `null` pour une table sans ligne enregistrée. */
  root: { position: number; indexes: number } | null;
}
type Undo = () => void;

/** Lignes vivantes de la table demandée, dans leur ordre, et retrouvées par valeur pour les effacements. */
class Rows {
  private readonly live = new Map<number, RawValue[]>();
  private next = 0;
  private found: { columns: string; byKey: Map<string, Set<number>> } | null = null;

  private keyOf = (row: RawValue[], columns: readonly number[]): string => JSON.stringify(columns.map((c) => row[c]));
  put(row: RawValue[], id = this.next++): Undo {
    if (this.live.size >= MAX_LIVE_ROWS) fail('rows');
    this.live.set(id, row);
    if (this.found) this.index(id, row, this.found.columns.split(',').map(Number), this.found.byKey);
    return () => void this.remove(id);
  }
  private index(id: number, row: RawValue[], columns: number[], byKey: Map<string, Set<number>>): void {
    const key = this.keyOf(row, columns);
    const same = byKey.get(key);
    if (same) same.add(id);
    else byKey.set(key, new Set([id]));
  }
  private remove(id: number): Undo {
    const row = this.live.get(id)!;
    this.live.delete(id);
    if (this.found) this.found.byKey.get(this.keyOf(row, this.found.columns.split(',').map(Number)))?.delete(id);
    return () => void this.put(row, id);
  }
  /** Efface la première ligne qui porte ces valeurs. */
  drop(columns: number[], values: RawValue[]): Undo {
    const signature = columns.join(',');
    if (this.found?.columns !== signature) {
      const byKey = new Map<string, Set<number>>();
      for (const [id, row] of this.live) this.index(id, row, columns, byKey);
      this.found = { columns: signature, byKey };
    }
    const id = this.found.byKey.get(JSON.stringify(values))?.values().next().value;
    return id === undefined ? fail('journal') : this.remove(id);
  }
  /** Change la forme de toutes les lignes (colonne ajoutée, ôtée ou convertie). */
  reshape(change: (row: RawValue[]) => void): void {
    this.found = null;
    for (const row of this.live.values()) change(row);
  }
  get size(): number {
    return this.live.size;
  }
  list(): RawValue[][] {
    return [...this.live].sort(([a], [b]) => a - b).map(([, row]) => row);
  }
}

interface Session {
  schema: string;
  /** Changements non validés, à défaire ; `null` quand chaque instruction est validée d'elle-même. */
  pending: Undo[] | null;
}
const PUBLIC = 'PUBLIC';
export const shownName = (schema: string, name: string): string => (schema === PUBLIC ? name : `${schema}.${name}`);

export class HsqldbModel {
  readonly tables = new Map<string, HsqldbTable>();
  readonly views = new Map<string, string>();
  readonly rows = new Rows();
  /** Vrai dès qu'une instruction a changé les lignes de la table demandée : leur ordre est alors à refaire. */
  changed = false;
  private sessions = new Map<number, Session>();
  private current = 0;

  private created = 0;

  /** `wanted` : rang de création de la table dont les lignes sont gardées, connu par une première lecture sans ligne. */
  constructor(private readonly wanted: number | null) {}

  private id = (schema: string, name: string): string => JSON.stringify([schema, name]);
  private isWanted = (table: HsqldbTable): boolean => table.serial === this.wanted;
  private session(): Session {
    let s = this.sessions.get(this.current);
    if (!s) {
      if (this.sessions.size > 10_000) return fail('limits');
      this.sessions.set(this.current, (s = { schema: PUBLIC, pending: null }));
    }
    return s;
  }
  private commit(): void {
    const s = this.session();
    if (s.pending) s.pending = [];
  }
  private rollback(s: Session): void {
    for (const undo of (s.pending ?? []).reverse()) undo();
    if (s.pending) s.pending = [];
  }
  /** Fin du fichier : HSQLDB ferme les sessions et abandonne ce qui n'était pas validé. */
  finish(): void {
    for (const s of this.sessions.values()) this.rollback(s);
    this.sessions = new Map();
    this.current = 0;
  }
  private record(undo: Undo): void {
    this.changed = true;
    this.session().pending?.push(undo);
  }

  private qualified(sql: SqlReader): { schema: string; name: string } {
    const first = sql.name();
    return sql.sign('.') ? { schema: first, name: sql.name() } : { schema: this.session().schema, name: first };
  }
  private table(sql: SqlReader): HsqldbTable {
    const { schema, name } = this.qualified(sql);
    return this.tables.get(this.id(schema, name)) ?? fail('journal');
  }
  private column(table: HsqldbTable, name: string): number {
    const at = table.columns.findIndex((c) => c.name === name);
    return at < 0 ? fail('journal') : at;
  }

  run(line: string): void {
    const marked = /^\/\*C(\d{1,9})\*\//.exec(line);
    if (marked) this.current = Number(marked[1]);
    const sql = new SqlReader(marked ? line.slice(marked[0].length) : line);
    const verb = sql.name();
    switch (verb) {
      case 'INSERT': return this.insert(sql);
      case 'DELETE': return this.remove(sql);
      case 'CREATE': return this.create(sql);
      case 'DROP': return this.drop(sql);
      case 'ALTER': return this.alter(sql);
      case 'SET': return this.set(sql);
      case 'COMMIT': return this.commit();
      case 'ROLLBACK':
        sql.word('WORK');
        sql.end(); // Un retour à un point intermédiaire n'est pas suivi : refus.
        return this.rollback(this.session());
      case 'DISCONNECT':
        this.rollback(this.session());
        this.sessions.delete(this.current);
        return;
      // Droits et sessions : aucun effet sur les données.
      case 'CONNECT': case 'GRANT': case 'REVOKE': case 'SAVEPOINT': case 'RELEASE': case 'CHECKPOINT': return;
      default: return fail('journal');
    }
  }

  private value(sql: SqlReader, type: string): RawValue {
    if (sql.word('NULL')) return null;
    if (sql.word('TRUE')) return 'true';
    if (sql.word('FALSE')) return 'false';
    const minus = sql.sign('-');
    const token = sql.next();
    if (token.kind === 'number') {
      const text = (minus ? '-' : '') + token.value;
      if (sql.sign('/')) {
        sql.need(sql.next().kind === 'number');
        return UNUSABLE; // Infini ou valeur indéfinie, écrits comme une division par zéro.
      }
      const kind = kindOf(type);
      if (kind === 'integer') return /^-?\d+$/.test(text) ? BigInt(text).toString() : fail('journal');
      if (kind === 'float') return String(Number(text));
      if (kind === 'decimal') return decimalLiteral(text) ?? UNUSABLE;
      return fail('journal');
    }
    if (minus || token.kind !== 'text') return fail('journal');
    if (type === 'DATE') return /^\d{4}-\d{2}-\d{2}$/.test(token.value) ? dateTime(token.value, '00:00:00') : UNUSABLE;
    if (type === 'TIMESTAMP') {
      const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?$/.exec(token.value);
      return m ? dateTime(m[1]!, m[2]!, m[3]) : UNUSABLE;
    }
    const kind = kindOf(type);
    return kind === undefined || kind === 'text' ? token.value : fail('journal');
  }

  private insert(sql: SqlReader): void {
    sql.need(sql.word('INTO'));
    const table = this.table(sql);
    if (!this.isWanted(table)) return;
    sql.need(sql.word('VALUES') && sql.sign('('));
    const row = table.columns.map((c, i) => {
      if (i) sql.need(sql.sign(','));
      return this.value(sql, c.type);
    });
    sql.need(sql.sign(')'));
    sql.end();
    this.record(this.rows.put(row));
  }

  private remove(sql: SqlReader): void {
    sql.need(sql.word('FROM'));
    const table = this.table(sql);
    if (!this.isWanted(table)) return;
    sql.need(sql.word('WHERE'));
    const columns: number[] = [];
    const values: RawValue[] = [];
    do {
      const at = this.column(table, sql.name());
      if (columns.includes(at)) return fail('journal');
      columns.push(at);
      if (sql.word('IS')) { sql.need(sql.word('NULL')); values.push(null); }
      else { sql.need(sql.sign('=')); values.push(this.value(sql, table.columns[at]!.type)); }
    } while (sql.word('AND'));
    sql.end();
    // HSQLDB désigne une ligne par sa clé, ou par toutes ses colonnes sans clé.
    if (columns.length !== (table.key.length || table.columns.length)) return fail('journal');
    this.record(this.rows.drop(columns, values));
  }

  private columnDefinition(sql: SqlReader, name: string, table: HsqldbTable): Column {
    const written = sql.name();
    let type = Object.hasOwn(TYPES, written) ? TYPES[written]! : fail('journal');
    if (type === 'CHAR' && sql.word('VARYING')) type = 'VARCHAR';
    if (type === 'DOUBLE') sql.word('PRECISION');
    let precision: number | undefined, scale: number | undefined;
    if (sql.sign('(')) {
      precision = sql.integer();
      if (sql.sign(',')) scale = sql.integer();
      sql.need(sql.sign(')'));
    }
    const column: Column = { name, type, nullable: true, notNull: false, default: [], ...(kindOf(type) === 'decimal' ? { precision, scale: scale ?? 0 } : {}), ...(kindOf(type) === 'text' && precision ? { length: precision } : {}) };
    let key = written === 'IDENTITY';
    for (;;) {
      const token = sql.peek();
      if (token.kind === 'end' || (token.kind === 'sign' && (token.value === ',' || token.value === ')')) || (token.kind === 'word' && token.value === 'BEFORE')) break;
      if (sql.word('DEFAULT')) {
        // Un signe et un nombre, un texte, un mot (`CURRENT_DATE`) ou une fonction sans argument (`NOW()`).
        if (sql.sign('-')) column.default.push({ kind: 'sign', value: '-' });
        column.default.push(sql.next());
        if (sql.sign('(')) { sql.need(sql.sign(')')); column.default.push({ kind: 'sign', value: '()' }); }
      } else if (sql.word('GENERATED')) {
        sql.need(sql.word('BY') && sql.word('DEFAULT') && sql.word('AS') && sql.word('IDENTITY'));
        if (sql.sign('(')) {
          sql.need(sql.word('START') && sql.word('WITH'));
          sql.integer();
          if (sql.sign(',')) { sql.need(sql.word('INCREMENT') && sql.word('BY')); sql.integer(); }
          sql.need(sql.sign(')'));
        }
        key = true;
      } else if (sql.word('IDENTITY')) key = true;
      else if (sql.word('NOT')) { sql.need(sql.word('NULL')); column.notNull = true; }
      else if (sql.word('PRIMARY')) { sql.need(sql.word('KEY')); key = true; }
      else sql.need(sql.word('NULL'));
    }
    if (key && !table.key.includes(name)) {
      if (table.key.length) return fail('journal');
      table.key = [name];
    }
    return column;
  }

  /** Contrainte de table : seule la clé principale compte ; le reste est passé jusqu'à la virgule ou la parenthèse suivante. */
  private constraint(sql: SqlReader, table: HsqldbTable): void {
    const named = sql.word('CONSTRAINT') ? this.qualified(sql).name : null;
    if (sql.word('PRIMARY')) {
      sql.need(sql.word('KEY') && sql.sign('('));
      const key: string[] = [];
      do key.push(sql.name()); while (sql.sign(','));
      sql.need(sql.sign(')') && !table.key.length);
      for (const k of key) this.column(table, k);
      table.key = key;
      table.keyName = named;
      return;
    }
    sql.need(['FOREIGN', 'UNIQUE', 'CHECK'].some((w) => sql.word(w)));
    for (let depth = 0; ; ) {
      const token = sql.peek();
      if (token.kind === 'end') { if (depth) fail('journal'); return; }
      if (token.kind === 'sign') {
        if (depth === 0 && (token.value === ',' || token.value === ')')) return;
        if (token.value === '(') depth += 1;
        if (token.value === ')') depth -= 1;
      }
      sql.next();
    }
  }

  private create(sql: SqlReader): void {
    this.commit();
    let kind: HsqldbTable['kind'] = 'local';
    if (sql.word('GLOBAL')) { sql.need(sql.word('TEMPORARY')); kind = 'temporary'; }
    else if (sql.word('TEMPORARY') || sql.word('TEMP')) kind = 'temporary';
    else if (sql.word('TEXT')) kind = 'external';
    else if (!sql.word('CACHED')) sql.word('MEMORY');
    if (kind === 'temporary') sql.word('MEMORY');
    if (sql.word('TABLE')) {
      const table: HsqldbTable = { serial: this.created++, ...this.qualified(sql), kind, columns: [], key: [], keyName: null, root: null };
      const id = this.id(table.schema, table.name);
      if (this.tables.has(id) || this.tables.size >= 1000) return fail('journal');
      sql.need(sql.sign('('));
      do {
        const token = sql.peek();
        if (token.kind === 'word' && ['CONSTRAINT', 'PRIMARY', 'FOREIGN', 'UNIQUE', 'CHECK'].includes(token.value)) this.constraint(sql, table);
        else {
          const name = sql.name();
          if (table.columns.some((c) => c.name === name)) return fail('journal');
          table.columns.push(this.columnDefinition(sql, name, table));
          if (table.columns.length > 2000) return fail('limits');
        }
      } while (sql.sign(','));
      sql.need(sql.sign(')'));
      if (kind !== 'temporary') sql.end();
      this.tables.set(id, table);
      return;
    }
    if (sql.word('VIEW')) {
      const { schema, name } = this.qualified(sql);
      if (this.views.size >= 1000) return fail('limits');
      this.views.set(this.id(schema, name), shownName(schema, name));
      return;
    }
    // Sans effet sur les lignes : index, séquences, comptes, noms de fonctions, déclencheurs (jamais lancés).
    sql.need(['UNIQUE', 'INDEX', 'SEQUENCE', 'USER', 'ROLE', 'ALIAS', 'SCHEMA', 'TRIGGER'].some((w) => sql.word(w)));
  }

  private drop(sql: SqlReader): void {
    this.commit();
    if (sql.word('SCHEMA')) {
      const schema = sql.name();
      for (const [id, table] of [...this.tables]) if (table.schema === schema) this.tables.delete(id);
      for (const id of [...this.views.keys()]) if ((JSON.parse(id) as string[])[0] === schema) this.views.delete(id);
      return;
    }
    const view = sql.word('VIEW');
    if (!view && !sql.word('TABLE')) return sql.need(['INDEX', 'SEQUENCE', 'TRIGGER', 'USER', 'ROLE'].some((w) => sql.word(w)));
    let optional = sql.word('IF');
    if (optional) sql.need(sql.word('EXISTS'));
    const { schema, name } = this.qualified(sql);
    if (sql.word('IF')) { sql.need(sql.word('EXISTS')); optional = true; }
    if (!sql.word('CASCADE')) sql.word('RESTRICT');
    sql.end();
    const id = this.id(schema, name);
    if (!(view ? this.views : this.tables).delete(id) && !optional) fail('journal');
  }

  private set(sql: SqlReader): void {
    if (sql.word('SCHEMA')) { this.session().schema = sql.name(); return; }
    if (sql.word('AUTOCOMMIT')) {
      const on = sql.word('TRUE');
      sql.need(on || sql.word('FALSE'));
      this.session().pending = on ? null : [];
      return;
    }
    if (!sql.word('TABLE')) return; // Réglages du moteur (délai d'écriture, ordre alphabétique…) : sans effet sur les lignes.
    const table = this.table(sql);
    if (sql.word('INDEX')) {
      const roots = sql.next();
      sql.need(roots.kind === 'text' && /^-?\d{1,10}(?: -?\d{1,19}){1,1000}$/.test(roots.value));
      sql.end();
      const numbers = roots.value.split(' ');
      table.root = Number(numbers[0]) < 0 ? null : { position: Number(numbers[0]), indexes: numbers.length - 1 };
      return;
    }
    if (sql.word('SOURCE')) { table.kind = 'external'; return; }
    sql.need(sql.word('READONLY') || sql.word('READWRITE'));
  }

  /** Valeur mise dans les lignes déjà là quand une colonne s'ajoute. */
  private defaultValue(column: Column): RawValue {
    if (!column.default.length) return null;
    const quoted = column.default.map((t) => (t.kind === 'text' ? `'${t.value.replaceAll("'", "''")}'` : t.value)).join(' ');
    const sql = new SqlReader(quoted);
    const value = this.value(sql, column.type);
    sql.end();
    return this.fits(column, value) ? value : fail('journal');
  }

  /** Faux quand le moteur raccourcirait ou arrondirait cette valeur pour la ranger dans la colonne. */
  private fits(column: Column, value: RawValue): boolean {
    if (value === null || value === UNUSABLE) return true;
    if (kindOf(column.type) === 'text') return value.length <= (column.length ?? (column.type === 'CHAR' ? 1 : Infinity));
    if (kindOf(column.type) === 'decimal') return (value.split('.')[1]?.length ?? 0) <= (column.scale ?? 0);
    return true;
  }

  private alter(sql: SqlReader): void {
    this.commit();
    if (!sql.word('TABLE')) return sql.need(['INDEX', 'SEQUENCE', 'USER'].some((w) => sql.word(w)));
    const table = this.table(sql);
    const mine = this.isWanted(table);
    const reshape = (change: (row: RawValue[]) => void): void => {
      if (!mine) return;
      // Une autre session a des changements en attente, écrits pour l'ancienne forme de la table.
      if ([...this.sessions.values()].some((s) => s.pending?.length)) return fail('journal');
      if (this.rows.size) this.changed = true;
      this.rows.reshape(change);
    };
    if (sql.word('RENAME')) {
      sql.need(sql.word('TO'));
      const name = sql.name();
      sql.end();
      const id = this.id(table.schema, name);
      if (this.tables.has(id)) return fail('journal');
      this.tables.delete(this.id(table.schema, table.name));
      table.name = name;
      this.tables.set(id, table);
      return;
    }
    if (sql.word('ADD')) {
      const token = sql.peek();
      if (token.kind === 'word' && ['CONSTRAINT', 'PRIMARY', 'FOREIGN', 'UNIQUE', 'CHECK'].includes(token.value)) {
        this.constraint(sql, table);
        return sql.end();
      }
      sql.word('COLUMN');
      const name = sql.name();
      if (table.columns.some((c) => c.name === name)) return fail('journal');
      const column = this.columnDefinition(sql, name, table);
      const at = sql.word('BEFORE') ? this.column(table, sql.name()) : table.columns.length;
      sql.end();
      if (mine && this.rows.size && table.key.includes(name)) return fail('journal'); // Numéros donnés par le moteur.
      const value = mine && this.rows.size ? this.defaultValue(column) : null;
      table.columns.splice(at, 0, column);
      return reshape((row) => void row.splice(at, 0, value));
    }
    if (sql.word('DROP')) {
      if (sql.word('PRIMARY')) { sql.need(sql.word('KEY')); table.key = []; return; }
      if (sql.word('CONSTRAINT')) {
        const { name } = this.qualified(sql);
        if (name === table.keyName || name.startsWith('SYS_PK')) table.key = [];
        return;
      }
      sql.word('COLUMN');
      const at = this.column(table, sql.name());
      sql.end();
      const [gone] = table.columns.splice(at, 1);
      if (table.key.includes(gone!.name)) table.key = [];
      return reshape((row) => void row.splice(at, 1));
    }
    sql.need(sql.word('ALTER'));
    sql.word('COLUMN');
    const at = this.column(table, sql.name());
    const column = table.columns[at]!;
    if (sql.word('RENAME')) {
      sql.need(sql.word('TO'));
      const name = sql.name();
      if (table.columns.some((c) => c.name === name)) return fail('journal');
      table.key = table.key.map((k) => (k === column.name ? name : k));
      column.name = name;
      return sql.end();
    }
    if (sql.word('RESTART')) return;
    if (sql.word('DROP')) return sql.need(sql.word('DEFAULT'));
    if (sql.word('SET')) {
      if (sql.word('DEFAULT')) return;
      column.notNull = sql.word('NOT');
      sql.need(sql.word('NULL'));
      return sql.end();
    }
    // Autre type : les valeurs déjà là sont converties, seulement quand le résultat ne fait aucun doute.
    const changed = this.columnDefinition(sql, column.name, table);
    sql.end();
    table.columns[at] = changed;
    const [from, to] = [kindOf(column.type), kindOf(changed.type)];
    const same = from === to
      ? from === 'integer' || (from === 'text' && (column.type !== 'CHAR' || changed.type === 'CHAR')) || from === 'float' || from === 'boolean' || (from === 'decimal' && (changed.scale ?? 0) >= (column.scale ?? 0))
      : from === 'integer' && (to === 'text' || to === 'float');
    reshape((row) => {
      const value = row[at]!;
      if (value === null) return;
      if (!same || !this.fits(changed, column.type === 'CHAR' ? withoutPadding(value) : value)) return fail('journal');
      if (from === 'integer' && to === 'float') row[at] = String(Number(value));
    });
  }
}

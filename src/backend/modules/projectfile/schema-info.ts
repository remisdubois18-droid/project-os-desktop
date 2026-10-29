/**
 * Lecture du schéma d'une base SQLite (tables, colonnes, clés étrangères) : le fichier du projet ne liste jamais de colonne
 * en dur, il lit celles de la base qui le fabrique, puis celles de la base du receveur (F1A). Sans état, lecture seule.
 */
import type { Db } from '../../db/sqlite';

export interface ColumnInfo {
  name: string;
  type: string;
  notNull: boolean;
  /** Rang dans la clé primaire (0 : hors clé). */
  pk: number;
}

export interface ForeignKeyInfo {
  /** Colonne de la table. */
  from: string;
  /** Table visée. */
  table: string;
  /** Colonne visée (`null` : clé primaire de la table visée). */
  to: string | null;
}

export interface TableInfo {
  name: string;
  columns: ColumnInfo[];
  foreignKeys: ForeignKeyInfo[];
}

export type Schema = Map<string, TableInfo>;

type Reader = Pick<Db, 'all'>;

/** Tables ordinaires de la base (hors tables internes de SQLite), triées par nom. */
export function readSchema(db: Reader): Schema {
  const out: Schema = new Map();
  const names = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  for (const { name } of names) {
    // Colonnes cachées ou calculées exclues : on ne peut pas les insérer (`hidden` ≠ 0 dans `table_xinfo`).
    const columns = db
      .all<{ name: string; type: string; notnull: number; pk: number; hidden: number }>('SELECT name, type, "notnull", pk, hidden FROM pragma_table_xinfo(?)', name)
      .filter((c) => c.hidden === 0)
      .map((c) => ({ name: c.name, type: c.type, notNull: c.notnull === 1, pk: c.pk }));
    const foreignKeys = db.all<{ from: string; table: string; to: string | null }>('SELECT "from", "table", "to" FROM pragma_foreign_key_list(?)', name);
    out.set(name, { name, columns, foreignKeys });
  }
  return out;
}

/** Colonnes de clé primaire d'une table, dans l'ordre de la clé. */
export function primaryKeyOf(table: TableInfo): string[] {
  return table.columns.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
}

/** Vrai si la colonne a un type que le fichier ne sait pas écrire (binaire, ou type non scalaire déclaré). */
export function isBinaryType(type: string): boolean {
  return /blob/i.test(type);
}

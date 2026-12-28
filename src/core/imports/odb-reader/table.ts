/** Table lue, quel que soit le moteur, puis résultat rendu à la partie locale (qui le revérifie en entier). */
import { IMPORT_MAX_ROWS } from '../limits';
import { ODB_ENGINE_KINDS } from '../odb-kinds';
import type { TypedCell } from '../typed-table';
import type { IntegratedOdbResult } from '../odb';
import { fail } from './errors';

/** Valeur dans le lecteur : texte exact, ou `null` quand la base n'a rien. */
export type RawValue = string | null;
/** Une valeur que l'import ne sait pas porter (nombre infini, date hors du calendrier, texte trop long). */
export const UNUSABLE = '\u0000hors limites';

export interface RawColumn {
  name: string;
  /** Type du moteur, dans les mots de `ODB_ENGINE_KINDS` quand il est lisible. */
  type: string;
  nullable: boolean;
  precision?: number | undefined;
  scale?: number | undefined;
  calculated?: boolean;
}
export interface OdbRequest {
  /** Table à lire ; `null` : la première, par ordre alphabétique. */
  table: string | null;
  excluded: number[];
}
export type OdbTableEntry = IntegratedOdbResult['tables'][number];
type Diagnostic = IntegratedOdbResult['diagnostics'][number];

const MAX_TEXT = 1_048_576;
/** Nom de type montré quand une valeur au moins de la colonne ne peut pas être portée : la colonne est alors à laisser de côté. */
const OUT_OF_RANGE = 'valeurs hors limites';
/** Moitié de caractère sans l'autre : ce texte ne s'enregistrerait pas tel quel. */
const LONE_HALF = /\p{Surrogate}/u;
const FORMS: Record<string, RegExp> = {
  integer: /^-?\d{1,31}$/,
  decimal: /^-?\d+(?:\.\d+)?$/,
  float: /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/,
  boolean: /^(?:true|false)$/,
  'local-datetime': /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?$/,
};

/** Texte de longueur fixe sans les espaces que le moteur ajoute à la fin. */
export function withoutPadding(value: string): string {
  let end = value.length;
  while (end && value[end - 1] === ' ') end -= 1;
  return value.slice(0, end);
}

export const kindOf = (type: string): string | undefined => (Object.hasOwn(ODB_ENGINE_KINDS, type) ? ODB_ENGINE_KINDS[type as keyof typeof ODB_ENGINE_KINDS] : undefined);
const bounded = (n: number | undefined): n is number => n !== undefined && Number.isInteger(n) && n >= 0 && n <= 38;

export function checkTables(tables: OdbTableEntry[]): OdbTableEntry[] {
  if (tables.length > 500 || tables.some((t) => !t.name || t.name.length > 200)) return fail('limits');
  return tables.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
export const selectableTable = (tables: OdbTableEntry[], name: string | null): string => tables.find((t) => t.selectable && (name === null || t.name === name))?.name ?? fail('table');

export function tableResult(
  head: Pick<IntegratedOdbResult, 'engine' | 'databaseVersion' | 'fileFormat'>,
  tables: OdbTableEntry[],
  read: { name: string; columns: RawColumn[]; rows: RawValue[][]; warnings: { columnIndex: number; message: string }[] },
  excluded: readonly number[],
): IntegratedOdbResult {
  const diagnostics: Diagnostic[] = [];
  const result: IntegratedOdbResult = { protocol: 1, ...head, tables, table: read.name, columns: [], rows: [], diagnostics };
  const { name, columns, rows } = read;
  if (!columns.length) return fail('table');
  if (columns.length > 500 || columns.some((c) => !c.name || c.name.length > 200)) return fail('limits');
  if (rows.length > IMPORT_MAX_ROWS) return fail('rows');
  for (const warning of read.warnings) diagnostics.push({ code: 'VALUES_TO_CHECK', severity: 'warning', table: name, ...warning });
  let characters = 0;
  const kinds = columns.map((column, index) => {
    const kind = column.calculated ? undefined : kindOf(column.type);
    const form = kind && FORMS[kind];
    let usable = true;
    let nullable = column.nullable;
    for (const row of rows) {
      const value = row[index];
      if (value === undefined) return fail('corrupt');
      if (value === null) nullable = true;
      else if (!kind) continue;
      else {
        if (value === UNUSABLE || value.length > MAX_TEXT || (form && (!form.test(value) || value.length > 128)) || (kind === 'text' && LONE_HALF.test(value))) usable = false;
        else if ((characters += value.length) > 24 * 1024 * 1024) return fail('limits');
      }
    }
    const supported = !!kind && usable;
    result.columns.push({
      index, name: column.name, dataType: kind && !usable ? OUT_OF_RANGE : column.type, nullable,
      ...(bounded(column.precision) && column.precision > 0 ? { precision: column.precision } : {}),
      ...(bounded(column.scale) && bounded(column.precision) && column.precision > 0 ? { scale: column.scale } : {}),
      calculated: !!column.calculated, hyperlink: false, supported,
    });
    return supported ? kind : null;
  });
  rows.forEach((row, index) => {
    const cells = row.map((value, i): TypedCell => {
      if (excluded.includes(i)) return { kind: 'excluded', value: '' };
      const kind = kinds[i];
      if (!kind) return { kind: 'unsupported', value: '' };
      return value === null ? null : ({ kind, value } as TypedCell);
    });
    result.rows.push({ index, cells });
  });
  return result;
}

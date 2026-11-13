/** Strict Access envelope and physical-type validation around the shared typed table. */
import { z } from 'zod';
import { IMPORT_MAX_ROWS } from '../contracts/api/imports';
import { PosError } from '../contracts/errors';
import { typedColumnSchema, typedDiagnosticSchema, typedRowSchema, TYPED_IMPORT_MAX_OUTPUT_BYTES, type TypedCell } from './typed-table';
export { typedTableToCsv as accessTable, typedCellDisplay as accessCellDisplay, typedMappingDiagnostics as accessMappingDiagnostics } from './typed-table';

export const ACCESS_MAX_OUTPUT_BYTES = TYPED_IMPORT_MAX_OUTPUT_BYTES;
const name = z.string().min(1).max(200);
const result = z.strictObject({
  protocol: z.literal(1), engineVersion: z.literal('5.0.3'), fileFormat: z.enum(['V1997', 'GENERIC_JET4', 'V2000', 'V2003', 'V2007', 'V2010', 'V2016', 'V2019']),
  tables: z.array(z.strictObject({ name, kind: z.enum(['local', 'linked', 'linked-odbc']), selectable: z.boolean() })).max(500),
  table: name.nullable(), columns: z.array(typedColumnSchema).max(500),
  rows: z.array(typedRowSchema).max(IMPORT_MAX_ROWS),
  diagnostics: z.array(typedDiagnosticSchema).max(1000),
});
export type AccessCell = TypedCell;
export type AccessResult = z.infer<typeof result>;
const invalid = (): never => { throw new PosError('VALIDATION', 'Le lecteur Access a fourni un résultat incohérent. Rien n’est importé.', { reason: 'PROTOCOL_INVALID' }); };
const kinds: Record<string, NonNullable<AccessCell>['kind']> = {
  TEXT: 'text', MEMO: 'text', GUID: 'text', BOOLEAN: 'boolean', BYTE: 'integer', INT: 'integer', LONG: 'integer', BIG_INT: 'integer', MONEY: 'decimal', NUMERIC: 'decimal', FLOAT: 'float', DOUBLE: 'float', SHORT_DATE_TIME: 'local-datetime', EXT_DATE_TIME: 'local-datetime',
};

export function parseAccessResult(value: unknown, operation: 'tables' | 'export-table', excluded: readonly number[] = []): AccessResult {
  const read = result.safeParse(value);
  if (!read.success) return invalid();
  const r = read.data;
  if (new Set(r.tables.map((t) => t.name)).size !== r.tables.length || r.tables.some((t) => t.selectable !== (t.kind === 'local'))) return invalid();
  if (operation === 'tables') {
    if (r.table !== null || r.rows.length || r.columns.length) return invalid();
    return r;
  }
  if (r.table === null || !r.tables.some((t) => t.name === r.table && t.selectable) || !r.columns.length) return invalid();
  if (new Set(r.columns.map((c) => c.name)).size !== r.columns.length || excluded.some((i) => i >= r.columns.length || i < 0)) return invalid();
  for (const [i, c] of r.columns.entries()) if (c.index !== i || c.supported !== (!!kinds[c.dataType] && !c.calculated && !c.hyperlink)) return invalid();
  for (const [i, row] of r.rows.entries()) {
    if (row.index !== i || row.cells.length !== r.columns.length) return invalid();
    for (const [j, value] of row.cells.entries()) {
      const c = r.columns[j]!;
      if (excluded.includes(j)) { if (value?.kind !== 'excluded') return invalid(); }
      else if (!c.supported) { if (value?.kind !== 'unsupported') return invalid(); }
      else if (value !== null && value.kind !== kinds[c.dataType]) return invalid();
    }
  }
  return r;
}

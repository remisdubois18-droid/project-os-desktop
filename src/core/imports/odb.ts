/** ODB envelope. Cell conversion/loss rules are shared with Access, never a CSV round-trip. */
import { z } from 'zod';
import { PosError } from '../contracts/errors';
import { IMPORT_MAX_ROWS } from '../contracts/api/imports';
import { TYPED_IMPORT_MAX_OUTPUT_BYTES, typedColumnSchema, typedDiagnosticSchema, typedRowSchema } from './typed-table';

export const ODB_MAX_OUTPUT_BYTES = TYPED_IMPORT_MAX_OUTPUT_BYTES;
export const ODB_ENGINE_KINDS = {
  CHAR: 'text', VARCHAR: 'text', LONGVARCHAR: 'text',
  TINYINT: 'integer', SMALLINT: 'integer', INTEGER: 'integer', BIGINT: 'integer',
  NUMERIC: 'decimal', DECIMAL: 'decimal', REAL: 'float', FLOAT: 'float', DOUBLE: 'float',
  BOOLEAN: 'boolean', BIT: 'boolean', DATE: 'local-datetime', TIMESTAMP: 'local-datetime',
} as const;
const name = z.string().min(1).max(200);
const envelope = z.strictObject({
  protocol: z.literal(1), engine: z.enum(['libreoffice-hsqldb', 'libreoffice-firebird']),
  libreOfficeVersion: z.string().regex(/^25\.2\.\d+(?:\.\d+)*$/).max(40),
  databaseVersion: z.string().min(1).max(120), fileFormat: z.enum(['odb-hsqldb', 'odb-firebird']),
  tables: z.array(z.strictObject({ name, kind: z.enum(['local', 'view', 'external']), selectable: z.boolean() })).max(500),
  table: name.nullable(), columns: z.array(typedColumnSchema).max(500),
  rows: z.array(typedRowSchema).max(IMPORT_MAX_ROWS), diagnostics: z.array(typedDiagnosticSchema).max(1000),
});
export type OdbResult = z.infer<typeof envelope>;
/** Metadata forms actually reported by the qualified embedded drivers; unknown layouts stay unavailable. */
export function qualifiedOdbDatabaseVersion(engine: 'hsqldb' | 'firebird', version: string): boolean {
  return engine === 'hsqldb' ? version === '1.8.0' : /^4\.0\.\d+$/.test(version);
}
const invalid = (): never => { throw new PosError('VALIDATION', 'Le lecteur ODB a fourni un résultat incohérent. Rien n’est importé.', { reason: 'PROTOCOL_INVALID' }); };

export function parseOdbResult(value: unknown, operation: 'tables' | 'export-table', excluded: readonly number[] = []): OdbResult {
  const parsed = envelope.safeParse(value);
  if (!parsed.success) return invalid();
  const r = parsed.data;
  if (!qualifiedOdbDatabaseVersion(r.engine === 'libreoffice-hsqldb' ? 'hsqldb' : 'firebird', r.databaseVersion)) return invalid();
  if (r.fileFormat !== (r.engine === 'libreoffice-hsqldb' ? 'odb-hsqldb' : 'odb-firebird') ||
      new Set(r.tables.map((t) => t.name)).size !== r.tables.length ||
      r.tables.some((t) => t.selectable !== (t.kind === 'local'))) return invalid();
  if (operation === 'tables') {
    if (r.table !== null || r.rows.length || r.columns.length || excluded.length) return invalid();
    return r;
  }
  if (r.table === null || !r.tables.some((t) => t.name === r.table && t.selectable) || !r.columns.length ||
      new Set(r.columns.map((c) => c.name)).size !== r.columns.length ||
      new Set(excluded).size !== excluded.length || excluded.some((i) => !Number.isInteger(i) || i < 0 || i >= r.columns.length)) return invalid();
  for (const [i, c] of r.columns.entries()) {
    const kind = ODB_ENGINE_KINDS[c.dataType as keyof typeof ODB_ENGINE_KINDS];
    if (c.index !== i || c.hyperlink || c.supported !== (!!kind && !c.calculated)) return invalid();
  }
  for (const [i, row] of r.rows.entries()) {
    if (row.index !== i || row.cells.length !== r.columns.length) return invalid();
    for (const [j, cell] of row.cells.entries()) {
      const column = r.columns[j]!;
      if (excluded.includes(j)) { if (cell?.kind !== 'excluded') return invalid(); }
      else if (!column.supported) { if (cell?.kind !== 'unsupported') return invalid(); }
      else if (cell === null) { if (!column.nullable) return invalid(); }
      else if (cell.kind !== ODB_ENGINE_KINDS[column.dataType as keyof typeof ODB_ENGINE_KINDS]) return invalid();
    }
  }
  for (const d of r.diagnostics) {
    if (d.columnIndex !== undefined && d.columnIndex >= r.columns.length) return invalid();
    if (d.rowIndex !== undefined && d.rowIndex >= r.rows.length) return invalid();
  }
  return r;
}

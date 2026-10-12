/** Shared, pure typed-table values and loss checks. Reader-specific envelopes remain in their adapters. */
import { z } from 'zod';
import type { TypedImportDiagnostic, ImportColumn, ImportSettings, ImportTargetOption } from '../contracts/api/imports';
import { IMPORT_MAX_ROWS } from '../contracts/api/imports';
import type { CsvTable } from './csv';

export const TYPED_IMPORT_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

const name = z.string().min(1).max(200);
export const typedCellSchema = z.union([
  z.null(),
  z.strictObject({ kind: z.literal('text'), value: z.string().max(1_048_576) }),
  z.strictObject({ kind: z.literal('integer'), value: z.string().max(32).regex(/^-?\d+$/) }),
  z.strictObject({ kind: z.literal('decimal'), value: z.string().max(128).regex(/^-?\d+(?:\.\d+)?$/) }),
  z.strictObject({ kind: z.literal('float'), value: z.string().max(128).regex(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/).refine((v) => Number.isFinite(Number(v))) }),
  z.strictObject({ kind: z.literal('boolean'), value: z.enum(['true', 'false']) }),
  z.strictObject({ kind: z.literal('local-datetime'), value: z.string().max(64).regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?$/) }),
  z.strictObject({ kind: z.enum(['unsupported', 'excluded']), value: z.literal('') }),
]);
export const typedColumnSchema = z.strictObject({ index: z.number().int().min(0).max(499), name, dataType: z.string().min(1).max(40), nullable: z.boolean(), precision: z.number().int().min(0).max(38).optional(), scale: z.number().int().min(0).max(38).optional(), calculated: z.boolean(), hyperlink: z.boolean(), supported: z.boolean() });
export const typedDiagnosticSchema = z.strictObject({ code: z.string().min(1).max(80), severity: z.enum(['warning', 'error']), table: z.string().max(200), columnIndex: z.number().int().min(0).max(499).optional(), rowIndex: z.number().int().min(0).max(IMPORT_MAX_ROWS - 1).optional(), message: z.string().max(2000) });
export const typedRowSchema = z.strictObject({ index: z.number().int().min(0).max(IMPORT_MAX_ROWS - 1), cells: z.array(typedCellSchema).max(500) });

export type TypedCell = z.infer<typeof typedCellSchema>;
export type TypedImportCell = TypedCell;
/** Validated table payload only: no engine, file format, component identity or table-list claim. */
export interface TypedImportTable {
  table: string | null;
  columns: z.infer<typeof typedColumnSchema>[];
  rows: z.infer<typeof typedRowSchema>[];
}

/** Direct construction retains rows consisting entirely of NULL and does not confuse NULL with empty text. */
export function typedTableToCsv(r: TypedImportTable): CsvTable {
  return { headers: r.columns.map((c) => c.name), headerLine: 0, emptyLines: 0, issues: [], rows: r.rows.map((row) => ({ issue: null, line: row.index + 1, cells: row.cells.map((c) => c?.value ?? '') })) };
}

/** Decimal equality on the shortest Number representation; no rounding of high precision source decimals. */
function decimalKey(value: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(value);
  if (!m) return 'invalid';
  let digits = (m[2]! + (m[3] ?? '')).replace(/^0+/, '');
  if (!digits) return '0';
  let exponent = Number(m[4] ?? 0) - (m[3]?.length ?? 0);
  while (digits.endsWith('0')) { digits = digits.slice(0, -1); exponent++; }
  return `${m[1]}${digits}e${exponent}`;
}
export function typedCellDisplay(c: TypedCell): string {
  if (c === null) return 'NULL (valeur absente)';
  if (c.kind === 'excluded') return 'Colonne exclue';
  if (c.kind === 'unsupported') return 'Type non représentable';
  if (c.kind === 'text' && c.value === '') return 'Texte vide ("")';
  if (c.kind === 'text' && c.value.trim() === '') return `Espaces (${c.value.length})`;
  return c.value;
}

/** At most 100 cell errors plus schema errors: a refusal is global, never partial success. */
export function typedMappingDiagnostics(r: TypedImportTable, columns: ImportColumn[], targets: ImportTargetOption[], settings: ImportSettings): TypedImportDiagnostic[] {
  const errors: TypedImportDiagnostic[] = [];
  const add = (code: string, ci: number, message: string, rowIndex?: number) => errors.push({ code, severity: 'error', table: r.table ?? '', columnIndex: ci, ...(rowIndex === undefined ? {} : { rowIndex }), message });
  const explicit = settings.mapping?.length === r.columns.length;
  for (const [ci, c] of r.columns.entries()) {
    const mapped = columns[ci]?.target;
    if (!mapped) {
      if (!explicit || settings.mapping?.[ci] !== '') add('EXCLUSION_REQUIRED', ci, `Confirmez l’exclusion de la colonne « ${c.name} » dans les correspondances.`);
      continue;
    }
    if (!c.supported) { add('UNSUPPORTED_COLUMN', ci, `La colonne « ${c.name} » (${c.dataType}${c.calculated ? ', calculée' : ''}${c.hyperlink ? ', hyperlien' : ''}) n’est pas représentable : choisissez « Ne pas importer ».`); continue; }
    const target = targets.find((t) => t.key === mapped);
    for (const row of r.rows) {
      if (errors.length >= 100) break;
      const value = row.cells[ci];
      if (value === null || value === undefined) continue;
      const text = value.value;
      const at = `Table « ${r.table} », ligne ${row.index + 1}, colonne « ${c.name} » : `;
      if (value.kind === 'text' && text === '') add('EMPTY_TEXT_LOSS', ci, `${at}le texte vide serait confondu avec une valeur absente. Excluez cette colonne.`, row.index);
      else if (value.kind === 'text' && (text.trim() !== text || (target?.fieldType === 'longtext' && text.replace(/\r\n?/g, '\n') !== text))) add('WHITESPACE_LOSS', ci, `${at}des espaces ou fins de ligne seraient modifiés. Excluez cette colonne.`, row.index);
      else if ((value.kind === 'decimal' || value.kind === 'integer') && target?.fieldType === 'number') {
        const number = Number(text);
        if (!Number.isFinite(number) || (value.kind === 'integer' && !Number.isSafeInteger(number)) || decimalKey(String(number)) !== decimalKey(text)) add('NUMERIC_PRECISION_LOSS', ci, `${at}la précision du nombre serait perdue. Choisissez un champ texte ou excluez la colonne.`, row.index);
      } else if (value.kind === 'local-datetime' && target?.fieldType === 'date' && !/T00:00(?::00(?:\.0+)?)?$/.test(text)) add('DATETIME_LOSS', ci, `${at}l’heure serait perdue. Choisissez un champ texte ou excluez la colonne.`, row.index);
    }
  }
  return errors;
}

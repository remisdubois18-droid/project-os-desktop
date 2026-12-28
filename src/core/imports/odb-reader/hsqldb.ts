/**
 * Base HSQLDB 1.8 enregistrée dans un fichier LibreOffice (D-751). Fichiers : `script` (structure), `data` (lignes des tables,
 * reliées par un arbre), `backup` (la même chose compressée) et `log` (changements depuis le dernier rangement).
 * Règle du moteur : si `modified=yes`, repartir de `backup`, relire `script`, puis `log`. Sinon, `script` et `data` suffisent.
 */
import { IMPORT_MAX_ROWS } from '../limits';
import type { IntegratedOdbResult } from '../odb';
import { ByteReader, modifiedUtf8, signedInteger, toHex } from './binary';
import { fail } from './errors';
import { HsqldbModel, shownName, type HsqldbTable } from './hsqldb-model';
import { statements } from './sql';
import { checkTables, kindOf, selectableTable, tableResult, UNUSABLE, withoutPadding, type OdbRequest, type OdbTableEntry, type RawValue } from './table';
import { dateTime, javaDate, javaTime, javaTimestamp, plainDecimal } from './values';

export interface HsqldbFiles {
  properties?: Uint8Array | undefined;
  script?: Uint8Array | undefined;
  data?: Uint8Array | undefined;
  backup?: Uint8Array | undefined;
  log?: Uint8Array | undefined;
}
/** Taille développée la plus grande acceptée pour `backup`. */
const MAX_DATA_BYTES = 64 * 1024 * 1024;
/** Lignes suivies quand un journal peut encore en effacer. */
const MAX_WALKED_ROWS = 100_000;

function properties(bytes: Uint8Array | undefined): Map<string, string> {
  if (!bytes || bytes.length > 65_536) return fail('corrupt');
  const found = new Map<string, string>();
  for (const line of new TextDecoder('utf-8').decode(bytes).split(/\r?\n/)) {
    const m = /^([^#!=\s]+)=(.*)$/.exec(line.trim());
    if (m) found.set(m[1]!, m[2]!.trim());
  }
  return found;
}

async function inflated(bytes: Uint8Array): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = new Blob([Uint8Array.from(bytes)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_DATA_BYTES) break;
      parts.push(value);
    }
  } catch {
    return fail('corrupt');
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  if (size > MAX_DATA_BYTES) return fail('limits');
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.byteLength; }
  return all;
}

interface Shifted { columns: Set<number> }

function storedValue(input: ByteReader, type: string, column: number, shifted: Shifted): RawValue {
  if (input.u8() === 0) return null;
  const sized = (): Uint8Array => input.take(input.i32());
  switch (type) {
    case 'CHAR': case 'VARCHAR': case 'LONGVARCHAR': return modifiedUtf8(sized());
    case 'TINYINT': case 'SMALLINT': return String(input.i16());
    case 'INTEGER': return String(input.i32());
    case 'BIGINT': return input.i64().toString();
    case 'REAL': case 'FLOAT': case 'DOUBLE': {
      const value = input.f64();
      return Number.isFinite(value) ? String(value) : UNUSABLE;
    }
    case 'DECIMAL': case 'NUMERIC': {
      const unscaled = signedInteger(sized());
      return plainDecimal(unscaled, input.i32()) ?? UNUSABLE;
    }
    case 'BOOLEAN': return input.u8() ? 'true' : 'false';
    case 'DATE': {
      const { text, shifted: moved } = javaDate(input.i64());
      if (moved) shifted.columns.add(column);
      return dateTime(text, '00:00:00');
    }
    case 'TIME': return javaTime(input.i64());
    case 'TIMESTAMP': {
      const ms = input.i64();
      return javaTimestamp(ms, input.i32());
    }
    default: return toHex(sized());
  }
}

/** Lignes d'une table dans `data`, dans l'ordre de sa clé : parcours de l'arbre, chaque ligne vue une seule fois au plus. */
function storedRows(data: Uint8Array | undefined, scale: number, table: HsqldbTable, limit: number, shifted: Shifted): RawValue[][] {
  if (!table.root) return [];
  const { position, indexes } = table.root;
  if (!data) return fail('corrupt');
  const read = (at: number) => {
    const from = at * scale;
    if (!Number.isSafeInteger(from) || from < 32 || from + 4 > data.byteLength) return fail('corrupt');
    const size = new ByteReader(data, from).i32();
    if (size < 4 + indexes * 16) return fail('corrupt');
    if (size > data.byteLength - from) return fail('corrupt');
    const input = new ByteReader(data, from + 4, from + size);
    input.i32();
    const left = input.i32();
    const right = input.i32();
    input.take(4 + (indexes - 1) * 16);
    return { left, right, values: table.columns.map((c, i) => storedValue(input, c.type, i, shifted)) };
  };
  const rows: RawValue[][] = [];
  const seen = new Set<number>();
  const waiting: { right: number; values: RawValue[] }[] = [];
  let at = position;
  for (;;) {
    while (at > 0) {
      if (seen.has(at)) return fail('corrupt');
      if (seen.size > limit) return fail('rows');
      seen.add(at);
      const node = read(at);
      waiting.push(node);
      at = node.left;
    }
    const node = waiting.pop();
    if (!node) return rows;
    rows.push(node.values);
    at = node.right;
  }
}

/** Ordre de la clé, comme dans LibreOffice, quand le journal a changé les lignes. */
function byKey(table: HsqldbTable, rows: RawValue[][]): RawValue[][] {
  const columns = table.key.map((k) => table.columns.findIndex((c) => c.name === k));
  if (!columns.length || columns.includes(-1)) return rows;
  const collator = new Intl.Collator('en');
  const order = (type: string, a: RawValue, b: RawValue): number => {
    if (a === null || b === null || a === undefined || b === undefined) return a === b ? 0 : a === null ? -1 : 1;
    const kind = kindOf(type);
    if (kind === 'integer') { const [x, y] = [BigInt(a), BigInt(b)]; return x < y ? -1 : x > y ? 1 : 0; }
    if (kind === 'decimal' || kind === 'float') return Number(a) - Number(b) || 0;
    if (kind === 'text') return collator.compare(a, b);
    return a < b ? -1 : a > b ? 1 : 0;
  };
  return rows.sort((a, b) => {
    for (const c of columns) {
      const found = order(table.columns[c]!.type, a[c]!, b[c]!);
      if (found) return found;
    }
    return 0;
  });
}

function structure(model: HsqldbModel): OdbTableEntry[] {
  return checkTables([
    ...[...model.tables.values()].filter((t) => t.kind !== 'temporary').map((t): OdbTableEntry => ({ name: shownName(t.schema, t.name), kind: t.kind === 'local' ? 'local' : 'external', selectable: t.kind === 'local' })),
    ...[...model.views.values()].map((name): OdbTableEntry => ({ name, kind: 'view', selectable: false })),
  ]);
}

export async function readHsqldb(files: HsqldbFiles, request: OdbRequest): Promise<IntegratedOdbResult> {
  const settings = properties(files.properties);
  const modified = settings.get('modified');
  if (!/^1\.8\./.test(settings.get('version') ?? '') || (settings.get('hsqldb.script_format') ?? '0') !== '0' || (modified !== 'yes' && modified !== 'no')) return fail('version');
  const scale = Number(settings.get('hsqldb.cache_file_scale') ?? '1');
  if (scale !== 1 && scale !== 8) return fail('version');
  const journal = modified === 'yes' ? files.log : undefined;
  if (!files.script && !journal) return fail('corrupt');

  const replay = (model: HsqldbModel, afterScript?: () => void): HsqldbModel => {
    if (files.script) for (const line of statements(files.script)) model.run(line);
    model.finish();
    afterScript?.();
    if (journal) for (const line of statements(journal)) model.run(line);
    model.finish();
    return model;
  };
  const head = { engine: 'project-os-hsqldb', databaseVersion: '1.8.0', fileFormat: 'odb-hsqldb' } as const;
  const plan = replay(new HsqldbModel(null));
  const tables = structure(plan);
  const name = selectableTable(tables, request.table);
  const { serial } = [...plan.tables.values()].find((t) => shownName(t.schema, t.name) === name)!;
  const data = modified === 'yes' ? files.backup && (await inflated(files.backup)) : files.data;
  const shifted: Shifted = { columns: new Set() };
  const dated: HsqldbTable['columns'] = [];
  const model = new HsqldbModel(serial);
  replay(model, () => {
    const table = [...model.tables.values()].find((t) => t.serial === serial);
    if (!table) return;
    for (const row of storedRows(data, scale, table, journal ? MAX_WALKED_ROWS : IMPORT_MAX_ROWS, shifted)) model.rows.put(row);
    for (const c of shifted.columns) dated.push(table.columns[c]!); // Le journal peut encore déplacer ou ôter ces colonnes.
    model.changed = false;
  });
  const table = [...model.tables.values()].find((t) => t.serial === serial)!;
  const rows = model.changed ? byKey(table, model.rows.list()) : model.rows.list();
  // LibreOffice complète un texte de longueur fixe avec des espaces : ils ne sont pas du contenu.
  table.columns.forEach((c, i) => { if (c.type === 'CHAR') for (const row of rows) row[i] &&= withoutPadding(row[i]!); });
  const warnings = dated.flatMap((c) => {
    const columnIndex = table.columns.indexOf(c);
    return columnIndex < 0 ? [] : [{ columnIndex, message: `Des dates de la colonne « ${c.name} » ont été enregistrées sur un poste réglé sur un autre fuseau horaire. Project OS garde le jour le plus proche : vérifiez-les.` }];
  });
  return tableResult(head, tables, { name, columns: table.columns.map((c) => ({ ...c, nullable: !c.notNull && !table.key.includes(c.name) })), rows, warnings }, request.excluded);
}

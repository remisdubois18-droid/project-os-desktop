/**
 * Base Firebird enregistrée dans un fichier LibreOffice (D-751) : une sauvegarde `firebird.fbk`, suite d'enregistrements écrite par
 * l'outil `gbak` (formats 10 et 11, soit Firebird 3 à 5). Le lecteur parcourt la suite et n'en garde que les tables, leurs
 * colonnes et les lignes de la table demandée ; procédures, déclencheurs et vues sont passés sans être lus. Un enregistrement ou un
 * attribut inconnu arrête la lecture : rien n'est sauté au jugé.
 */
import { IMPORT_MAX_ROWS } from '../limits';
import type { IntegratedOdbResult } from '../odb';
import { ByteReader } from './binary';
import { fail } from './errors';
import { checkTables, selectableTable, tableResult, UNUSABLE, withoutPadding, type OdbRequest, type OdbTableEntry, type RawColumn, type RawValue } from './table';
import { dateTime, firebirdDateTime, firebirdDay, plainDecimal } from './values';

/** Enregistrements (énumération `rec_type` de Firebird) et, pour chacun, le dernier attribut connu et les attributs longs. */
const REC = {
  burp: 0, database: 1, globalField: 2, relation: 3, field: 4, index: 5, data: 6, blob: 7, relationData: 8, relationEnd: 9, end: 10, view: 11, physical: 14, functionEnd: 17, array: 23, procedureEnd: 29,
} as const;
const DEFINITIONS: Record<number, { last: number; long?: readonly number[]; message?: number }> = {
  [REC.burp]: { last: 12 },
  [REC.database]: { last: 21, long: [6, 10] },
  [REC.globalField]: { last: 47, long: [6, 15, 16, 17, 18, 19, 20, 21, 35, 36, 37, 39, 40] },
  [REC.relation]: { last: 20, long: [2, 3, 9, 11, 13, 14, 15] },
  [REC.field]: { last: 47, long: [6, 15, 16, 17, 18, 19, 20, 21, 35, 36, 37, 39, 40] },
  [REC.index]: { last: 13, long: [6, 9, 10, 11, 12, 13] },
  [REC.view]: { last: 12 },
  [REC.physical]: { last: 21 },
  15: { last: 22, long: [2, 9, 13, 14, 16] }, // fonction
  16: { last: 20, long: [13, 14, 20] }, // argument de fonction
  19: { last: 13, long: [4, 13] }, // type
  20: { last: 13, long: [7, 12] }, // filtre
  24: { last: 33 }, // dimensions d'un tableau
  25: { last: 6 }, // fichiers
  26: { last: 9, long: [4] }, // compteur
  27: { last: 19, long: [4, 5, 6, 7, 8, 13] }, // procédure
  28: { last: 13, long: [5, 6, 7, 8] }, // paramètre de procédure
  30: { last: 7, long: [3, 4], message: 5 }, // message d'erreur
  34: { last: 11, long: [7] }, // jeu de caractères
  35: { last: 12, long: [7, 10] }, // ordre alphabétique
  38: { last: 9, long: [2, 3, 7] }, // paquet
};
const RELATION = { name: 1, viewBlr: 2, systemFlag: 7, externalFile: 17, type: 18 } as const;
const FIELD = { name: 1, source: 2, type: 8, subType: 9, length: 10, scale: 11, position: 13, number: 22, computed: 23, dimensions: 29, nullFlag: 38, charset: 42, precision: 44 } as const;
const BLR = { short: 7, long: 8, quad: 9, float: 10, date: 12, time: 13, text: 14, int64: 16, bool: 23, dec64: 24, dec128: 25, int128: 26, double: 27, timeTz: 28, timestampTz: 29, timestamp: 35, varying: 37, blob: 261 } as const;
const OCTETS = 1;

type Attributes = Map<number, Uint8Array>;
interface Field extends RawColumn {
  blr: number;
  length: number;
  fraction: number;
  number: number;
  position: number;
  charset: number;
  array: boolean;
}
interface Relation {
  name: string;
  kind: 'local' | 'view' | 'external' | 'skipped';
  /** Dans l'ordre de la sauvegarde, qui est celui des valeurs de chaque ligne. */
  fields: Field[];
}

function attributes(input: ByteReader, record: number): Attributes {
  const definition = DEFINITIONS[record] ?? fail('version');
  const found: Attributes = new Map();
  for (;;) {
    const id = input.u8();
    if (id === 0) return found;
    if (id > definition.last) return fail('version');
    const size = definition.long?.includes(id) ? integer(input.take(input.u8())) : definition.message === id ? input.u16le() : input.u8();
    const value = input.take(size);
    if (!found.has(id)) found.set(id, value);
  }
}
/** Entier d'un attribut, octet de poids faible en premier. */
function integer(bytes: Uint8Array | undefined, absent = 0): number {
  if (!bytes) return absent;
  return bytes.length === 4 ? new ByteReader(bytes).i32le() : fail('corrupt');
}
function utf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}
const label = (bytes: Uint8Array | undefined): string => (bytes && utf8(bytes)) || fail('corrupt');

/** Texte selon son jeu de caractères ; `undefined` : jeu que Project OS ne décode pas. */
function decoder(charset: number): ((bytes: Uint8Array) => string | null) | undefined {
  if ([0, 2, 3, 4].includes(charset)) return utf8;
  if (charset === 21) return (bytes) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  if (charset === 53) return (bytes) => new TextDecoder('windows-1252').decode(bytes);
  return undefined;
}

const decode = (bytes: Uint8Array, charset: number): string => decoder(charset)?.(bytes) ?? UNUSABLE;

function columnType(blr: number, subType: number, scale: number, charset: number): string {
  const exact = (plain: string): string => (subType === 1 ? 'NUMERIC' : subType === 2 ? 'DECIMAL' : scale ? 'NUMERIC' : plain);
  const text = (plain: string): string => (charset === OCTETS ? 'VARBINARY' : decoder(charset) ? plain : `${plain}, alphabet non lu`);
  switch (blr) {
    case BLR.short: return exact('SMALLINT');
    case BLR.long: return exact('INTEGER');
    case BLR.int64: return exact('BIGINT');
    case BLR.int128: return 'NUMERIC sur plus de 18 chiffres';
    case BLR.float: return 'FLOAT';
    case BLR.double: return 'DOUBLE';
    case BLR.dec64: case BLR.dec128: return 'DECFLOAT';
    case BLR.bool: return 'BOOLEAN';
    case BLR.date: return 'DATE';
    case BLR.time: return 'TIME';
    case BLR.timestamp: return 'TIMESTAMP';
    case BLR.timeTz: return 'TIME WITH TIME ZONE';
    case BLR.timestampTz: return 'TIMESTAMP WITH TIME ZONE';
    case BLR.text: return text('CHAR');
    case BLR.varying: return text('VARCHAR');
    case BLR.blob: return subType === 1 ? text('LONGVARCHAR') : 'LONGVARBINARY';
    default: return fail('version');
  }
}

function field(own: Attributes, shared: Attributes | undefined): Field {
  const number = (id: number, absent = 0): number => integer(own.get(id) ?? shared?.get(id), absent);
  const blr = integer(own.get(FIELD.type), -1);
  const subType = number(FIELD.subType);
  const scale = integer(own.get(FIELD.scale));
  const charset = number(FIELD.charset);
  const array = own.has(FIELD.dimensions);
  const type = array ? 'ARRAY' : columnType(blr, subType, scale, charset);
  if (scale > 0 || scale < -38) return fail('version');
  const precision = number(FIELD.precision);
  return {
    name: label(own.get(FIELD.name)), type, blr, charset, array,
    nullable: !integer(own.get(FIELD.nullFlag)) && !integer(shared?.get(FIELD.nullFlag)),
    calculated: integer(own.get(FIELD.computed)) !== 0,
    ...(type === 'NUMERIC' || type === 'DECIMAL' ? { precision, scale: -scale } : {}),
    length: integer(own.get(FIELD.length)), fraction: -scale, number: integer(own.get(FIELD.number), -1), position: integer(own.get(FIELD.position), 1_000_000),
  };
}

/** Le plus court nombre qui redonne ce nombre à simple précision (0,1 et non 0,10000000149). */
function shortFloat(value: number): string {
  if (!Number.isFinite(value)) return UNUSABLE;
  for (let digits = 6; digits <= 9; digits += 1) {
    const text = String(Number(value.toPrecision(digits)));
    if (Math.fround(Number(text)) === value) return text;
  }
  return String(value);
}

/** Lignes répétées ou copiées telles quelles : `n` octets à suivre, ou un octet à répéter `-n` fois. `into` absent : passage seul. */
function unpack(input: ByteReader, length: number, into: Uint8Array | null): void {
  for (let at = 0; at < length; ) {
    const count = input.i8();
    const size = Math.abs(count);
    if (!count || size > length - at) return fail('corrupt');
    if (count > 0) { const part = input.take(size); into?.set(part, at); }
    else { const byte = input.u8(); into?.fill(byte, at, at + size); }
    at += size;
  }
}

/** Valeur d'une colonne ; les textes longs et les tableaux suivent la ligne, à part. */
function fieldValue(input: ByteReader, f: Field): RawValue {
  const padded = (size: number): Uint8Array => {
    const value = input.take(size);
    input.take((4 - (size % 4)) % 4);
    return value;
  };
  const exact = (value: bigint): string => (f.type === 'NUMERIC' || f.type === 'DECIMAL' ? (plainDecimal(value, f.fraction) ?? UNUSABLE) : value.toString());
  if (f.array) { input.take(8); return ''; }
  switch (f.blr) {
    case BLR.short: case BLR.long: return exact(BigInt(input.i32()));
    case BLR.int64: return exact(input.i64());
    case BLR.float: return shortFloat(input.f32());
    case BLR.double: { const value = input.f64(); return Number.isFinite(value) ? String(value) : UNUSABLE; }
    case BLR.bool: return input.take(4)[0] ? 'true' : 'false';
    case BLR.date: return dateTime(firebirdDay(input.i32()), '00:00:00');
    case BLR.time: input.i32(); return '';
    case BLR.timestamp: { const day = input.i32(); return firebirdDateTime(day, input.i32()); }
    case BLR.text: return withoutPadding(decode(padded(f.length), f.charset));
    case BLR.varying: return decode(padded(input.i32()), f.charset);
    case BLR.blob: input.take(8); return UNUSABLE; // Remplacé par le texte, qui suit la ligne.
    case BLR.dec64: case BLR.timeTz: input.take(8); return '';
    case BLR.timestampTz: input.take(12); return '';
    case BLR.dec128: case BLR.int128: input.take(16); return '';
    default: return fail('version');
  }
}

/** Ligne : ses valeurs, puis un repère par colonne qui dit si la valeur est absente. */
function row(input: ByteReader, fields: Field[], keep: boolean): RawValue[] {
  const need = (id: number): void => { if (input.u8() !== id) fail('corrupt'); };
  const size = (): number => integer(input.take(input.u8()));
  need(1); size();
  need(17);
  const length = size();
  if (length < 0 || length > 16 * 1024 * 1024) return fail('limits');
  need(2);
  if (!keep) { unpack(input, length, null); return []; }
  const bytes = new Uint8Array(length);
  unpack(input, length, bytes);
  const values = new ByteReader(bytes);
  const read = fields.map((f) => fieldValue(values, f));
  const found = read.map((value) => (values.i32() ? null : value));
  return values.at === values.end ? found : fail('corrupt');
}

function longValue(input: ByteReader): { number: number; bytes: Uint8Array } {
  let number = -1, segments = 0;
  for (;;) {
    const id = input.u8();
    if (id === 3) number = integer(input.take(input.u8()));
    else if (id === 5) segments = integer(input.take(input.u8()));
    else if (id === 4 || id === 6) input.take(input.u8());
    else if (id === 7) break;
    else return fail('corrupt');
  }
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let i = 0; i < segments; i += 1) { const part = input.take(input.u16le()); parts.push(part); size += part.length; }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { bytes.set(part, at); at += part.length; }
  return { number, bytes };
}

function skipArray(input: ByteReader): void {
  for (;;) {
    const id = input.u8();
    if (id === 7) break;
    if (id !== 3 && id !== 14 && id !== 15 && id !== 16) return fail('corrupt');
    input.take(input.u8());
  }
  if (input.i32le() === 0) return;
  if (input.u8() !== 18) return fail('corrupt');
  input.take(input.i32le());
}

/** Données d'une table : index, lignes, textes longs de la ligne, jusqu'à la marque de fin. */
function relationRows(input: ByteReader, relation: Relation, keep: boolean): RawValue[][] {
  const fields = relation.fields.filter((f) => !f.calculated);
  const rows: RawValue[][] = [];
  for (;;) {
    const record = input.u8();
    if (record === REC.relationEnd) return rows;
    if (record === REC.index) attributes(input, record);
    else if (record === REC.data) {
      const values = row(input, fields, keep);
      if (!keep) continue;
      if (rows.length >= IMPORT_MAX_ROWS) return fail('rows');
      rows.push(values);
    } else if (record === REC.blob) {
      const { number, bytes } = longValue(input);
      const at = fields.findIndex((f) => f.number === number);
      if (!keep) continue;
      if (at < 0 || !rows.length || fields[at]!.blr !== BLR.blob) return fail('corrupt');
      if (fields[at]!.type === 'LONGVARCHAR') rows.at(-1)![at] = decode(bytes, fields[at]!.charset);
    } else if (record === REC.array) skipArray(input);
    else return fail('version');
  }
}

export function readFirebird(backup: Uint8Array, request: OdbRequest): IntegratedOdbResult {
  const input = new ByteReader(backup);
  if (input.u8() !== REC.burp) return fail('corrupt');
  const header = attributes(input, REC.burp);
  if (header.has(9) || header.has(11) || header.has(12)) return fail('encrypted');
  const format = integer(header.get(2), -1);
  // Seule la forme portable et compressée ligne à ligne est écrite par LibreOffice.
  if ((format !== 10 && format !== 11) || !header.has(4) || !header.has(5) || header.has(10)) return fail('version');

  const shared = new Map<string, Attributes>();
  const relations = new Map<string, Relation>();
  let record = input.u8();
  let open: Relation | null = null;
  for (; record !== REC.relationData && record !== REC.end; record = input.u8()) {
    if (record === REC.relationEnd) { if (!open) return fail('corrupt'); open = null; continue; }
    if (record === REC.functionEnd || record === REC.procedureEnd) continue;
    const found = attributes(input, record);
    if (record === REC.globalField) {
      if (shared.size > 50_000) return fail('limits');
      shared.set(label(found.get(FIELD.name)), found);
    } else if (record === REC.relation) {
      const name = label(found.get(RELATION.name));
      if (open || relations.has(name)) return fail('corrupt');
      if (relations.size >= 1000) return fail('limits');
      const type = integer(found.get(RELATION.type));
      const kind = integer(found.get(RELATION.systemFlag)) || type === 4 || type === 5 || type === 3 ? 'skipped' : type === 1 || found.has(RELATION.viewBlr) ? 'view' : type === 2 || found.has(RELATION.externalFile) ? 'external' : 'local';
      open = { name, kind, fields: [] };
      relations.set(name, open);
    } else if (record === REC.field) {
      if (!open) return fail('corrupt');
      if (open.fields.length >= 2000) return fail('limits');
      const source = found.get(FIELD.source);
      open.fields.push(field(found, source && shared.get(label(source))));
    }
  }

  const tables = checkTables([...relations.values()].flatMap((r): OdbTableEntry[] => (r.kind === 'skipped' ? [] : [{ name: r.name, kind: r.kind, selectable: r.kind === 'local' }])));
  const head = { engine: 'project-os-firebird', databaseVersion: `format ${format}`, fileFormat: 'odb-firebird' } as const;
  const name = selectableTable(tables, request.table);
  for (; record === REC.relationData; record = input.u8()) {
    const found = relations.get(label(attributes(input, REC.relation).get(RELATION.name))) ?? fail('corrupt');
    const stored = relationRows(input, found, found.name === name);
    if (found.name !== name) continue;
    // Remise dans l'ordre des colonnes ; une colonne calculée n'a pas de valeur enregistrée.
    const written = found.fields.filter((f) => !f.calculated);
    const columns = found.fields.map((f, i) => ({ f, i })).sort((a, b) => a.f.position - b.f.position || a.i - b.i).map(({ f }) => f);
    const places = columns.map((f) => written.indexOf(f));
    const rows = stored.map((values) => places.map((at) => (at < 0 ? null : values[at]!)));
    return tableResult(head, tables, { name, columns, rows, warnings: [] }, request.excluded);
  }
  return fail('corrupt'); // Chaque table a sa partie « données », même vide.
}

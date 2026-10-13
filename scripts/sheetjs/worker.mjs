// Project OS: private XLSB conversion. The caller validates ZIP/XML before this process.
// SheetJS is unmodified; this worker only passes buffers and constructs a closed data workbook.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as XLSX from './xlsx.mjs';

const root = process.cwd();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fail = (code) => { throw new Error(code); };
const read = (name, max) => {
  const path = join(root, name), st = statSync(path);
  if (!st.isFile() || st.size > max) fail('LIMIT');
  const bytes = readFileSync(path);
  if (bytes.length !== st.size) fail('SOURCE_CHANGED');
  return bytes;
};
const forbiddenFs = new Proxy(Object.create(null), { get() { fail('ENGINE_FILE_ACCESS'); } });
XLSX.set_fs(forbiddenFs);

function address(value) {
  if (typeof value !== 'string' || !/^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(value)) fail('COORDINATES');
  const cell = XLSX.utils.decode_cell(value);
  if (cell.r > 1048575 || cell.c > 16383) fail('COORDINATES');
  return cell;
}
function range(value) {
  const parts = value.split(':');
  if (parts.length > 2) fail('COORDINATES');
  const s = address(parts[0]), e = address(parts[1] ?? parts[0]);
  if (e.r < s.r || e.c < s.c || (e.r - s.r + 1) * (e.c - s.c + 1) > 10000) fail('LIMIT');
  return { s, e };
}
function snapshot(book, build) {
  if (!Array.isArray(book.SheetNames) || !book.SheetNames.length || book.SheetNames.length > 8) fail('SHEETS');
  if ((book.Workbook?.Names?.length ?? 0) !== 0 || book.vbaraw) fail('UNSUPPORTED_STRUCTURE');
  const out = XLSX.utils.book_new(), sheets = [];
  let cells = 0, text = 0, positions = 0, merges = 0;
  const names = new Set();
  for (const [index, name] of book.SheetNames.entries()) {
    if (typeof name !== 'string' || !name.length || name.length > 31 || names.has(name.toLowerCase()) || /[\x00-\x1f\[\]:*?\\/]/.test(name)) fail('SHEETS');
    names.add(name.toLowerCase());
    const ws = book.Sheets[name], target = Object.create(null), values = [];
    if (!ws || ws['!type'] || ws['!protect'] || ws['!autofilter']) fail('UNSUPPORTED_STRUCTURE');
    const ref = ws['!ref'] || 'A1', bounds = range(ref);
    positions += (bounds.e.r - bounds.s.r + 1) * (bounds.e.c - bounds.s.c + 1);
    if (positions > 10000) fail('LIMIT');
    for (const key of Object.keys(ws).filter(key => !key.startsWith('!')).sort()) {
      const pos = address(key), cell = ws[key];
      if (pos.r < bounds.s.r || pos.r > bounds.e.r || pos.c < bounds.s.c || pos.c > bounds.e.c) fail('COORDINATES');
      if (cell.f !== undefined || cell.F !== undefined || cell.D !== undefined) fail('FORMULAS');
      if (cell.t === 'z' && cell.v === undefined) continue; // Empty style-only cells have no data.
      if (++cells > 10000 || !['s', 'n', 'b', 'e'].includes(cell.t)) fail('CELL_TYPE');
      if (cell.t === 's') {
        if (typeof cell.v !== 'string' || cell.v.length > 32767) fail('TEXT_LIMIT');
        text += cell.v.length;
        if (text > 1000000) fail('TEXT_LIMIT');
      } else if (cell.t === 'n') {
        if (typeof cell.v !== 'number' || !Number.isFinite(cell.v)) fail('NUMERIC_LOSS');
      } else if (cell.t === 'b') {
        if (typeof cell.v !== 'boolean') fail('CELL_TYPE');
      } else if (![0, 7, 15, 23, 29, 36, 42, 43].includes(cell.v)) fail('CELL_TYPE');
      const z = cell.z ?? 'General';
      if (typeof z !== 'string' || z.length > 128) fail('FORMAT_LIMIT');
      values.push([key, cell.t, cell.v, z]);
      target[key] = { t: cell.t, v: cell.v, z };
    }
    target['!ref'] = ref;
    const spans = (ws['!merges'] ?? []).map(span => {
      if (++merges > 128) fail('MERGE_LIMIT');
      const encoded = XLSX.utils.encode_range(span), checked = range(encoded);
      if (checked.s.r < bounds.s.r || checked.s.c < bounds.s.c || checked.e.r > bounds.e.r || checked.e.c > bounds.e.c) fail('MERGE_LIMIT');
      return checked;
    });
    if (spans.length) target['!merges'] = spans;
    const hidden = book.Workbook?.Sheets?.[index]?.Hidden ?? 0;
    if (![0, 1, 2].includes(hidden)) fail('SHEETS');
    sheets.push({ name, hidden, ref, values, merges: spans });
    if (build) XLSX.utils.book_append_sheet(out, target, name);
  }
  if (sheets.every(sheet => sheet.hidden !== 0)) fail('SHEETS');
  const date1904 = book.Workbook?.WBProps?.date1904 === true;
  out.Workbook = { WBProps: { date1904 }, Sheets: sheets.map(sheet => ({ Hidden: sheet.hidden })) };
  // No original author, comments, links, names, calculations or relationships copied.
  out.Props = { Application: 'Project OS', CreatedDate: new Date('2000-01-01T00:00:00Z'), ModifiedDate: new Date('2000-01-01T00:00:00Z') };
  return { out, value: { date1904, sheets }, counts: { sheets: sheets.length, cells, positions, text, merges } };
}
function same(a, b) {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((value, i) => same(value, b[i]));
  if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object') return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => same(a[key], b[key]));
  }
  return a === b;
}
try {
  const request = JSON.parse(read('request.json', 4096));
  if (Object.keys(request).sort().join(',') !== 'operation,protocol,sourceSha256' || request.protocol !== 1 || request.operation !== 'export-values' || !/^[a-f0-9]{64}$/.test(request.sourceSha256)) fail('PROTOCOL');
  if (XLSX.version !== '0.20.3') fail('ENGINE_VERSION');
  const input = read('source.xlsx', 5 * 1024 * 1024);
  if (hash(input) !== request.sourceSha256) fail('SOURCE_CHANGED');
  const options = { type: 'buffer', cellDates: false, cellNF: true, cellFormula: true, cellStyles: false, sheetStubs: true };
  const source = snapshot(XLSX.read(input, options), true);
  const bytes = Buffer.from(XLSX.write(source.out, { type: 'buffer', bookType: 'xlsb', compression: true, bookSST: true }));
  if (bytes.length > 10 * 1024 * 1024) fail('RESULT_LIMIT');
  const returned = snapshot(XLSX.read(bytes, options), false);
  // Same engine return check, not an independent reader or a fidelity proof on its own.
  if (!same(source.value, returned.value)) fail('ROUNDTRIP_LOSS');
  writeFileSync(join(root, 'result.xlsb'), bytes, { flag: 'wx', mode: 0o600 });
  writeFileSync(join(root, 'result.json'), JSON.stringify({ protocol: 1, sourceSha256: request.sourceSha256, outputSha256: hash(bytes), engineVersion: XLSX.version, size: bytes.length, counts: source.counts }), { flag: 'wx', mode: 0o600 });
} catch (error) {
  const known = new Set(['LIMIT', 'SOURCE_CHANGED', 'ENGINE_FILE_ACCESS', 'COORDINATES', 'SHEETS', 'UNSUPPORTED_STRUCTURE', 'FORMULAS', 'CELL_TYPE', 'TEXT_LIMIT', 'NUMERIC_LOSS', 'FORMAT_LIMIT', 'MERGE_LIMIT', 'PROTOCOL', 'ENGINE_VERSION', 'RESULT_LIMIT', 'ROUNDTRIP_LOSS']);
  const code = known.has(error?.message) ? error.message : 'INVALID_WORKBOOK';
  try { writeFileSync(join(root, 'result.json'), JSON.stringify({ protocol: 1, error: code }), { flag: 'wx', mode: 0o600 }); } catch { /* Caller rejects missing or incomplete output. */ }
  process.exitCode = 1;
}

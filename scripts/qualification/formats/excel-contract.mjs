/**
 * Oracle de la recette Excel/XLSB sur la machine virtuelle Windows 11 (FMT.recette-excel-vm, décision 12B) : attentes
 * écrites à la main pour la fixture synthétique existante (`xlsbFixture`), validation du manifeste des exports et
 * comparaison d'une observation Excel. Outil de qualification seulement : aucun lecteur XLSB, aucune activation du
 * produit ; une concordance n'est jamais une qualification du produit, de Windows ou du compte standard.
 */
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

export const ENGINE_SHA256 = '1a0fb062ee9781b13f6687371b202aaefc53b6ce55b530c027e01f9c087b77db';
export const WORKER_SHA256 = '1768265a8306969f4b570205ebf353686be7c2395cc91e6d8379caaa08593839';
export const FIXTURE_BLOB = '375c2125b85dc9bab603eb72f0de73f368d040fe';
export const CASES = Object.freeze([
  Object.freeze({ id: 'xlsb-1900', date1904: false, template: false }),
  Object.freeze({ id: 'xlsb-1904', date1904: true, template: false }),
  Object.freeze({ id: 'xltx-1900', date1904: false, template: true }),
]);
/**
 * Cas XLTX : l'export XLSB ne garde que les valeurs, pas la nature de modèle ; avec le moteur et la passerelle épinglés,
 * la source XLTX donne exactement les octets de la source XLSX aux dates 1900 (vérifié sous Linux par l'essai de
 * production). Son ouverture dans Excel n'est donc PAS une observation distincte et ne qualifie aucun XLTX dans Excel :
 * le cas n'atteste que l'export depuis une source XLTX, côté producteur. Le manifeste exige cette identité, pour qu'un
 * changement du producteur ne la fasse pas disparaître sans relecture.
 */
export const SAME_BYTES = Object.freeze({ 'xltx-1900': 'xlsb-1900' });
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const gitBlob = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const fail = () => { throw new Error('FORMAT_EVIDENCE_INVALID'); };
const assert = value => { if (!value) fail(); };
const object = (value, keys) => {
  assert(value !== null && typeof value === 'object' && !Array.isArray(value));
  const actual = Object.keys(value).sort(), expected = [...keys].sort();
  assert(actual.length === expected.length && actual.every((key, i) => key === expected[i]));
};
const hash = value => assert(typeof value === 'string' && /^[0-9a-f]{64}$/.test(value));
const source = value => assert(typeof value === 'string' && /^[0-9a-f]{40}$/.test(value));

/** Lecture bornée d'un fichier ordinaire : ne suit jamais un lien final et ne bloque pas sur une FIFO. */
export function readEvidence(path, max = 128 * 1024) {
  const before = lstatSync(path);
  assert(before.isFile() && !before.isSymbolicLink() && before.size > 0 && before.size <= max);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    assert(opened.isFile() && opened.dev === before.dev && opened.ino === before.ino && opened.size === before.size);
    const bytes = Buffer.alloc(before.size + 1); let used = 0;
    while (used < bytes.length) {
      const count = readSync(fd, bytes, used, bytes.length - used, null);
      if (!count) break;
      used += count;
    }
    const after = fstatSync(fd);
    assert(used === before.size && after.size === opened.size && after.mtimeMs === opened.mtimeMs && after.ctimeMs === opened.ctimeMs);
    return bytes.subarray(0, used);
  } finally { closeSync(fd); }
}

/** `JSON.parse` doublé d'un refus des clés en double (y compris sous une graphie échappée) et d'une borne de profondeur. */
export function decodeEvidence(bytes) {
  assert(Buffer.isBuffer(bytes) && bytes.length <= 128 * 1024);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  assert(!text.startsWith('\uFEFF'));
  const result = JSON.parse(text);
  let i = 0;
  const space = () => { while (/\s/.test(text[i] ?? '') && i < text.length) i++; };
  const string = () => {
    const start = i++;
    while (i < text.length) {
      if (text[i] === '\\') { i += 2; continue; }
      if (text[i++] === '"') return JSON.parse(text.slice(start, i));
    }
    return fail();
  };
  const visit = depth => {
    assert(depth <= 12); space();
    if (text[i] === '{') {
      i++; space(); const keys = new Set();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        space(); assert(text[i] === '"'); const key = string();
        assert(!keys.has(key)); keys.add(key); space(); assert(text[i++] === ':');
        visit(depth + 1); space();
        if (text[i] === '}') { i++; return; }
        assert(text[i++] === ',');
      }
    }
    if (text[i] === '[') {
      i++; space(); if (text[i] === ']') { i++; return; }
      for (;;) { visit(depth + 1); space(); if (text[i] === ']') { i++; return; } assert(text[i++] === ','); }
    }
    if (text[i] === '"') { string(); return; }
    const token = /^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(text.slice(i));
    assert(token); i += token[0].length;
    if (!['true', 'false', 'null'].includes(token[0])) assert(Number.isFinite(Number(token[0])));
  };
  visit(0); space(); assert(i === text.length);
  return result;
}

export function validateManifest(value) {
  object(value, ['schema', 'sourceSha', 'fixtureBlob', 'engineSha256', 'workerSha256', 'cases']);
  assert(value.schema === 'project-os-excel-input/1'); source(value.sourceSha);
  assert(value.fixtureBlob === FIXTURE_BLOB && value.engineSha256 === ENGINE_SHA256 && value.workerSha256 === WORKER_SHA256);
  assert(Array.isArray(value.cases) && value.cases.length === CASES.length);
  value.cases.forEach((item, index) => {
    object(item, ['id', 'file', 'sourceSha256', 'sha256', 'bytes']);
    assert(item.id === CASES[index].id && item.file === `${item.id}.xlsb`);
    hash(item.sourceSha256); hash(item.sha256);
    assert(Number.isSafeInteger(item.bytes) && item.bytes > 0 && item.bytes <= 10 * 1024 * 1024);
  });
  // Identité attendue des octets (`SAME_BYTES`) : un cas XLTX devenu distinct exige une relecture de l'oracle.
  for (const [id, same] of Object.entries(SAME_BYTES)) {
    const a = value.cases.find(item => item.id === id), b = value.cases.find(item => item.id === same);
    assert(a && b && a.sha256 === b.sha256 && a.bytes === b.bytes);
  }
  return value;
}

// Cellules attendues écrites à la main, indépendantes d'une relecture par SheetJS comme d'une observation Excel.
export function expectedWorkbook(id) {
  const spec = CASES.find(value => value.id === id); assert(spec);
  const cells = [];
  for (let row = 1; row <= 5; row++) for (const column of 'ABCD') cells.push({ address: column + row, kind: 'blank', value: null, hasFormula: false, numberFormat: 'General' });
  const set = (address, kind, value, numberFormat = 'General') => Object.assign(cells.find(cell => cell.address === address), { kind, value, numberFormat });
  set('A1', 'text', 'é 漢字 🙂\nDeuxième ligne'); set('B1', 'text', '=2+2'); set('C1', 'text', 'Fusion');
  set('A2', 'text', ''); set('A3', 'number', 42); set('B3', 'number', -1234.125);
  set('C3', 'boolean', true); set('D3', 'boolean', false);
  set('B5', 'number', spec.date1904 ? 44846.5 : 46308.5, 'yyyy-mm-dd hh:mm:ss');
  set('D5', 'text', '000012345678901234567890');
  return { date1904: spec.date1904, sheets: [
    { name: 'Données fictives', visibility: 'visible', usedRange: 'A1:D5', merges: ['C1:D1'], cells },
    { name: 'Feuille 2 α', visibility: 'hidden', usedRange: 'A1:A3', merges: [], cells: [
      { address: 'A1', kind: 'text', value: 'Feuille masquée fictive', hasFormula: false, numberFormat: 'General' },
      { address: 'A2', kind: 'blank', value: null, hasFormula: false, numberFormat: 'General' },
      { address: 'A3', kind: 'text', value: '  espaces  ', hasFormula: false, numberFormat: 'General' },
    ] },
  ] };
}

function validateWorkbook(book) {
  object(book, ['date1904', 'sheets']); assert(typeof book.date1904 === 'boolean');
  assert(Array.isArray(book.sheets) && book.sheets.length > 0 && book.sheets.length <= 8);
  const names = new Set();
  for (const sheet of book.sheets) {
    object(sheet, ['name', 'visibility', 'usedRange', 'merges', 'cells']);
    assert(typeof sheet.name === 'string' && sheet.name.length > 0 && sheet.name.length <= 31 && !names.has(sheet.name)); names.add(sheet.name);
    assert(['visible', 'hidden', 'veryHidden'].includes(sheet.visibility));
    assert(typeof sheet.usedRange === 'string' && /^[A-Z]{1,3}[1-9][0-9]{0,6}(?::[A-Z]{1,3}[1-9][0-9]{0,6})?$/.test(sheet.usedRange));
    assert(Array.isArray(sheet.merges) && sheet.merges.length <= 128 && new Set(sheet.merges).size === sheet.merges.length);
    for (const merge of sheet.merges) assert(typeof merge === 'string' && /^[A-Z]{1,3}[1-9][0-9]{0,6}:[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(merge));
    assert(Array.isArray(sheet.cells) && sheet.cells.length <= 24); const addresses = new Set();
    for (const cell of sheet.cells) {
      object(cell, ['address', 'kind', 'value', 'hasFormula', 'numberFormat']);
      assert(typeof cell.address === 'string' && /^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(cell.address) && !addresses.has(cell.address)); addresses.add(cell.address);
      assert(typeof cell.hasFormula === 'boolean' && typeof cell.numberFormat === 'string' && cell.numberFormat.length <= 128);
      if (cell.kind === 'blank') assert(cell.value === null);
      else if (cell.kind === 'number') assert(typeof cell.value === 'number' && Number.isFinite(cell.value));
      else if (cell.kind === 'boolean') assert(typeof cell.value === 'boolean');
      else if (cell.kind === 'text') assert(typeof cell.value === 'string' && cell.value.length <= 32767);
      else fail();
    }
  }
}
const equal = (a, b) => {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return Object.is(a, b);
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => equal(v, b[i]));
  return !Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
};

/** Un rapport concordant est l'observation d'un composant, jamais une qualification du produit, de l'OS ou du compte standard. */
export function compareExcel(manifest, observation, expectedManifestHash) {
  validateManifest(manifest); hash(expectedManifestHash);
  object(observation, ['schema', 'sourceSha', 'manifestSha256', 'status', 'reason', 'excelVersion', 'excelBuild', 'results', 'cleanupSucceeded', 'policy']);
  assert(observation.schema === 'project-os-excel-observation/1' && observation.sourceSha === manifest.sourceSha && observation.manifestSha256 === expectedManifestHash);
  assert(['OBSERVED', 'UNAVAILABLE', 'FAILED'].includes(observation.status));
  assert(['WINDOWS_REQUIRED', 'EXCEL_NOT_INSTALLED', 'DISPOSABLE_SESSION_REQUIRED', 'INTERACTIVE_DESKTOP_REQUIRED', 'INPUT_INVALID', 'EXCEL_READ_FAILED', 'CLEANUP_FAILED', null].includes(observation.reason));
  for (const value of [observation.excelVersion, observation.excelBuild]) assert(value === null || (typeof value === 'string' && /^[0-9.]{1,40}$/.test(value)));
  assert(Array.isArray(observation.results) && observation.results.length <= CASES.length && typeof observation.cleanupSucceeded === 'boolean');
  if (observation.status === 'UNAVAILABLE') assert(['WINDOWS_REQUIRED', 'EXCEL_NOT_INSTALLED', 'DISPOSABLE_SESSION_REQUIRED', 'INTERACTIVE_DESKTOP_REQUIRED'].includes(observation.reason) && observation.results.length === 0 && observation.excelVersion === null && observation.excelBuild === null && observation.policy === null);
  if (observation.status === 'OBSERVED') assert(observation.reason === null && observation.results.length === CASES.length && observation.excelVersion !== null && observation.excelBuild !== null);
  if (observation.status === 'FAILED') assert(['INPUT_INVALID', 'EXCEL_READ_FAILED', 'CLEANUP_FAILED'].includes(observation.reason));
  if (observation.policy !== null) {
    object(observation.policy, ['macroSecurity', 'eventsEnabled', 'updateLinksArgument', 'ignoreRemoteRequests']);
    assert(observation.policy.macroSecurity === 3 && observation.policy.eventsEnabled === false && observation.policy.updateLinksArgument === 0 && observation.policy.ignoreRemoteRequests === true);
  }
  if (observation.status === 'OBSERVED') assert(observation.policy !== null);
  const differences = []; const seen = new Set();
  observation.results.forEach((item, index) => {
    object(item, ['id', 'inputSha256', 'afterSha256', 'readOnly', 'hasVbaProject', 'connectionCount', 'linkCount', 'nameCount', 'sheetCount', 'fileFormat', 'workbook']);
    assert(item.id === CASES[index].id && !seen.has(item.id)); seen.add(item.id);
    hash(item.inputSha256); hash(item.afterSha256);
    assert(typeof item.readOnly === 'boolean' && typeof item.hasVbaProject === 'boolean');
    for (const field of ['connectionCount', 'linkCount', 'nameCount', 'sheetCount', 'fileFormat']) assert(Number.isSafeInteger(item[field]) && item[field] >= 0 && item[field] <= 10000);
    validateWorkbook(item.workbook);
    const note = code => differences.push({ case: item.id, code });
    if (item.inputSha256 !== manifest.cases[index].sha256 || item.afterSha256 !== item.inputSha256) note('INPUT_CHANGED');
    if (!item.readOnly) note('NOT_READ_ONLY');
    if (item.hasVbaProject || item.connectionCount || item.linkCount || item.nameCount || item.sheetCount !== 2 || item.fileFormat !== 50) note('UNEXPECTED_STRUCTURE');
    const expected = expectedWorkbook(item.id);
    if (item.workbook.date1904 !== expected.date1904) note('DATE_SYSTEM');
    if (!equal(item.workbook.sheets, expected.sheets)) note('WORKSHEET_CONTENT');
  });
  if (!observation.cleanupSucceeded) differences.push({ case: 'session', code: 'CLEANUP_FAILED' });
  const status = observation.status === 'UNAVAILABLE' && differences.length === 0 ? 'NOT_TESTED' :
    observation.status === 'OBSERVED' && differences.length === 0 ? 'OBSERVED_MATCH' : 'MISMATCH';
  return { schema: 'project-os-excel-comparison/1', status, sourceSha: manifest.sourceSha,
    casesCompared: observation.results.length, observationReason: observation.reason, differences,
    standardAccountQualified: false, productWindowsQualified: false, applicationUiQualified: false,
    authenticityAttested: false };
}

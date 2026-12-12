import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { exportXlsbValues, inspectXlsbSource, XLSB_ENGINE_SHA256, XLSB_WORKER_SHA256, XLSB_LIMITS, type XlsbPort } from '../../src/backend/modules/documents/xlsb';
import type { ExternalProcessResult } from '../../src/backend/util/external-process';
import { runNodeModule } from '../../src/backend/util/node-process';
import { sha256 } from '../../src/backend/util/hash';
import { ZipReader } from '../../src/backend/util/zip';
import { mutateXlsx, simpleSheet, textCell, xlsbFixture } from '../../scripts/sheetjs/fixtures';

const root = mkdtempSync(join(tmpdir(), 'xlsb-unit-')), component = join(root, 'component');
const port: XlsbPort = { componentDirectory: component, run: (options) => runNodeModule(options), tempRoot: root };
const success: ExternalProcessResult = { code: 0, timedOut: false, outputExceeded: false, stdout: '', stderr: '' };
beforeAll(() => { execFileSync(process.execPath, ['scripts/sheetjs/prepare.mjs', component]); });
afterAll(() => { rmSync(root, { recursive: true, force: true }); });
const reader = async (bytes: Buffer) => {
  const engine = await import(pathToFileURL(resolve('scripts/sheetjs/vendor/xlsx-0.20.3/xlsx.mjs')).href);
  return engine.read(bytes, { type: 'buffer', cellNF: true, cellStyles: true });
};

describe('local official XLSB component', () => {
  it('ships the pinned official Apache-2.0 module without runtime npm dependencies', () => {
    expect(sha256(readFileSync(join(component, 'xlsx.mjs')))).toBe(XLSB_ENGINE_SHA256);
    expect(sha256(readFileSync(join(component, 'worker.mjs')))).toBe(XLSB_WORKER_SHA256);
    expect(readFileSync(join(component, 'LICENSE'), 'utf8')).toContain('Apache License');
    const source = JSON.parse(readFileSync('scripts/sheetjs/vendor/xlsx-0.20.3/package.json', 'utf8'));
    expect(source).toMatchObject({ version: '0.20.3', license: 'Apache-2.0', dependencies: {} });
    expect(JSON.parse(readFileSync(join(component, 'provenance.json'), 'utf8'))).toMatchObject({ tag: 'v0.20.3', commit: '8a7cfd47bde8258c0d91df6a737bf0136699cdf8', tagSigned: false });
  });
  it.each([false, true])('formats:xlsb:export — real XLSB preserves data structure, hidden sheet, merge and date1904=%s', async (date1904) => {
    const source = xlsbFixture({ date1904 }), before = sha256(source);
    const result = await exportXlsbValues({ source, fileName: 'fictif.xlsx' }, port);
    expect(result.sourceSha256).toBe(before); expect(sha256(source)).toBe(before);
    expect(result.engine).toBe('SheetJS CE 0.20.3'); expect(result.fidelity).toBe(2); expect(result.warnings.length).toBeGreaterThan(0);
    const zip = ZipReader.fromBytes(result.bytes);
    expect(zip.entries.map(entry => entry.name)).toContain('xl/workbook.bin');
    expect(zip.entries.map(entry => entry.name)).not.toContain('xl/workbook.xml'); zip.close();
    const output = await reader(result.bytes), sheet = output.Sheets['Données fictives'];
    expect(output.SheetNames).toEqual(['Données fictives', 'Feuille 2 α']);
    expect(output.Workbook.Sheets.map((s: { Hidden: number }) => s.Hidden)).toEqual([0, 1]);
    expect(output.Workbook.WBProps.date1904).toBe(date1904);
    expect(sheet['!ref']).toBe('A1:D5'); expect(sheet['!merges']).toEqual([{ s: { r: 0, c: 2 }, e: { r: 0, c: 3 } }]);
    expect(sheet.A1).toMatchObject({ t: 's', v: 'é 漢字 🙂\nDeuxième ligne' });
    expect(sheet.A2).toMatchObject({ t: 's', v: '' }); expect(sheet.B2).toBeUndefined();
    expect(sheet.B1).toMatchObject({ t: 's', v: '=2+2' }); expect(sheet.B1.f).toBeUndefined();
    expect(sheet.A3).toMatchObject({ t: 'n', v: 42 }); expect(sheet.B3).toMatchObject({ t: 'n', v: -1234.125 });
    expect(sheet.C3).toMatchObject({ t: 'b', v: true }); expect(sheet.D3).toMatchObject({ t: 'b', v: false });
    expect(sheet.B5).toMatchObject({ t: 'n', v: date1904 ? 44846.5 : 46308.5, z: 'yyyy-mm-dd hh:mm:ss', w: '2026-10-13 12:00:00' });
    expect(sheet.D5.v).toBe('000012345678901234567890');
    expect(output.Sheets['Feuille 2 α'].A3.v).toBe('  espaces  ');
    expect(readdirSync(root)).toEqual(['component']);
  });
  it('supports XLTX with a checked template content type', async () => {
    await expect(exportXlsbValues({ source: xlsbFixture({ template: true }), fileName: 'model.xltx' }, port)).resolves.toMatchObject({ engine: 'SheetJS CE 0.20.3' });
    expect(() => inspectXlsbSource(xlsbFixture({ template: true }), 'renamed.xlsx')).toThrow('type de sa partie principale');
  });
  it.each(['9007199254740991', '5e-324', '1.7976931348623157e308', '-0'])('rejects numeric alteration %s instead of publishing a rounded success', async (value) => {
    const source = xlsbFixture({ sheets: 1, sheet: simpleSheet(`<c r="A1"><v>${value}</v></c>`) });
    await expect(exportXlsbValues({ source, fileName: 'numbers.xlsx' }, port)).rejects.toThrow(/valeur|numérique/);
    expect(readdirSync(root)).toEqual(['component']);
  });
  it.each(['<f>1+1</f><v>2</v>', '<f>1+1</f>', '<f t="shared" si="1"/><v>2</v>'])('refuses formulas before spawning (%s)', async (formula) => {
    let ran = false;
    await expect(exportXlsbValues({ source: xlsbFixture({ sheet: simpleSheet(`<c r="A1">${formula}</c>`), sheets: 1 }), fileName: 'formula.xlsx' }, { ...port, run: async () => { ran = true; return success; } })).rejects.toThrow('formules');
    expect(ran).toBe(false);
  });
  it('refuses plain text renamed XLSX and false CRC before starting SheetJS', () => {
    expect(() => inspectXlsbSource(Buffer.from('1,2\n3,4'), 'false.xlsx')).toThrow();
    const bytes = xlsbFixture(), corrupted = Buffer.from(bytes), central = corrupted.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    corrupted.writeUInt32LE((corrupted.readUInt32LE(central + 16) ^ 1) >>> 0, central + 16);
    expect(() => inspectXlsbSource(corrupted, 'bad.xlsx')).toThrow();
    expect(() => inspectXlsbSource(bytes.subarray(0, bytes.length - 30), 'truncated.xlsx')).toThrow();
  });
  it.each([
    ['oversized text', () => ({ sheet: simpleSheet(textCell('x'.repeat(32768))) })],
    ['range >10k', () => ({ sheet: simpleSheet(textCell('x'), 'A1:A10001') })],
    ['column outside XLSX', () => ({ sheet: simpleSheet(textCell('x'), 'A1:XFE1') })],
    ['row outside XLSX', () => ({ sheet: simpleSheet(textCell('x'), 'A1:A1048577') })],
    ['duplicate cells', () => ({ sheet: simpleSheet(textCell('a') + textCell('b')) })],
    ['cell outside dimension', () => ({ sheet: simpleSheet(textCell('a', 'A2')) })],
    ['9 sheets', () => ({ sheets: 9 })],
    ['named range', () => ({ workbook: '<definedNames><definedName name="Range">Sheet1!A1</definedName></definedNames>' })],
    ['protection', () => ({ sheet: simpleSheet(textCell('a'), 'A1', '<sheetProtection sheet="1"/>') })],
    ['filter', () => ({ sheet: simpleSheet(textCell('a'), 'A1', '<autoFilter ref="A1"/>') })],
    ['conditional formatting', () => ({ sheet: simpleSheet(textCell('a'), 'A1', '<conditionalFormatting sqref="A1"/>') })],
    ['named style', () => ({ styles: '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellStyles><cellStyle name="Important" xfId="0"/></cellStyles></styleSheet>' })],
    ['overlapping merges', () => ({ sheet: simpleSheet(textCell('a'), 'A1:C1', '<mergeCells><mergeCell ref="A1:B1"/><mergeCell ref="B1:C1"/></mergeCells>') })],
  ] as const)('bounds unsupported structure before engine: %s', (_label, options) => {
    expect(() => inspectXlsbSource(xlsbFixture({ sheets: 1, ...options() }), 'fictif.xlsx')).toThrow();
  });
  it('refuses active objects, macros and external data sources', () => {
    expect(() => inspectXlsbSource(mutateXlsx(xlsbFixture(), (_n, b) => b, { 'xl/vbaProject.bin': Buffer.from('fictitious') }), 'active.xlsx')).toThrow();
    const linked = mutateXlsx(xlsbFixture(), (name, bytes) => name === 'xl/_rels/workbook.xml.rels' ? Buffer.from(bytes.toString().replace('</Relationships>', '<Relationship Id="external" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLink" Target="https://example.invalid/fictitious" TargetMode="External"/></Relationships>')) : bytes);
    expect(() => inspectXlsbSource(linked, 'linked.xlsx')).toThrow('contenu actif');
  });
  it('refuses >20MiB expanded ZIP and too many XML nodes before parsing', () => {
    const large = mutateXlsx(xlsbFixture(), (name, bytes) => name === 'xl/styles.xml' ? Buffer.from(`<styleSheet>${' '.repeat(XLSB_LIMITS.expandedBytes)}</styleSheet>`) : bytes);
    expect(() => inspectXlsbSource(large, 'large.xlsx')).toThrow('20 Mio');
    const nodes = mutateXlsx(xlsbFixture(), (name, bytes) => name === 'xl/styles.xml' ? Buffer.from(`<styleSheet>${'<xf/>'.repeat(200001)}</styleSheet>`) : bytes);
    expect(() => inspectXlsbSource(nodes, 'nodes.xlsx')).toThrow('nœuds XML');
  });
  it('rejects more than one million text code units even across individually valid cells', () => {
    const cells = Array.from({ length: 31 }, (_, i) => `<c r="${i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`}1" t="inlineStr"><is><t>${'x'.repeat(32767)}</t></is></c>`).join('');
    expect(() => inspectXlsbSource(xlsbFixture({ sheets: 1, sheet: simpleSheet(cells, 'A1:AE1') }), 'text.xlsx')).toThrow('million');
  });
  it.each([
    simpleSheet('<c r="A1" t="b"><v>2</v></c>'),
    simpleSheet('<c r="A1"><v>123oops</v></c>'),
    simpleSheet(textCell('x'), 'A1', '<cols><col min="1" max="9999999999"/></cols>'),
    simpleSheet(textCell('x')).replace('<row r="1">', '<row r="9999999">'),
    simpleSheet(textCell('x')).replace('spreadsheetml/2006/main', 'spreadsheetml/unknown'),
  ])('rejects malformed values/metadata before engine %#', (sheet) => {
    expect(() => inspectXlsbSource(xlsbFixture({ sheets: 1, sheet }), 'bad.xlsx')).toThrow();
  });
  it('serializes jobs without changing the first job or leaking its private input', async () => {
    let release: (() => void) | undefined, started: (() => void) | undefined;
    const start = new Promise<void>(resolve => { started = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const first = exportXlsbValues({ source: xlsbFixture(), fileName: 'first.xlsx' }, { ...port, run: async options => { started!(); await gate; return runNodeModule(options); } });
    await start;
    await expect(exportXlsbValues({ source: xlsbFixture(), fileName: 'second.xlsx' }, port)).rejects.toThrow('en cours');
    release!(); await expect(first).resolves.toMatchObject({ engine: 'SheetJS CE 0.20.3' });
    expect(readdirSync(root)).toEqual(['component']);
  });
  it.each(['timedOut', 'outputExceeded'] as const)('shared runner %s prevents output and cleans private copies', async (key) => {
    await expect(exportXlsbValues({ source: xlsbFixture(), fileName: 'normal.xlsx' }, { ...port, run: async (options) => {
      expect(options.execArgv).toContain('--max-old-space-size=256');
      expect(options.env).not.toHaveProperty('NODE_OPTIONS');
      expect(options.timeoutMs).toBe(30000);
      return { ...success, [key]: true };
    } })).rejects.toThrow('refusé');
    expect(readdirSync(root)).toEqual(['component']);
  });
  it('rejects corrupted component, no worker launched', async () => {
    const bad = join(root, 'bad'); execFileSync(process.execPath, ['scripts/sheetjs/prepare.mjs', bad]);
    writeFileSync(join(bad, 'xlsx.mjs'), 'malicious or damaged');
    let ran = false;
    await expect(exportXlsbValues({ source: xlsbFixture(), fileName: 'normal.xlsx' }, { ...port, componentDirectory: bad, run: async () => { ran = true; return success; } })).rejects.toThrow('composant');
    expect(ran).toBe(false); rmSync(bad, { recursive: true });
  });
  it('rejects incomplete or extra-key protocol even after a successful child exit', async () => {
    await expect(exportXlsbValues({ source: xlsbFixture(), fileName: 'normal.xlsx' }, { ...port, run: async (options) => {
      writeFileSync(join(options.cwd!, 'result.json'), JSON.stringify({ protocol: 1, unknown: true })); return success;
    } })).rejects.toThrow('protocole');
  });
  it('rejects a replaced worker even with a rewritten matching manifest', async () => {
    const bad = join(root, 'bad-worker'); execFileSync(process.execPath, ['scripts/sheetjs/prepare.mjs', bad]);
    const worker = Buffer.from(readFileSync(join(bad, 'worker.mjs'), 'utf8') + '\n// Fictitious substituted worker.\n');
    writeFileSync(join(bad, 'worker.mjs'), worker);
    const manifest = JSON.parse(readFileSync(join(bad, 'component.json'), 'utf8'));
    manifest.workerSha256 = sha256(worker); writeFileSync(join(bad, 'component.json'), JSON.stringify(manifest));
    let ran = false;
    try {
      await expect(exportXlsbValues({ source: xlsbFixture(), fileName: 'normal.xlsx' }, { ...port, componentDirectory: bad, run: async () => { ran = true; return success; } })).rejects.toThrow('composant');
      expect(ran).toBe(false);
    } finally { rmSync(bad, { recursive: true }); }
  });
  it('confines the conversion process to its working directory (Node permission model; review of 2026-10-14, zone 4)', async () => {
    // The real conversion runs with the same arguments as the product: the launch flags are captured, then replayed
    // on a probe in the same directory with the same runtime. Reading outside, spawning and writing outside are denied.
    let captured: { args: string[]; cwd: string } | null = null;
    await exportXlsbValues({ source: xlsbFixture(), fileName: 'normal.xlsx' }, { ...port, run: async (options) => {
      captured = { args: [...(options.execArgv ?? [])], cwd: options.cwd! };
      const probe = join(options.cwd!, 'probe.mjs');
      writeFileSync(probe, `import { readFileSync, writeFileSync } from 'node:fs';
const out = {};
try { readFileSync(${JSON.stringify(resolve('package.json'))}); out.readOutside = 'allowed'; } catch (e) { out.readOutside = e.code; }
try { writeFileSync(${JSON.stringify(join(root, 'escaped.txt'))}, 'x'); out.writeOutside = 'allowed'; } catch (e) { out.writeOutside = e.code; }
try { (await import('node:child_process')).execFileSync(process.execPath, ['-e', '0']); out.spawn = 'allowed'; } catch (e) { out.spawn = e.code; }
try { writeFileSync('inside.txt', 'x'); out.writeInside = 'allowed'; } catch (e) { out.writeInside = e.code; }
console.log(JSON.stringify(out));`);
      const r = await runNodeModule({ ...options, modulePath: probe });
      writeFileSync(join(root, 'probe-result.json'), r.stdout);
      return runNodeModule(options);
    } });
    expect(captured).not.toBeNull();
    const { args, cwd } = captured!;
    expect(args.slice(0, 3)).toEqual(['--permission', `--allow-fs-read=${cwd}`, `--allow-fs-write=${cwd}`]);
    expect(JSON.parse(readFileSync(join(root, 'probe-result.json'), 'utf8'))).toEqual({ readOutside: 'ERR_ACCESS_DENIED', writeOutside: 'ERR_ACCESS_DENIED', spawn: 'ERR_ACCESS_DENIED', writeInside: 'allowed' });
    expect(readdirSync(root)).not.toContain('escaped.txt');
  });
});

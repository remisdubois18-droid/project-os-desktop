import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { xlsbFixture } from '../../scripts/sheetjs/fixtures';
import { exportXlsbValues, type XlsbPort } from '../../src/backend/modules/documents/xlsb';
import { runExternal } from '../../src/backend/util/external-process';
import { ZipReader } from '../../src/backend/util/zip';
import { sha256 } from '../../src/backend/util/hash';
import { attr, elements, innerText, parseXml, rootElement, walk, type XmlElement } from '../../src/core/documents/xml';
import { sharedStrings } from '../../src/core/imports/xlsx';

const converter = process.env.PROJECT_OS_XLSB_TEST_SOFFICE ?? 'soffice';
const version = spawnSync(converter, ['--version'], { encoding: 'utf8', timeout: 5000 });
const available = version.status === 0 && /LibreOffice/i.test(version.stdout);
const root = mkdtempSync(join(tmpdir(), 'xlsb-independent-')), component = join(root, 'component');
const port: XlsbPort = { componentDirectory: component, executable: process.execPath, run: runExternal, tempRoot: root };
beforeAll(() => { execFileSync(process.execPath, ['scripts/sheetjs/prepare.mjs', component]); });
afterAll(() => { rmSync(root, { recursive: true, force: true }); });
const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
const descendants = (e: XmlElement, name: string) => {
  const out: XmlElement[] = [];
  walk(e, child => { if (local(child) === name) out.push(child); }); return out;
};

/** Independent of SheetJS: inspect LibreOffice's XLSX output with the existing ZIP/XML primitives. */
function data(path: string) {
  const zip = ZipReader.open(path);
  try {
    const text = (name: string) => {
      const entry = zip.entries.find(e => e.name === name); return entry ? zip.read(entry).toString('utf8') : undefined;
    };
    const workbook = rootElement(parseXml(text('xl/workbook.xml')!));
    const shared = text('xl/sharedStrings.xml'), strings = shared ? sharedStrings(shared) : [];
    return {
      date1904: ['true', '1'].includes(attr(descendants(workbook, 'workbookPr')[0]!, 'date1904') ?? 'false'),
      sheets: descendants(workbook, 'sheet').map((sheet, index) => {
        const root = rootElement(parseXml(text(`xl/worksheets/sheet${index + 1}.xml`)!));
        const cells: Record<string, { kind: string; value: string | number | boolean }> = {};
        for (const c of descendants(root, 'c')) {
          const raw = elements(c).find(e => local(e) === 'v');
          if (!raw) continue;
          const kind = attr(c, 't') ?? 'n', value = innerText(raw);
          cells[attr(c, 'r')!] = { kind, value: kind === 's' ? strings[Number(value)]! : kind === 'b' ? value === '1' : kind === 'n' ? Number(value) : value };
        }
        return { name: attr(sheet, 'name'), state: attr(sheet, 'state') ?? 'visible', cells, merges: descendants(root, 'mergeCell').map(m => attr(m, 'ref')) };
      }),
    };
  } finally { zip.close(); }
}

describe('XLSB independent opening (real installed LibreOffice)', () => {
  it.skipIf(!available)('opens product output without repair and matches original structure/types for both date systems', async () => {
    const out = join(root, 'opened'), profile = join(root, 'profile'); mkdirSync(out); mkdirSync(profile);
    const inputs: string[] = [];
    const sourceHashes = new Map<string, string>();
    for (const date1904 of [false, true]) {
      const id = date1904 ? '1904' : '1900';
      const source = xlsbFixture({ date1904 }), original = join(root, `original-${id}.xlsx`);
      writeFileSync(original, source); sourceHashes.set(original, sha256(source)); inputs.push(original);
      const converted = await exportXlsbValues({ source, fileName: 'synthetic.xlsx' }, port);
      const file = join(root, `export-${id}.xlsb`); writeFileSync(file, converted.bytes); inputs.push(file);
    }
    const run = await runExternal({ executable: converter, args: [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--nologo', '--nodefault', '--norestore', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', out, ...inputs], timeoutMs: 75_000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384 });
    expect(run).toMatchObject({ code: 0, timedOut: false, outputExceeded: false });
    expect(run.stderr).toBe(''); expect(run.stdout).not.toMatch(/repair|répar|error|failed/i);
    for (const date1904 of [false, true]) {
      const id = date1904 ? '1904' : '1900';
      const original = data(join(out, `original-${id}.xlsx`));
      const exported = data(join(out, `export-${id}.xlsx`));
      expect(exported).toEqual(original);
      expect(exported.date1904).toBe(date1904);
      expect(exported.sheets.map(s => [s.name, s.state])).toEqual([['Données fictives', 'visible'], ['Feuille 2 α', 'hidden']]);
      expect(exported.sheets[0]!.merges).toEqual(['C1:D1']);
      expect(exported.sheets[0]!.cells['A1']).toEqual({ kind: 's', value: 'é 漢字 🙂\nDeuxième ligne' });
      expect(exported.sheets[0]!.cells['B1']).toEqual({ kind: 's', value: '=2+2' });
      expect(exported.sheets[0]!.cells['A3']).toEqual({ kind: 'n', value: 42 });
      expect(exported.sheets[0]!.cells['C3']).toEqual({ kind: 'b', value: true });
      expect(exported.sheets[0]!.cells['D3']).toEqual({ kind: 'b', value: false });
      expect(exported.sheets[0]!.cells['B5']).toEqual({ kind: 'n', value: date1904 ? 44846.5 : 46308.5 });
      expect(exported.sheets[0]!.cells['D5']).toEqual({ kind: 's', value: '000012345678901234567890' });
      expect(exported.sheets[0]!.cells['B2']).toBeUndefined();
      expect(exported.sheets[1]!.cells['A3']).toEqual({ kind: 's', value: '  espaces  ' });
    }
    for (const [path, hash] of sourceHashes) expect(sha256(readFileSync(path))).toBe(hash);
    console.log(`XLSB independent opener: ${version.stdout.trim()}; four real conversions; both date systems, data, types, addresses, sheet order/visibility, merges preserved; no repair or source mutation.`);
  }, 90_000);
});

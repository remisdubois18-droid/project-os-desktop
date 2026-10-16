/**
 * Producteur des cas de la recette Excel/XLSB (FMT.recette-excel-vm) : entrées synthétiques écrites à la main seulement,
 * exportées par le VRAI export XLSB de Project OS (`exportXlsbValues`), jamais par une seconde implémentation.
 * Regroupé en mémoire par `prepare-excel.mjs` (esbuild) ; exporte aussi `removeTreeSync` pour que tous les retraits de
 * la préparation passent par la fonction du produit (TECH.retrait-lecture-seule).
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { exportXlsbValues, XLSB_ENGINE_SHA256, XLSB_WORKER_SHA256 } from '../../../src/backend/modules/documents/xlsb';
import { xlsbFixture } from '../../../scripts/sheetjs/fixtures';
import { ZipReader } from '../../../src/backend/util/zip';
import { runExternal } from '../../../src/backend/util/external-process';

export { removeTreeSync } from '../../../src/backend/util/files';

const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const cases = [
  { id: 'xlsb-1900', date1904: false, template: false },
  { id: 'xlsb-1904', date1904: true, template: false },
  { id: 'xltx-1900', date1904: false, template: true },
] as const;
/** Cas attendus identiques à l'octet (voir `SAME_BYTES` de `excel-contract.mjs`) : l'export ne garde pas la nature de modèle. */
const sameBytes: Readonly<Record<string, string>> = { 'xltx-1900': 'xlsb-1900' };

export interface PreparedCase { id: string; file: string; sourceSha256: string; sha256: string; bytes: number }
export interface PreparedManifest {
  schema: 'project-os-excel-input/1'; sourceSha: string; fixtureBlob: string; engineSha256: string; workerSha256: string;
  cases: PreparedCase[];
}

/**
 * Exporte les trois cas dans `output` (fichiers neufs en 0o400) et rend le manifeste. `component` : composant SheetJS
 * préparé par `scripts/sheetjs/prepare.mjs` ; le processus de conversion est lancé par l'exécutable courant (`node`).
 */
export async function produce(root: string, output: string, component: string, tempRoot: string, sourceSha: string): Promise<PreparedManifest> {
  const fixture = readFileSync(join(root, 'scripts/sheetjs/fixtures.ts'));
  const fixtureBlob = createHash('sha1').update(`blob ${fixture.length}\0`).update(fixture).digest('hex');
  assert.equal(fixtureBlob, '375c2125b85dc9bab603eb72f0de73f368d040fe');
  const produced: PreparedCase[] = [];
  for (const { id, date1904, template } of cases) {
    const source = xlsbFixture({ date1904, template }), before = sha256(source);
    const result = await exportXlsbValues({ source, fileName: template ? 'synthetic.xltx' : 'synthetic.xlsx' },
      { componentDirectory: component, executable: process.execPath, run: runExternal, tempRoot });
    assert.equal(sha256(source), before); assert.equal(result.sourceSha256, before);
    assert.equal(result.engine, 'SheetJS CE 0.20.3'); assert.equal(result.fidelity, 2);
    assert(result.warnings.length > 0);
    const zip = ZipReader.fromBytes(result.bytes);
    try {
      const names = zip.entries.map(entry => entry.name);
      assert(names.includes('xl/workbook.bin') && !names.includes('xl/workbook.xml'));
      assert(names.includes('xl/worksheets/sheet1.bin') && names.includes('xl/worksheets/sheet2.bin'));
      for (const entry of zip.entries) zip.read(entry); // Vrais contrôles CRC, pas la seule signature PK de quatre octets.
    } finally { zip.close(); }
    const file = `${id}.xlsb`;
    writeFileSync(join(output, file), result.bytes, { flag: 'wx', mode: 0o400 });
    produced.push({ id, file, sourceSha256: before, sha256: sha256(result.bytes), bytes: result.bytes.length });
  }
  for (const [id, same] of Object.entries(sameBytes)) {
    assert.equal(produced.find(item => item.id === id)?.sha256, produced.find(item => item.id === same)?.sha256);
  }
  return { schema: 'project-os-excel-input/1', sourceSha, fixtureBlob, engineSha256: XLSB_ENGINE_SHA256,
    workerSha256: XLSB_WORKER_SHA256, cases: produced };
}

import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { inspectSheetjsComponent } from '../../scripts/check-package.mjs';
// @ts-expect-error Offline preparation script is JavaScript.
import { prepareSheetjs } from '../../scripts/sheetjs/prepare.mjs';

const roots: string[] = [];
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'pos-sheetjs-package-')); roots.push(dir);
  prepareSheetjs(dir); return dir;
}
afterEach(() => { for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true }); });

it('inspecte les octets officiels, les notices et la provenance réellement préparés', () => {
  expect(inspectSheetjsComponent(fixture(), true)).toEqual([]);
  expect(inspectSheetjsComponent(join(tmpdir(), 'pos-missing-sheetjs-component'), true).length).toBeGreaterThan(0);
});

it('un worker et son manifeste auto-réécrits sont refusés', () => {
  const dir = fixture(), bytes = Buffer.from('worker remplacé');
  writeFileSync(join(dir, 'worker.mjs'), bytes);
  const component = JSON.parse(readFileSync(join(dir, 'component.json'), 'utf8')) as Record<string, unknown>;
  component.workerSha256 = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(dir, 'component.json'), JSON.stringify(component));
  expect(inspectSheetjsComponent(dir, true)).toEqual(['SheetJS : identité de composant invalide.']);
});

it('refuse licence absente ou remplacée, avis incomplets et origine falsifiée', () => {
  const dir = fixture(); rmSync(join(dir, 'LICENSE'));
  expect(inspectSheetjsComponent(dir, true).length).toBeGreaterThan(0);
  prepareSheetjs(dir); writeFileSync(join(dir, 'LICENSE'), 'licence remplacée');
  expect(inspectSheetjsComponent(dir, true)).toEqual(['SheetJS/LICENSE : empreinte incorrecte.']);
  prepareSheetjs(dir); writeFileSync(join(dir, 'THIRD_PARTY_NOTICES.txt'), 'texte incomplet');
  expect(inspectSheetjsComponent(dir, true)).toEqual(['SheetJS : notices incomplètes.']);
  prepareSheetjs(dir);
  const provenance = JSON.parse(readFileSync(join(dir, 'provenance.json'), 'utf8')) as Record<string, unknown>;
  provenance.commit = 'a'.repeat(40); writeFileSync(join(dir, 'provenance.json'), JSON.stringify(provenance));
  expect(inspectSheetjsComponent(dir, true)).toEqual(['SheetJS : provenance invalide.']);
});

it('aucun corpus ou fichier supplémentaire ne peut entrer dans le composant', () => {
  const dir = fixture(); writeFileSync(join(dir, 'classeur-personnel.xlsx'), 'refusé');
  expect(inspectSheetjsComponent(dir, true)).toEqual(['SheetJS : ressource inattendue.']);
});

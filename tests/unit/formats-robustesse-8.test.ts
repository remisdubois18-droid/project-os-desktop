/**
 * Chantier L, mission 3, point 1 — reste d'EC-49 (revue du moment C, `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r6-L.md`) :
 * M2R6-L-5 : un document à emplacements répétés en très grand nombre est refusé par le plan du rendu, AVANT que le rendu
 * n'alloue sa sortie (mesure du tas au refus, dans un processus séparé plafonné à 384 Mo (relance 3, LL3-4 : marge sur le
 * tas observé, jusqu’à 234 Mo ; relance 4, LL4-2 : sans le plan, jusqu’à 1,2 Go de RSS selon le cas, mais le texte PPTX
 * de 200 caractères reste sous 384 Mo : ce cas-là ne détecte pas seul le retrait du plan DrawingML, le cas de 20
 * caractères le détecte)) ; M2R6-L-7 : essais E19 (valeur de liste volumineuse en XLSX) et E20 (seuil exact de
 * 50 000 000 de caractères).
 *
 * Relance 4, LL4-1 : la borne de temps des bombes suit la charge mesurée **dans le processus enfant, juste avant et juste
 * après le travail**, par un travail de référence qui alloue (`timing-alloc.ts`) ; LL4-5 : le processus enfant supprime
 * son dossier `bombe-*` (et le dossier temporaire du système n'est pas utilisé : `TMPDIR` pointe sur celui de l'essai).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { OdfRenderer } from '../../src/core/documents/odf';
import { MAX_RENDERED_CHARS, RenderBudget, Renderer } from '../../src/core/documents/wordml';
import { parseXml, serializeXml } from '../../src/core/documents/xml';
import { DrawingRenderer } from '../../src/core/presentations/drawingml';
import { documentXml, noteBody, p, writeDocx } from '../fixtures/documents/docx-builder';
import { contentXml } from '../fixtures/formats/odf-builder';
import { slide2 } from '../fixtures/formats/pptx-builder';
import { ic, model, row, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { scaledBound } from '../fixtures/formats/timing';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-8-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const f = (name: string) => join(dir, name);

function errorOf(fn: () => unknown): (Error & { code?: string }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}
const TEXT_LIMIT = /^Rendu impossible : le texte produit dépasserait 50.000.000 caractères/u;
const NODE_LIMIT = /^Rendu impossible : le document produit compterait plus de 4.000.000 nœuds XML/u;

describe('M2R6-L-5 : refus par le plan du rendu, avant le pic de mémoire (processus séparé, tas plafonné à 384 Mo)', () => {
  const root = resolve(__dirname, '../..');
  const entry = f('bombes.ts');
  const bundle = f('bombes.cjs');
  // Chaque bombe est fabriquée puis prévisualisée dans le processus enfant ; il écrit le message et le tas au refus.
  writeFileSync(
    entry,
    `import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docxAdapter } from ${JSON.stringify(join(root, 'src/backend/modules/documents/docx'))};
import { odtAdapter } from ${JSON.stringify(join(root, 'src/backend/modules/documents/odt'))};
import { pptxAdapter } from ${JSON.stringify(join(root, 'src/backend/modules/documents/pptx'))};
import { writeDocx, p } from ${JSON.stringify(join(root, 'tests/fixtures/documents/docx-builder'))};
import { contentXml, writeOdt, writeZip } from ${JSON.stringify(join(root, 'tests/fixtures/formats/odf-builder'))};
import { para, pptxEntries, run, slide1 } from ${JSON.stringify(join(root, 'tests/fixtures/formats/pptx-builder'))};
import { allocFactor, allocReferenceMs } from ${JSON.stringify(join(root, 'tests/fixtures/formats/timing-alloc'))};
const [kind, size] = [process.argv[2], Number(process.argv[3])];
const d = mkdtempSync(join(tmpdir(), 'bombe-'));
const many = '{{projet}}'.repeat(100_000);
const model = { scalars: { projet: { text: 'x'.repeat(size), label: 'projet' } }, lists: {} };
const refBefore = allocReferenceMs();
const t0 = performance.now();
let message = 'ACCEPTÉ';
try {
  if (kind === 'docx') docxAdapter.preview(writeDocx(join(d, 'b.docx'), p(many).repeat(20)), model);
  if (kind === 'odt') odtAdapter.preview(writeOdt(join(d, 'b.odt'), { content: contentXml('<office:text>' + ('<text:p>' + many + '</text:p>').repeat(19) + '</office:text>') }), model);
  if (kind === 'pptx') {
    const slide = slide1().replace('</p:txBody>', para(run(many)).repeat(20) + '</p:txBody>');
    pptxAdapter.preview(writeZip(join(d, 'b.pptx'), pptxEntries({ slides: [slide] })), model);
  }
} catch (e) {
  message = (e as Error).message;
}
const ms = Math.round(performance.now() - t0);
const heapMB = Math.round(process.memoryUsage().heapUsed / 1e6);
const factor = allocFactor(refBefore, allocReferenceMs());
rmSync(d, { recursive: true, force: true });
console.log(JSON.stringify({ message, ms, heapMB, factor }));
`,
  );
  buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: bundle, logLevel: 'error' });

  const child = (kind: string, size: number) => {
    const r = spawnSync(process.execPath, ['--max-old-space-size=384', bundle, kind, String(size)], { encoding: 'utf8', timeout: 120_000, env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir } });
    expect(r.status, r.stderr.slice(-400)).toBe(0);
    return JSON.parse(r.stdout.trim().split('\n').pop()!) as { message: string; ms: number; heapMB: number; factor: number };
  };

  it.each([
    ['docx', 200, TEXT_LIMIT],
    ['docx', 20, NODE_LIMIT],
    ['odt', 200, TEXT_LIMIT],
    ['odt', 20, NODE_LIMIT],
    ['pptx', 200, TEXT_LIMIT],
    ['pptx', 20, NODE_LIMIT],
  ])('%s, 2 000 000 d’emplacements `{{projet}}`, valeur de %i caractères : refusé, tas sous le plafond de 384 Mo', (kind, size, expected) => {
    const r = child(kind as string, size as number);
    expect(r.message).toMatch(expected as RegExp);
    expect(r.heapMB).toBeLessThan(384);
    // Borne nominale de 15 s, multipliée par le plus grand des ralentissements : celui mesuré dans le processus enfant
    // autour du travail (référence qui alloue, LL4-1) et celui de la référence du processus de l'essai.
    expect(r.ms).toBeLessThan(Math.max(scaledBound(15_000), 15_000 * r.factor));
  }, 180_000);
});

describe('M2R6-L-7 : essais E19 et E20', () => {
  it('E19 : XLSX, liste de 1 000 lignes à valeur de 60 000 caractères : refusé par le texte produit ; 100 lignes de 20 000 : fait', () => {
    const x = writeXlsxFile(f('e19.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{l.x}}'))) });
    const rows = (n: number, len: number) => Array.from({ length: n }, () => ({ x: 'c'.repeat(len) }));
    expect(errorOf(() => xlsxAdapter.preview(x, model({}, { l: rows(1000, 60_000) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    expect(errorOf(() => xlsxAdapter.preview(x, model({}, { l: rows(100, 20_000) })))).toBeUndefined();
  }, 60_000);

  it('E20 : seuil exact : 50 000 000 de caractères produits acceptés, un de plus refusé (DOCX)', () => {
    expect(MAX_RENDERED_CHARS).toBe(50_000_000);
    const docx = writeDocx(f('e20.docx'), p('{{projet}}').repeat(1000), 'En-tête fixe');
    expect(errorOf(() => docxAdapter.preview(docx, model({ projet: 'e'.repeat(50_000) })))).toBeUndefined();
    expect(errorOf(() => docxAdapter.preview(docx, model({ projet: 'e'.repeat(50_001) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
  }, 120_000);

  it('bombe de texte (ligne de liste de 1 800 000 caractères × 150) : refusée par le plan en moins de 5 s', () => {
    const big = 'a'.repeat(900_000);
    const docx = writeDocx(f('texte.docx'), noteBody().replace('{{actions.titre}}', `{{actions.titre}}${big}`).replace('{{actions.echeance}}', `{{actions.echeance}}${big}`));
    const actions = Array.from({ length: 150 }, (_, i) => ({ ref: `A${i}`, titre: 't', echeance: 'e' }));
    const t0 = performance.now();
    expect(errorOf(() => docxAdapter.preview(docx, model({}, { actions })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    expect(performance.now() - t0).toBeLessThan(scaledBound(5000));
  }, 60_000);
});

describe('M2R6-L-5 : le plan compte les valeurs des lignes de liste et refuse avant toute modification de la partie', () => {
  // Budget de 10 000 caractères ; 20 lignes à valeur de 1 000 caractères : 20 000 caractères de valeurs.
  const rows = Array.from({ length: 20 }, (_, i) => ({ ref: `A${i}`, titre: 'v'.repeat(1000), echeance: 'e' }));
  const m = model({}, { actions: rows });
  it.each([
    ['DOCX', () => documentXml(noteBody()), (b: RenderBudget) => new Renderer(m, b)],
    ['ODT', () => contentXml('<office:text><table:table><table:table-row><table:table-cell><text:p>{{actions.titre}}</text:p></table:table-cell></table:table-row></table:table></office:text>'), (b: RenderBudget) => new OdfRenderer(m, b)],
    ['PPTX', () => slide2(), (b: RenderBudget) => new DrawingRenderer(m, b)],
  ] as const)('%s : refus du plan, partie inchangée', (_, xml, make) => {
    const doc = parseXml(xml());
    const before = serializeXml(doc);
    expect(errorOf(() => make(new RenderBudget(10_000)).renderPart(doc))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Rendu impossible : le texte produit dépasserait 10.000 caractères/u) });
    expect(serializeXml(doc)).toBe(before);
    // Témoin : même budget, 5 lignes (5 000 caractères) : rendu fait, partie modifiée.
    const small = parseXml(xml());
    const five = model({}, { actions: rows.slice(0, 5) });
    const ok = _ === 'DOCX' ? new Renderer(five, new RenderBudget(10_000)) : _ === 'ODT' ? new OdfRenderer(five, new RenderBudget(10_000)) : new DrawingRenderer(five, new RenderBudget(10_000));
    ok.renderPart(small);
    expect(serializeXml(small)).not.toBe(before);
  });
});

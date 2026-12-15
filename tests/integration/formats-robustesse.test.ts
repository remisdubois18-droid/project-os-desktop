/**
 * Chantier L, relance 3 de la mission 2 — essais de la revue par l'API réelle (SQLite temporaire) et par une extension
 * (module de N intégré) : noms de parties sans casse et parties `.rels` hors `_rels/` (M2R2-L-1, essais Q1, X5, X6),
 * motifs linéaires (M2R2-L-2, essais Q2, Q3). La règle R-17 (contenu actif d'une extension toujours bloquant) dépend du
 * détecteur de L.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { buildExtension } from '../fixtures/extensions/builder';
import { writeZip } from '../fixtures/formats/odf-builder';
import { pptxEntries } from '../fixtures/formats/pptx-builder';
import { DECL, ic, R, row, S, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { testEnv, type TestEnv } from '../helpers/backend';
import { scaledBound } from '../fixtures/formats/timing';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const bindings = NOTE_BINDINGS as unknown as Binding[];
const SLIDE_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const WS_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
const DDE = `<c r="B1"><f>cmd|' /C calc'!A0</f><v>0</v></c>`;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

/** Présentation dont la diapositive 1 (action « programme ») est rangée sous `.dat`, déclarée par `override`. */
function slideDat(name: string, override: string): string {
  const slide = pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8').replace('<p:cNvPr id="2" name="Titre 1"/>', '<p:cNvPr id="2" name="Titre 1"><a:hlinkClick r:id="" action="ppaction://program"/></p:cNvPr>');
  const entries = pptxEntries({ slides: [slide] }).map((e) => {
    if (e.name === 'ppt/slides/slide1.xml') return { ...e, name: 'ppt/slides/slide1.dat' };
    if (e.name === 'ppt/slides/_rels/slide1.xml.rels') return { ...e, name: 'ppt/slides/_rels/slide1.dat.rels' };
    if (e.name === 'ppt/_rels/presentation.xml.rels' || e.name === 'ppt/notesSlides/_rels/notesSlide1.xml.rels') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('slides/slide1.xml', 'slides/slide1.dat')) };
    if (e.name === '[Content_Types].xml') return { ...e, data: Buffer.from(e.data.toString('utf8').replace(`<Override PartName="/ppt/slides/slide1.xml" ContentType="${SLIDE_TYPE}"/>`, `<Override PartName="${override}" ContentType="${SLIDE_TYPE}"/>`)) };
    return e;
  });
  return writeZip(join(env.root, name), entries);
}

/** Classeur dont la seconde feuille (formule DDE) est rangée sous `sheet2.rels`. */
function relsSheet(name: string): string {
  return writeXlsxFile(join(env.root, name), {
    sheet: sheetXml(row(1, ic('A1', '{{projet}}'))),
    workbook: `${DECL}<workbook xmlns="${S}" xmlns:r="${R}"><workbookPr/><sheets><sheet name="Note" sheetId="1" r:id="rId1"/><sheet name="Autre" sheetId="2" r:id="rIdX"/></sheets></workbook>`,
    rels: `<Relationship Id="rIdX" Type="${R}/worksheet" Target="worksheets/sheet2.rels"/>`,
    types: `<Override PartName="/xl/worksheets/sheet2.rels" ContentType="${WS_TYPE}"/>`,
    extra: [{ name: 'xl/worksheets/sheet2.rels', data: sheetXml(row(1, ic('A1', 'fixe') + DDE)) }],
  });
}

describe('M2R2-L-1 : contournements par la casse et par le nom `.rels`', () => {
  it('Q1 : diapositive `.dat` déclarée en MAJUSCULES, action « programme » : import refusé sans confirmation (formats:pptx:import)', async () => {
    await expect(app.call('documents.importTemplate', { sourcePath: slideDat('maj.pptx', '/PPT/SLIDES/SLIDE1.DAT'), name: 'Majuscules' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: [expect.stringContaining('ppt/slides/slide1.dat : ppaction://program')] },
    });
    expect(await app.call('documents.listTemplates')).toEqual([]);
  });

  it('X5, X6 : extension qui apporte ces fichiers : refusée (constat bloquant du contenu actif, R-17)', async () => {
    for (const [key, file, target] of [
      ['maj', slideDat('x5.pptx', '/PPT/SLIDES/SLIDE1.DAT'), 'templates/majuscules.pptx'],
      ['rels', relsSheet('x6.xlsx'), 'templates/classeur.xlsx'],
    ] as const) {
      const ext = buildExtension(join(env.root, `${key}.posext`), { methods: [], templates: [{ name: key, docx: file, file: target }] });
      const inspection = await app.call('extensions.inspect', { path: ext });
      expect(inspection.findings.filter((x) => x.severity === 'blocking').map((x) => x.code), key).toEqual(['template_active_content']);
      expect(inspection.contributions.map((c) => c.action), key).toEqual(['refused']);
    }
  });
});

describe('M2R2-L-2 : temps bornés par l’API', () => {
  it('Q2 : dessin mal formé de 80 000 « < » : documents.inspectFile rapide', async () => {
    const path = writeXlsxFile(join(env.root, 'dessin.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/drawings/drawing1.xml', data: `{{${'<'.repeat(80_000)}` }] });
    const t0 = performance.now();
    await app.call('documents.inspectFile', { sourcePath: path });
    expect(performance.now() - t0).toBeLessThan(scaledBound(2000));
  });

  it('Q3 : modèle XLSX dont 4 lignes vont de A à XFD : documents.previewTemplate rapide (formats:xlsx:preview)', async () => {
    const rows = row(1, ic('A1', '{{projet}}')) + [2, 3, 4, 5].map((r) => row(r, ic(`A${r}`, 'x') + ic(`XFD${r}`, 'y'))).join('');
    const t = await app.call('documents.importTemplate', { sourcePath: writeXlsxFile(join(env.root, 'large.xlsx'), { sheet: sheetXml(rows) }), name: 'Large', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: bindings.filter((b) => b.slot === 'projet') });
    const t0 = performance.now();
    const p = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(performance.now() - t0).toBeLessThan(scaledBound(2000));
    expect(p.paragraphs).toContain('Refonte intranet');
  });
});

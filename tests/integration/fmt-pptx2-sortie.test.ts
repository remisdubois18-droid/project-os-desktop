/**
 * FMT-PPTX2 (UC-28) — une présentation `.pptx` générée sort de l'espace sans ses repères invisibles, par l'API réelle du
 * module Documents (SQLite temporaire) et LibreOffice réel quand il est là : export PDF, aperçu fidèle, visionneuse,
 * diapositives d'une réunion (`derivePdf`), copie exportée `.ppt`/`.pot`/`.pps`, copie du fichier d'un modèle (avec et
 * sans retrait des métadonnées). Après chaque sortie, la version et la copie de travail de l'espace gardent leurs repères
 * (empreintes identiques) et la relecture des écarts rend le même rapport. Présentation sans repère : chemin inchangé.
 * Essais LibreOffice **ignorés avec leur raison** si LibreOffice ou `pdftotext` manque (Linux seulement).
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { converterStatus, CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { derivePdf } from '../../src/backend/modules/documents/conversions';
import { outboundBytes, stripOutboundCopy, withOutboundSource } from '../../src/backend/modules/documents/pptx-outbound';
import type { Binding } from '../../src/core/contracts/api/documents';
import { openCfb } from '../../src/core/documents/cfb';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip, readZipPart, writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const onLinux = process.platform === 'linux';
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = onLinux ? await converterStatus(true) : null;
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
const pdftotext = onLinux ? spawnSync('pdftotext', ['-v'], { encoding: 'utf8' }) : null;
const available = onLinux && exigerLibreOffice(status?.state === 'available', status?.detail ?? 'LibreOffice non cherché') && pdftotext !== null && !pdftotext.error;

/** Caractère d'étiquette Unicode (repère ou drapeau) ; la présentation des essais n'a aucun emoji. */
const TAG = /[\u{E0000}-\u{E007F}]/u;
/** Début ou fin de repère. */
const MARK = /[\u{E007B}\u{E007D}]/u;

const dir = mkdtempSync(join(tmpdir(), 'fmt-pptx2-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

function pdfFileText(file: string): string {
  const text = spawnSync('pdftotext', [file, '-'], { encoding: 'utf8' });
  expect(text.status, text.stderr).toBe(0);
  // Espaces et retours à la ligne du PDF ramenés à une espace (un texte peut être coupé en lignes).
  return text.stdout.replace(/\s+/g, ' ');
}
function pdfBytesText(bytes: Buffer): string {
  const file = join(mkdtempSync(join(dir, 'pdf-')), 'x.pdf');
  writeFileSync(file, bytes);
  return pdfFileText(file);
}

/** Textes de toutes les parties XML d'un paquet (décodées en UTF-8 ou UTF-16 selon leur BOM). */
function packageTexts(file: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of zipEntries(file)) {
    if (!/\.(xml|rels)$/.test(e.name)) continue;
    const d = e.data;
    out.set(e.name, d[0] === 0xff && d[1] === 0xfe ? d.subarray(2).toString('utf16le') : d.toString('utf8'));
  }
  return out;
}
function expectNoMarkerInPackage(file: string): void {
  for (const [name, text] of packageTexts(file)) {
    expect(TAG.test(text), name).toBe(false);
    expect(/&#(x0*e007[0-9a-f]|9176\d\d);/i.test(text), name).toBe(false);
  }
}

/** Texte UTF-16 d'un flux binaire PowerPoint, aux deux alignements. */
function pptStreamText(bytes: Buffer): string {
  const stream = openCfb(bytes).children.find((e) => e.type === 'stream' && e.name === 'PowerPoint Document')!;
  const data = stream.read();
  return `${Buffer.from(data).toString('utf16le')}\n${Buffer.from(data.subarray(1)).toString('utf16le')}`;
}

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

/** Présentation générée, puis modifiée hors application (version 2) : la relecture rend un écart. */
async function generatedWithDivergence() {
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'presentation', 'note.pptx'), name: 'note.pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
  const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Présentation de lancement' });
  const documentId = g.document.item.id;
  const working = g.document.workingPath!;
  editZip(working, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('Moderniser l’intranet', 'Objectif revu en séance') : x));
  await app.call('documents.syncExternal', { projectId });
  const report = await app.call('documents.divergences', { documentId });
  expect(report.divergences).toHaveLength(1);
  const version = (await app.call('documents.get', { documentId })).versions.find((v) => v.version === 2)!;
  const versionPath = version.absolutePath!;
  // Contrôle positif : la version de l'espace porte bien des repères.
  expect(readZipPart(versionPath, 'ppt/slides/slide1.xml')).toMatch(MARK);
  const before = { version: sha(versionPath), working: sha(working) };
  const unchanged = async () => {
    expect(sha(versionPath)).toBe(before.version);
    expect(sha(working)).toBe(before.working);
    expect(readZipPart(versionPath, 'ppt/slides/slide1.xml')).toMatch(MARK);
    expect(await app.call('documents.divergences', { documentId })).toEqual(report);
  };
  return { documentId, versionId: version.id, versionPath, working, unchanged };
}

describe('aides de sortie (sans convertisseur)', () => {
  it('withOutboundSource : copie sans repère dans toutes les parties XML, fichier de l’espace intact, dossier de travail retiré', async () => {
    const { versionPath, unchanged } = await generatedWithDivergence();
    let seen = '';
    const r = await withOutboundSource({ path: versionPath, fileName: 'Présentation.pptx' }, 'Essai', async (p) => {
      seen = p;
      expect(p).not.toBe(versionPath);
      expect(p).toMatch(/\.pptx$/);
      expectNoMarkerInPackage(p);
      // Le texte des valeurs reste.
      expect(readZipPart(p, 'ppt/slides/slide1.xml')).toContain('Objectif revu en séance');
      expect(readZipPart(p, 'ppt/slides/slide1.xml')).toContain('Refonte intranet');
      return 'ok';
    });
    expect(r).toBe('ok');
    expect(existsSync(seen)).toBe(false);
    await unchanged();
  });

  it('présentation sans repère (modèle .pptx, .odp) et autre format : chemin d’origine rendu tel quel, aucune copie', async () => {
    for (const file of [join(CORPUS_DIR, 'presentation', 'note.pptx'), join(CORPUS_DIR, 'texte', 'note.docx')]) {
      const name = file.split(/[\\/]/).pop()!;
      expect(await withOutboundSource({ path: file, fileName: name }, 'Essai', async (p) => p)).toBe(file);
    }
    const odp = readdirSync(join(CORPUS_DIR, 'presentation')).find((n) => n.endsWith('.odp'));
    if (odp) expect(await withOutboundSource({ path: join(CORPUS_DIR, 'presentation', odp), fileName: odp }, 'Essai', async (p) => p)).toBe(join(CORPUS_DIR, 'presentation', odp));
    // Copie temporaire d'un modèle sans repère : non touchée, octet pour octet.
    const copy = join(mkdtempSync(join(dir, 'modele-')), 'm.pptx');
    copyFileSync(join(CORPUS_DIR, 'presentation', 'note.pptx'), copy);
    expect(stripOutboundCopy(copy, 'pptx', 'Essai')).toBe(false);
    expect(sha(copy)).toBe(sha(join(CORPUS_DIR, 'presentation', 'note.pptx')));
    const bytes = readFileSync(copy);
    expect(await outboundBytes('m.pptx', bytes, 'Essai')).toBe(bytes);
  });

  it('repères en références numériques, dans un attribut descr, un commentaire et une partie UTF-16 : tous retirés ; encodage gardé', async () => {
    const { versionPath } = await generatedWithDivergence();
    const file = join(mkdtempSync(join(dir, 'variantes-')), 'p.pptx');
    copyFileSync(versionPath, file);
    const ncr = (s: string) => s.replace(/[\u{E0000}-\u{E007F}]/gu, (c) => `&#x${c.codePointAt(0)!.toString(16)};`);
    const slide1 = readZipPart(file, 'ppt/slides/slide1.xml');
    const marker = /[\u{E007B}][\u{E0020}-\u{E007E}]+\u{E007F}/u.exec(slide1)![0];
    editZip(file, (x, name) =>
      name === 'ppt/slides/slide1.xml'
        ? ncr(x).replace('<p:cNvPr ', `<!-- ${marker} --><p:cNvPr descr="Logo ${marker}PRJ" `)
        : x,
    );
    // slide2 réécrite en UTF-16 LE avec BOM.
    const entries = zipEntries(file).map((e) => (e.name === 'ppt/slides/slide2.xml'
      ? { name: e.name, data: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(e.data.toString('utf8').replace('encoding="UTF-8"', 'encoding="UTF-16"'), 'utf16le')]) }
      : { name: e.name, data: e.data }));
    writeZip(file, entries);
    expect(packageTexts(file).get('ppt/slides/slide2.xml')).toMatch(MARK);
    expect(readZipPart(file, 'ppt/slides/slide1.xml')).toMatch(/&#xe007b;/);
    await withOutboundSource({ path: file, fileName: 'p.pptx' }, 'Essai', async (p) => {
      expectNoMarkerInPackage(p);
      const slide2 = zipEntries(p).find((e) => e.name === 'ppt/slides/slide2.xml')!.data;
      expect([slide2[0], slide2[1]]).toEqual([0xff, 0xfe]);
      expect(packageTexts(p).get('ppt/slides/slide1.xml')).toContain('descr="Logo PRJ"');
      return null;
    });
    // Mêmes octets pour une pièce jointe (aide prête pour CONN-M365-2).
    const out = await outboundBytes('p.pptx', readFileSync(file), 'Essai');
    const outFile = join(mkdtempSync(join(dir, 'piece-')), 'p.pptx');
    writeFileSync(outFile, out);
    expectNoMarkerInPackage(outFile);
  });

  it('drapeau emoji d’une valeur : sort intact, les repères autour sont retirés', async () => {
    const flag = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    const flagged = (await app.call('projects.create', { name: 'Équipe drapeau', code: 'DRP', methodKey: NOTE_METHOD_KEY, fields: { objectif: `Équipe ${flag}` } })).id;
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'presentation', 'note.pptx'), name: 'note.pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId: flagged, templateId: t.id, title: 'Drapeau' });
    await withOutboundSource({ path: g.version.absolutePath!, fileName: 'd.pptx' }, 'Essai', async (p) => {
      const slide = readZipPart(p, 'ppt/slides/slide1.xml');
      expect(slide).toContain(`Équipe ${flag}`);
      expect(slide).not.toMatch(MARK);
      return null;
    });
  });

  it('présentation illisible : sortie refusée, rien n’est transmis à la conversion', async () => {
    const bad = join(mkdtempSync(join(dir, 'illisible-')), 'x.pptx');
    writeFileSync(bad, 'pas une archive');
    let called = false;
    await expect(withOutboundSource({ path: bad, fileName: 'x.pptx' }, 'Export PDF', async () => { called = true; })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/^Export PDF : les repères invisibles .* rien n’a été écrit/) });
    expect(called).toBe(false);
  });

  it('copie du fichier d’un modèle venu d’une présentation générée (avec et sans retrait des métadonnées) : sans repère', async () => {
    const { versionPath, unchanged } = await generatedWithDivergence();
    const t = await app.call('documents.importTemplate', { sourcePath: versionPath, name: 'reprise.pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    for (const anonymize of [false, true]) {
      const out = join(mkdtempSync(join(dir, 'modele-')), 'modele.pptx');
      await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: out, anonymize });
      expectNoMarkerInPackage(out);
      expect(readZipPart(out, 'ppt/slides/slide1.xml')).toContain('Objectif revu en séance');
    }
    await unchanged();
  });
});

describe.skipIf(!available)(`LibreOffice réel : ${available ? status?.path : 'LibreOffice ou pdftotext absent, ou hors Linux'}`, () => {
  it('export PDF, aperçu fidèle, visionneuse, diapositives d’une réunion : texte du PDF sans repère ; espace intact', async () => {
    const { documentId, versionId, versionPath, unchanged } = await generatedWithDivergence();
    const target = join(mkdtempSync(join(dir, 'pdf-')), 'Présentation.pdf');
    await app.call('documents.exportPdf', { documentId, versionId, targetPath: target });
    const exported = pdfFileText(target);
    // Seule la diapositive 2 (tableau des actions) est dessinée par LibreOffice : les espaces réservés de la
    // diapositive 1 de l'échantillon n'ont pas de disposition qui les place (limite de l'échantillon, pas des repères).
    expect(exported).toContain('A-1 Recenser les besoins');
    expect(TAG.test(exported)).toBe(false);
    await unchanged();

    const preview = await app.call('documents.previewPdf', { documentId, versionId });
    expect(TAG.test(pdfFileText(preview.path))).toBe(false);
    await unchanged();

    const view = await app.call('documents.viewVersion', { documentId, versionId });
    const viewed = pdfBytesText(Buffer.from(view.dataBase64, 'base64'));
    expect(viewed).toContain('A-1 Recenser les besoins');
    expect(TAG.test(viewed)).toBe(false);
    await unchanged();

    const slides = await derivePdf({ path: versionPath, fileName: 'support.pptx' }, 'Diapositives', 'presentation');
    expect(TAG.test(pdfBytesText(slides.pdf))).toBe(false);
    await unchanged();
  }, 300_000);

  it.each(['ppt', 'pot', 'pps'] as const)('copie exportée .%s : aucune étiquette dans le binaire ; espace intact', async (format) => {
    const { documentId, versionId, unchanged } = await generatedWithDivergence();
    const target = join(mkdtempSync(join(dir, 'office-')), `p.${format}`);
    await app.call('documents.exportOfficeFile', { documentId, versionId, targetPath: target, format });
    const text = pptStreamText(readFileSync(target));
    expect(text).toContain('Recenser les besoins');
    expect(TAG.test(text)).toBe(false);
    await unchanged();
  }, 300_000);
});

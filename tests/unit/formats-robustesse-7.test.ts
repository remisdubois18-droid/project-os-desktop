/**
 * Chantier L, relance 6 de la mission 2 — revue du moment C (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r5-L.md`) :
 * budget de nœuds sans exception pour les parties qui ne
 * commencent pas par `<` (M2R5-L-2) ; borne du texte et des nœuds réellement produits au rendu, commune aux adaptateurs,
 * sans faux refus des modèles plausibles (M2R5-L-3, M2R5-L-4) ; un essai de la borne par adaptateur (M2R5-L-6).
 */
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { CONVERTER_ENV, locateConverter } from '../../src/backend/modules/documents/converter';
import { afterAll, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { odpAdapter, odtAdapter } from '../../src/backend/modules/documents/odt';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { documentXml, headerXml, noteBody, p, writeDocx } from '../fixtures/documents/docx-builder';
import { contentXml, writeOdt, writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { pptxEntries, slide1, slide2 } from '../fixtures/formats/pptx-builder';
import { ic, model, row, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { scaledBound } from '../fixtures/formats/timing';
import { estLibreOffice } from '../helpers/exigence-composants.mjs';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-7-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const f = (name: string) => join(dir, name);

function errorOf(fn: () => unknown): (Error & { code?: string; details?: unknown }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string; details?: unknown };
  }
  return undefined;
}
const timed = <T>(fn: () => T): [T, number] => {
  const t0 = performance.now();
  const r = fn();
  return [r, performance.now() - t0];
};
/** Remplace (ou ajoute) des entrées d'un paquet existant. */
const withEntries = (path: string, from: string, parts: Record<string, Buffer | string>) => {
  const base = zipEntries(from).map((e) => ({ name: e.name, data: e.name in parts ? Buffer.from(parts[e.name]!) : e.data }));
  const added = Object.keys(parts).filter((n) => !base.some((e) => e.name === n)).map((n) => ({ name: n, data: Buffer.from(parts[n]!) }));
  return writeZip(path, [...base, ...added]);
};
const noDecl = (xml: string) => xml.replace(/^<\?xml[^>]*\?>\s*/, '');
const PART = (part: string) => new RegExp(`^Ce fichier ne peut pas être analysé : la partie ${part.replace(/[./]/g, '\\$&')} contient plus de 2.000.000 nœuds XML`, 'u');
const TEXT_LIMIT = /^Rendu impossible : le texte produit dépasserait 50.000.000 caractères/u;
const NODE_LIMIT = /^Rendu impossible : le document produit compterait plus de 4.000.000 nœuds XML/u;
const rows = (n: number, value = (i: number) => `v${i}`) => Array.from({ length: n }, (_, i) => ({ x: value(i) }));
const actions = (n: number) => Array.from({ length: n }, (_, i) => ({ ref: `A${i}`, titre: `Action ${i}`, echeance: '2026-10-01' }));

describe('M2R5-L-2 : budget de nœuds pour toute partie, quel que soit son début', () => {
  const comments = `${p('{{projet}}')}<w:p>${'a<!---->'.repeat(1_000_001)}</w:p>`;

  it.each([
    ['64 fins de ligne', '\n'.repeat(64)],
    ['64 blancs et un caractère', `${' '.repeat(64)}x`],
    ['un caractère', 'a'],
  ])('DOCX de commentaires précédé de %s : refusé par le budget d’une partie, rapidement', (_, prefix) => {
    const base = writeDocx(f('pref-base.docx'));
    const docx = withEntries(f('pref.docx'), base, { 'word/document.xml': prefix + noDecl(documentXml(comments)) });
    const [e, ms] = timed(() => errorOf(() => docxAdapter.inspect(docx)));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(PART('word/document.xml')) });
    expect(ms).toBeLessThan(scaledBound(5000));
  }, 60_000);

  it('trois en-têtes de 1 500 000 nœuds précédés de 64 blancs : refusés par le total du fichier', () => {
    const base = writeDocx(f('entetes-pref-base.docx'));
    const header = `${' '.repeat(64)}${noDecl(headerXml('x')).replace(/<w:p>.*<\/w:p>/u, '<w:p/>'.repeat(1_500_000))}`;
    const docx = withEntries(f('entetes-pref.docx'), base, Object.fromEntries([1, 2, 3].map((i) => [`word/entete${i}.xml`, header])));
    expect(errorOf(() => docxAdapter.inspect(docx))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier ne peut pas être analysé : ses parties XML comptent plus de 4.000.000 nœuds au total/u) });
  }, 120_000);

  it('ODT dont `content.xml` est précédé de 64 fins de ligne : refusé par le budget d’une partie', () => {
    const t = writeOdt(f('pref.odt'), { content: '\n'.repeat(64) + noDecl(contentXml(`<office:text><text:p>{{projet}}</text:p>${'<text:p/>'.repeat(2_000_001)}</office:text>`)) });
    const [e, ms] = timed(() => errorOf(() => odtAdapter.inspect(t)));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(PART('content.xml')) });
    expect(ms).toBeLessThan(scaledBound(5000));
  }, 60_000);

  it('partie en UTF-16 (avec marque d’ordre) : comptée comme les autres, refusée', () => {
    const base = writeDocx(f('utf16-base.docx'));
    const xml = documentXml(`${p('{{projet}}')}${'<w:p/>'.repeat(2_000_001)}`).replace('encoding="UTF-8"', 'encoding="UTF-16"');
    const docx = withEntries(f('utf16.docx'), base, { 'word/document.xml': Buffer.from(`﻿${xml}`, 'utf16le') });
    const [e, ms] = timed(() => errorOf(() => docxAdapter.inspect(docx)));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(PART('word/document.xml')) });
    expect(ms).toBeLessThan(scaledBound(5000));
    // Témoin : le même document en UTF-16, de taille ordinaire, est lu.
    const small = withEntries(f('utf16-petit.docx'), base, { 'word/document.xml': Buffer.from(`﻿${documentXml(noteBody()).replace('encoding="UTF-8"', 'encoding="UTF-16"')}`, 'utf16le') });
    expect(docxAdapter.inspect(small).slots.map((s) => s.slot)).toContain('projet');
  }, 60_000);

  it('ODT de liste précédé de 64 fins de ligne : borne du rendu toujours appliquée', () => {
    const spaces = '<text:s text:c="1000"/>'.repeat(950);
    const cell = `<table:table-cell><text:p>{{l.x}}${spaces}</text:p>${`<text:p>${spaces}</text:p>`.repeat(19)}</table:table-cell>`;
    const t = writeOdt(f('liste-pref.odt'), { content: '\n'.repeat(64) + noDecl(contentXml(`<office:text><table:table><table:table-row>${cell}</table:table-row></table:table></office:text>`)) });
    const [e, ms] = timed(() => errorOf(() => odtAdapter.preview(t, model({}, { l: rows(100) }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    expect(ms).toBeLessThan(scaledBound(10_000));
  }, 60_000);
});

describe('M2R5-L-6 : borne du texte produit, un essai par adaptateur', () => {
  const big = 'a'.repeat(900_000);

  it('DOCX : ligne de liste de 1 800 000 caractères, 150 lignes : refusée plus vite que le rendu de 10 lignes (faites)', () => {
    const docx = writeDocx(f('borne.docx'), noteBody().replace('{{actions.titre}}', `{{actions.titre}}${big}`).replace('{{actions.echeance}}', `{{actions.echeance}}${big}`));
    const [e, ms] = timed(() => errorOf(() => docxAdapter.preview(docx, model({}, { actions: actions(150) }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    // Borne relative, mesurée dans le même passage (relance 1 de la mission 3 : robuste sous charge) : le refus de 150
    // lignes vient du plan du rendu, avant toute construction ; il est plus rapide que le rendu réussi de 10 lignes.
    const [ok, reference] = timed(() => errorOf(() => docxAdapter.preview(docx, model({}, { actions: actions(10) }))));
    expect(ok).toBeUndefined();
    expect(ms).toBeLessThan(reference);
  }, 60_000);

  it('PPTX : ligne de tableau de 1 800 000 caractères, 150 lignes : refusée plus vite que le rendu de 10 lignes (faites)', () => {
    const s2 = slide2().replace('{{actions.titre}}', `{{actions.titre}}${big}`).replace('{{actions.echeance}}', `{{actions.echeance}}${big}`);
    const pptx = writeZip(f('borne.pptx'), pptxEntries({ slides: [slide1(), s2] }));
    const [e, ms] = timed(() => errorOf(() => pptxAdapter.preview(pptx, model({}, { actions: actions(150) }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    // Borne relative, mesurée dans le même passage (relance 1 de la mission 3 : robuste sous charge) : le refus de 150
    // lignes vient du plan du rendu, avant toute construction ; il est plus rapide que le rendu réussi de 10 lignes.
    const [ok, reference] = timed(() => errorOf(() => pptxAdapter.preview(pptx, model({}, { actions: actions(10) }))));
    expect(ok).toBeUndefined();
    expect(ms).toBeLessThan(reference);
  }, 60_000);

  it('XLSX : ligne de liste de 100 cellules fixes de 32 000 caractères, 100 lignes : refusée ; 5 lignes : faite', () => {
    const fixed = Array.from({ length: 100 }, (_, i) => ic(`${letters(i + 1)}1`, i === 0 ? '{{l.x}}' : 'b'.repeat(32_000))).join('');
    const x = writeXlsxFile(f('borne.xlsx'), { sheet: sheetXml(row(1, fixed)) });
    const [e, ms] = timed(() => errorOf(() => xlsxAdapter.preview(x, model({}, { l: rows(100) }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    expect(ms).toBeLessThan(scaledBound(10_000));
    expect(errorOf(() => xlsxAdapter.preview(x, model({}, { l: rows(5) })))).toBeUndefined();
  }, 60_000);

  it('ODT : valeurs insérées répétées (1 000 emplacements, valeur de 60 000 caractères) : refusées', () => {
    const t = writeOdt(f('valeurs.odt'), { content: contentXml(`<office:text>${'<text:p>{{projet}}</text:p>'.repeat(1000)}</office:text>`) });
    expect(errorOf(() => odtAdapter.preview(t, model({ projet: 'c'.repeat(60_000) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    expect(errorOf(() => odtAdapter.preview(t, model({ projet: 'c'.repeat(200) })))).toBeUndefined();
  }, 60_000);
});

describe('M2R5-L-4 : valeurs répétées (2 000 000 d’emplacements `{{projet}}`, valeur de 200 caractères)', () => {
  it('dans un seul paragraphe : refusé à l’inspection (paragraphe de plus de 2 000 000 de caractères), rapidement', () => {
    const docx = writeDocx(f('scalaire-1.docx'), p('{{projet}}'.repeat(2_000_000)));
    const [e, ms] = timed(() => errorOf(() => docxAdapter.preview(docx, model({ projet: 'x'.repeat(200) }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier ne peut pas être analysé : un paragraphe compte plus de 2.000.000 caractères/u) });
    expect(ms).toBeLessThan(scaledBound(5000));
  }, 60_000);

  it('en vingt paragraphes : refusé au rendu par le texte produit ; valeur de 20 caractères : par les nœuds produits', () => {
    const docx = writeDocx(f('scalaire-20.docx'), p('{{projet}}'.repeat(100_000)).repeat(20));
    expect(errorOf(() => docxAdapter.preview(docx, model({ projet: 'x'.repeat(200) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(TEXT_LIMIT) });
    expect(errorOf(() => docxAdapter.preview(docx, model({ projet: 'x'.repeat(20) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(NODE_LIMIT) });
  }, 120_000);
});

describe('M2R5-L-3 : modèles plausibles acceptés', () => {
  it('DOCX de plus de 2 Mo de XML, liste de 500 lignes : aperçu fait', () => {
    const fixed = p(`Texte fixe du modèle. ${'x'.repeat(200)}`).repeat(10_000);
    const docx = writeDocx(f('plausible.docx'), fixed + noteBody());
    const preview = docxAdapter.preview(docx, model({}, { actions: actions(500) }));
    expect(preview.report.filled).toContain('actions');
    // Registre de 5 000 lignes à titres de 1 000 caractères (5 000 000 de caractères insérés) : fait.
    const long = Array.from({ length: 5000 }, (_, i) => ({ ref: `R${i}`, titre: `Risque ${i} ${'d'.repeat(1000)}`, echeance: '2026-10-01' }));
    expect(errorOf(() => docxAdapter.preview(docx, model({}, { actions: long })))).toBeUndefined();
  }, 60_000);

  it('XLSX de 125 000 cellules stylées, liste de 400 lignes : aperçu fait', () => {
    const cells = (r: number) => Array.from({ length: 100 }, (_, c) => `<c r="${letters(c + 1)}${r}" s="1"/>`).join('');
    const body = Array.from({ length: 1250 }, (_, i) => row(i + 1, cells(i + 1))).join('') + row(1251, ic('A1251', '{{l.x}}'));
    const x = writeXlsxFile(f('plausible.xlsx'), { sheet: sheetXml(body) });
    const preview = xlsxAdapter.preview(x, model({}, { l: rows(400) }));
    expect(preview.report.filled).toContain('l');
  }, 60_000);

  it('classeur de 300 000 cellules remplies (borne déclarée) : lu ; 340 000 : refusé par le budget d’une partie', () => {
    const sheet = (n: number) => {
      const out: string[] = [];
      for (let r = 1; r <= n / 100; r++) out.push(row(r, Array.from({ length: 100 }, (_, c) => ic(`${letters(c + 1)}${r}`, r === 1 && c === 0 ? '{{projet}}' : 'x')).join('')));
      return sheetXml(out.join(''));
    };
    expect(errorOf(() => xlsxAdapter.inspect(writeXlsxFile(f('cellules-300k.xlsx'), { sheet: sheet(300_000) })))).toBeUndefined();
    expect(errorOf(() => xlsxAdapter.inspect(writeXlsxFile(f('cellules-340k.xlsx'), { sheet: sheet(340_000) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(PART('xl/worksheets/sheet1.xml')) });
  }, 180_000);

  const CANDY = join(modelesLibreOffice(), 'presnt', 'Candy.otp');
  it.skipIf(!existsSync(CANDY))('modèle réel `Candy.otp` (LibreOffice), liste de 2 000 lignes dans le modèle de rendu : aperçu fait', () => {
    expect(errorOf(() => odpAdapter.preview(CANDY, model({}, { l: rows(2000) })))).toBeUndefined();
  });
});

/**
 * Dossier des modèles livrés avec LibreOffice : sous Linux, celui d'avant ; ailleurs (D-228), à côté du LibreOffice retenu
 * par la recherche du produit (`<installation>/program/soffice.exe` → `<installation>/share/template/common` sous
 * Windows). Fichiers de la machine, robustesse hors matrice : absents, l'essai s'ignore (jamais exigé par la recette :
 * leur présence dépend de l'installation de LibreOffice, pas d'une fonction du produit).
 */
function modelesLibreOffice(): string {
  if (process.platform === 'linux') return '/usr/lib/libreoffice/share/template/common';
  const saved = process.env[CONVERTER_ENV];
  delete process.env[CONVERTER_ENV];
  try {
    // D-373 : seul LibreOffice compte (Office du poste, `office:…`, n'a pas de modèles).
    const found = locateConverter().path;
    const exe = estLibreOffice(found) ? found : null;
    return exe ? join(dirname(dirname(realpathSync(exe))), 'share', 'template', 'common') : join(tmpdir(), 'pas-de-libreoffice');
  } finally {
    if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
  }
}

/** Lettres de colonne (1 → A). */
function letters(n: number): string {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

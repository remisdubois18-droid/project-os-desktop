/**
 * Chantier L, relance 5 de la mission 2 — suite de l'écart EC-49 (revue du moment C, M2R4-L-2 a, c, d, e) : tous les
 * nœuds comptés (éléments, attributs, textes, commentaires, instructions), budget par partie et par fichier contrôlé à la
 * lecture du paquet, estimation prudente des espaces (`&#49;000`), borne du texte rendu commune aux adaptateurs.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { odtAdapter } from '../../src/backend/modules/documents/odt';
import { odfSpacesEstimate } from '../../src/core/documents/odf';
import { rawNodeCount } from '../../src/core/documents/xml';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { contentXml, writeOdt, writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { model } from '../fixtures/formats/xlsx-files';
import { scaledBound } from '../fixtures/formats/timing';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-6-'));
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
const nodes = (s: string) => rawNodeCount(Buffer.from(s, 'utf8'));
const PART = (part: string) => new RegExp(`^Ce fichier ne peut pas être analysé : la partie ${part.replace(/[./]/g, '\\$&')} contient plus de 2.000.000 nœuds XML`, 'u');

describe('décompte des nœuds sur le texte brut', () => {
  it('éléments, attributs, textes, commentaires, instructions, CDATA ; balises fermantes non comptées', () => {
    expect(nodes('<a/>')).toBe(1);
    expect(nodes('<a x="1" y=\'2\'>t</a>')).toBe(4);
    expect(nodes('<a>x<!-- c -->y<?p q?><![CDATA[z]]></a>')).toBe(6);
    expect(nodes('<a b="x>y=z"/>')).toBe(2);
    expect(nodes('a<!---->'.repeat(3))).toBe(6);
    expect(rawNodeCount(Buffer.from('<a/>'.repeat(100)), 10)).toBe(11);
  });
});

describe('M2R4-L-2 (a) : nœuds autres que les éléments comptés', () => {
  it('DOCX de commentaires et de texte (`a<!---->` répété) : refusé en français, rapidement', () => {
    const docx = writeDocx(f('commentaires.docx'), `<w:p><w:r><w:t>{{projet}}</w:t></w:r></w:p><w:p>${'a<!---->'.repeat(1_000_001)}</w:p>`);
    const [e, ms] = timed(() => errorOf(() => docxAdapter.inspect(docx)));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(PART('word/document.xml')) });
    expect(ms).toBeLessThan(scaledBound(5000));
  }, 60_000);

  it('un élément à 2 000 001 attributs : refusé', () => {
    const attrs = Array.from({ length: 2_000_001 }, (_, i) => ` a${i}="1"`).join('');
    const docx = writeDocx(f('attributs.docx'), `<w:p><w:r><w:t>{{projet}}</w:t></w:r></w:p><w:p${attrs}/>`);
    expect(errorOf(() => docxAdapter.inspect(docx))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(PART('word/document.xml')) });
  }, 60_000);
});

describe('M2R4-L-2 (c) : budget pour tout le fichier', () => {
  it('trois en-têtes de 1 500 000 nœuds chacun (chacun sous la borne d’une partie) : refusé par le total', () => {
    const base = writeDocx(f('entetes-base.docx'));
    const header = `<?xml version="1.0" encoding="UTF-8"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${'<w:p/>'.repeat(1_500_000)}</w:hdr>`;
    const docx = writeZip(f('entetes.docx'), [...zipEntries(base).map((e) => ({ name: e.name, data: e.data })), ...[1, 2, 3].map((i) => ({ name: `word/entete${i}.xml`, data: Buffer.from(header) }))]);
    expect(errorOf(() => docxAdapter.inspect(docx))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier ne peut pas être analysé : ses parties XML comptent plus de 4.000.000 nœuds au total \(atteint à la partie word\/entete3\.xml/u) });
    // Témoin : deux en-têtes (3 000 000 de nœuds au total) : lus.
    const two = writeZip(f('entetes-2.docx'), [...zipEntries(base).map((e) => ({ name: e.name, data: e.data })), ...[1, 2].map((i) => ({ name: `word/entete${i}.xml`, data: Buffer.from(header) }))]);
    expect(errorOf(() => docxAdapter.inspect(two))).toBeUndefined();
  }, 120_000);
});

describe('M2R4-L-2 (d) : borne du texte rendu, commune aux adaptateurs', () => {
  it('ODT de 19 millions d’espaces dans une ligne de liste, 100 éléments : aperçu refusé pendant le rendu ; témoin accepté', () => {
    const cell = (t: string) => `<table:table-cell><text:p>${t}</text:p></table:table-cell>`;
    // Paragraphes de 950 000 espaces (sous la borne d'un paragraphe, relance 6) : 19 000 000 de caractères par ligne.
    const spaces = '<text:s text:c="1000"/>'.repeat(950);
    const bigCell = `<table:table-cell><text:p>{{l.x}}${spaces}</text:p>${`<text:p>${spaces}</text:p>`.repeat(19)}</table:table-cell>`;
    const t = writeOdt(f('rendu.odt'), { content: contentXml(`<office:text><table:table><table:table-row>${bigCell}</table:table-row></table:table></office:text>`) });
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ x: `v${i}` }));
    const [e, ms] = timed(() => errorOf(() => odtAdapter.preview(t, model({}, { l: rows(100) }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Rendu impossible : le texte produit dépasserait 50.000.000 caractères/u) });
    expect(ms).toBeLessThan(scaledBound(5000));
    // Témoin : petit modèle, 100 éléments : rendu fait.
    const small = writeOdt(f('rendu-petit.odt'), { content: contentXml(`<office:text><table:table><table:table-row>${cell('{{l.x}}')}</table:table-row></table:table></office:text>`) });
    expect(errorOf(() => odtAdapter.preview(small, model({}, { l: rows(100) })))).toBeUndefined();
  }, 60_000);
});

describe('M2R4-L-2 (e) : estimation prudente des espaces', () => {
  it('valeur non numérique (`&#49;000`, espaces, signe) comptée pour le maximum ; valeur simple comptée telle quelle', () => {
    expect(odfSpacesEstimate('<text:s text:c="&#49;000"/>')).toBe(1000);
    expect(odfSpacesEstimate('<text:s text:c=" 5"/>')).toBe(1000);
    expect(odfSpacesEstimate('<text:s text:c="1&#48;"/>')).toBe(1000);
    expect(odfSpacesEstimate('<text:s text:c="7"/><text:s text:c="12"/>')).toBe(19);
  });

  it('ODT à `text:c="&#49;000"` : refusé par l’estimation, avant l’analyse', () => {
    const para = `<text:p>${'<text:s text:c="&#49;000"/>'.repeat(1000)}</text:p>`;
    const t = writeOdt(f('reference.odt'), { content: contentXml(`<office:text>${para.repeat(21)}</office:text>`) });
    expect(errorOf(() => odtAdapter.inspect(t))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Texte trop long : la partie content.xml') });
  });
});

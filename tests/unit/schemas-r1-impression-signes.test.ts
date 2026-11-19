/**
 * SCHEMAS relance 1 — deux mineurs du noyau :
 * - `printHtml` : un `figures` qui n'est pas un tableau est **refusé** (jamais ignoré, jamais pris pour « trop de figures ») ;
 * - l'écrivain SVG coupe les libellés **par signe** : un caractère hors du plan de base (émoji, idéogramme rare) n'est jamais
 *   coupé en deux, ni dans une ligne ni avant « … » (une moitié de caractère n'est pas du XML valide).
 */
import { describe, expect, it } from 'vitest';
import { diagramSvg, wrapLabel } from '../../src/core/diagrams';
import { printHtml, type PrintDocument } from '../../src/core/documents/print-html';
import { sampleMindmap } from '../fixtures/schemas/models';

const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const BASE: PrintDocument = { title: 'T', tables: [], footer: 'Pied' };

describe('SCHEMAS relance 1 — figures qui ne sont pas un tableau', () => {
  it.each([
    ['un objet', { model: sampleMindmap() }],
    ['un objet à longueur', { length: 1, 0: { model: sampleMindmap() } }],
    ['une chaîne', 'abc'],
    ['un nombre', 3],
    ['null', null],
  ])('refusé : %s', (_name, figures) => {
    expect(() => printHtml({ ...BASE, figures: figures as never })).toThrowError(/^Impression impossible : les figures sont une liste de modèles de schéma\./);
  });

  it('une liste vide ou absente : rien n’est écrit, comme avant', () => {
    expect(printHtml({ ...BASE, figures: [] })).toBe(printHtml(BASE));
  });
});

describe('SCHEMAS relance 1 — coupe des libellés par signe', () => {
  it('un mot fait de caractères hors du plan de base est coupé entre deux signes, jamais au milieu', () => {
    const lines = wrapLabel('😀'.repeat(30), 4, 3);
    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(LONE.test(line), line).toBe(false);
      expect(Array.from(line).length).toBeLessThanOrEqual(4);
    }
    expect(lines[0]).toBe('😀😀😀😀');
    expect(lines[2]!.endsWith('…')).toBe(true);
  });

  it('largeur comptée en signes : quatre émojis tiennent dans une ligne de quatre', () => {
    expect(wrapLabel('😀😀😀😀', 4, 1)).toEqual(['😀😀😀😀']);
    expect(wrapLabel('𝔸𝔹 𝔺𝔻', 5, 2)).toEqual(['𝔸𝔹 𝔺𝔻']);
  });

  it('le SVG d’un libellé long en émojis ne contient aucune moitié de caractère', () => {
    const model = sampleMindmap();
    const svg = diagramSvg({ ...model, nodes: model.nodes.map((n, k) => (k === 0 ? { ...n, label: `x${'😀'.repeat(149)}` } : n)) }).svg;
    expect(LONE.test(svg)).toBe(false);
  });
});

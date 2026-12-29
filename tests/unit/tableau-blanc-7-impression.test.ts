/**
 * TABLEAU-BLANC TB-7 — impression d'un tableau blanc qui porte une image (passage CH-141 sur `print-html.ts`). Un document
 * dont une figure porte une image sort avec `PRINT_CSP_IMAGES`, copie de `PRINT_CSP` où seul `img-src 'none'` devient
 * `img-src data:` ; tout autre document sort **à l'octet près** comme avant, avec `PRINT_CSP` inchangée.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { checkWhiteboard } from '../../src/core/diagrams';
import { PRINT_CSP, PRINT_CSP_IMAGES, printHtml, viewPrintDocument, type PrintDocument } from '../../src/core/documents/print-html';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { jpegImage, pngImage } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const PLAIN: PrintDocument = { title: 'Titre & <b>', subtitle: 'Projet "A"', tables: [{ heading: 'Tâches', columns: ['N°', 'Nom'], rows: [['1', 'Écrire <la> note'], ['2', '']] }, { columns: ['Vide'], rows: [] }], footer: 'Produit par Project OS le 19 novembre 2026 à 10:00', orientation: 'portrait' };
const VIEW = viewPrintDocument('Projet', 'Vue liste', ['Réf.', 'Titre'], [['A-1', 'Un'], ['A-2', 'Deux']], 'Pied');
const board = () => checkWhiteboard({ ...sampleWhiteboard(), schemaVersion: 3, images: [pngImage('i1', 40, 30, { label: 'Capture' }), jpegImage('i2')] });
const cspOf = (html: string) => /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html)![1]!;

describe('TB-7 — document sans image : à l’octet près comme avant', () => {
  // Empreintes de `schemas-t0-print-figures` (relevées avant tout ajout à `print-html.ts`) et de la tête `4a8039523`.
  // Le texte d’exemple a changé (D-512) : empreintes relevées de nouveau sur cette même tête, avec le nouveau texte.
  // Registres-4 : la feuille de style ne coupe plus les mots et la classe « n » garde une référence entière ; le reste est identique.
  it.each([
    ['document à deux tables', PLAIN, '26e8ad2a4ccfd1076b61f87ee23aa44c725ac6ecbaa702d41e65686327885b74'],
    ['vue de la méthode', VIEW, '0a62715c457a5b0d9e6ec4b21fd29103847a9ef5f37292accc8fd03c8bc1916d'],
    ['tableau blanc sans image en figure', { title: 'T', tables: [], footer: 'F', figures: [{ model: sampleWhiteboard(), heading: 'Atelier' }] } satisfies PrintDocument, '2862d19669680971ddac70f8b07170972e23a28cad1ed507a8134f7b8e54b7b4'],
  ])('%s', (_name, doc, expected) => {
    const html = printHtml(doc);
    // SD-16 : seule la hauteur au plus du dessin s'ajoute ; sans elle, l'empreinte d'avant.
    expect(sha(html.replace('max-height: 130mm; ', ''))).toBe(expected);
    expect(cspOf(html)).toBe(PRINT_CSP);
    expect(html).not.toMatch(/img-src data:/);
  });

  it('carte d’idées et procédure en figure : politique d’avant', () => {
    for (const model of [sampleMindmap(), sampleProcedure()]) expect(printHtml({ ...PLAIN, figures: [{ model }] })).toContain(`content="${PRINT_CSP}"`);
  });
});

describe('TB-7 — document dont une figure porte une image', () => {
  it('`PRINT_CSP` ne change pas ; `PRINT_CSP_IMAGES` : égalité exacte, seul `img-src` diffère', () => {
    expect(PRINT_CSP).toBe("default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src 'none'; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'");
    expect(PRINT_CSP_IMAGES).toBe("default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'");
    expect(PRINT_CSP_IMAGES).toBe(PRINT_CSP.replace("img-src 'none'", 'img-src data:'));
  });

  it('la politique `img-src data:` seule change ; le reste du document est celui du même tableau blanc sans la politique', () => {
    const doc: PrintDocument = { ...PLAIN, figures: [{ model: sampleMindmap() }, { model: board(), heading: 'Atelier' }] };
    const html = printHtml(doc);
    expect(cspOf(html)).toBe(PRINT_CSP_IMAGES);
    expect((html.match(/Content-Security-Policy/g) ?? []).length).toBe(1);
    // Remettre l'ancienne politique redonne, à l'octet, le document qu'aurait écrit `PRINT_CSP` : rien d'autre n'a changé.
    const before = html.replace(`content="${PRINT_CSP_IMAGES}"`, `content="${PRINT_CSP}"`);
    expect(before.startsWith(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PRINT_CSP}"><title>`)).toBe(true);
    expect(html.endsWith('</footer></body></html>')).toBe(true);
  });

  it('les seules images sont les `<image>` de la figure, en `data:` ; aucune `<img>`, aucune adresse', () => {
    const model = board();
    const html = printHtml({ ...PLAIN, figures: [{ model, heading: 'Atelier' }] });
    expect(html).not.toMatch(/<img[\s>]|<link|<iframe|<object|<embed|<script|url\(/i);
    const images = html.match(/<image [^>]*>/g) ?? [];
    expect(images).toHaveLength(2);
    for (const tag of images) expect(tag).toMatch(/^<image x="[\d.-]+" y="[\d.-]+" width="[\d.]+" height="[\d.]+" preserveAspectRatio="none" href="data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}"\/>$/);
    // Chaque `<image>` est dans le SVG de la figure.
    const svgStart = html.indexOf('<svg ');
    const svgEnd = html.indexOf('</svg>');
    for (const tag of images) {
      expect(html.indexOf(tag)).toBeGreaterThan(svgStart);
      expect(html.indexOf(tag)).toBeLessThan(svgEnd);
    }
    expect((html.match(/href=/g) ?? []).length).toBe(2);
    expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg")/);
    // Le plan suit la figure et dit les images, sans leurs octets.
    const plan = html.slice(svgEnd);
    expect(plan).toContain('Image : Capture');
    expect(plan).toContain('Image sans description');
    expect(plan).not.toContain(model.images![0]!.data.slice(0, 24));
  });

  it('un modèle à image non valide est refusé : rien n’est imprimé', () => {
    const bad = { ...sampleWhiteboard(), schemaVersion: 3, images: [{ ...pngImage('i1'), src: 'https://exemple.invalid/x.png' }] };
    expect(() => printHtml({ ...PLAIN, figures: [{ model: bad as never }] })).toThrowError(/Image : champ inconnu « src »/);
    expect(() => printHtml({ ...PLAIN, figures: [{ model: { ...sampleWhiteboard(), images: [pngImage('i1')] } as never }] })).toThrowError(/s’écrit en version 3/);
  });
});

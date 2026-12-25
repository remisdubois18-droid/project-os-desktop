/**
 * HTML imprimable des exports (décision Q-23, LIV-20261006-1450-L ; `core/documents/print-html.ts`) : document autonome,
 * texte échappé, politique de contenu en tête, aucune ressource ni script, bornes ; vue et planning (lecture de R).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { planningPrintDocument, PRINT_CSP, PRINT_HTML_LIMITS, printHtml, viewPrintDocument } from '../../src/core/documents/print-html';
import { planningFromMpx } from '../../src/core/formats/mspdi-writer';
import { parseMpx } from '../../src/core/imports/mpx';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { CORPUS_DIR } from '../fixtures/formats/corpus';

const HOSTILE = ['<script>alert(1)</script>', '</td><img src="http://exemple.invalid/x.png" onerror="alert(1)">', '"><link rel="stylesheet" href="file:///etc/passwd">', 'a & b < c > d'];

function errorOf(fn: () => unknown): (Error & { code?: string }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

describe('document imprimable autonome', () => {
  it('texte échappé partout (titre, en-têtes, cellules, pied) ; aucune balise active ni adresse extérieure ; politique de contenu en tête', () => {
    const html = printHtml({ title: HOSTILE[0]!, subtitle: HOSTILE[2], tables: [{ heading: HOSTILE[1], columns: HOSTILE, rows: [HOSTILE, HOSTILE] }], footer: HOSTILE[3]! });
    expect(html.startsWith('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"')).toBe(true);
    expect(html).toContain(`content="${PRINT_CSP.replace(/"/g, '&quot;')}"`);
    // Seules les balises du gabarit existent (le texte hostile n'en crée aucune) ; aucune balise ne porte d'adresse ni de
    // gestionnaire d'évènement ; la feuille de style ne charge rien.
    const tags = new Set([...html.matchAll(/<\/?([a-zA-Z][\w-]*)/g)].map((m) => m[1]!.toLowerCase()));
    expect([...tags].sort()).toEqual(['body', 'footer', 'h1', 'h2', 'head', 'html', 'meta', 'p', 'style', 'table', 'tbody', 'td', 'th', 'thead', 'title', 'tr']);
    expect(html).not.toMatch(/<[^>]*\s(?:src|href|on\w+)=/i);
    const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
    expect(css).not.toMatch(/url\(|@import/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('a &amp; b &lt; c &gt; d');
    expect(PRINT_CSP).toMatch(/default-src 'none'/);
    expect(PRINT_CSP).toMatch(/script-src 'none'/);
  });

  it('table vide : « Aucune ligne. » ; cellules manquantes vides ; en-tête répété à chaque page (thead)', () => {
    const html = printHtml({ title: 'T', tables: [{ heading: 'Vide', columns: ['A'], rows: [] }, { columns: ['A', 'B'], rows: [['1']] }], footer: 'f' });
    expect(html).toContain('<h2>Vide</h2><p class="empty">Aucune ligne.</p>');
    expect(html).toContain('<tr><td>1</td><td></td></tr>');
    expect(html).toContain('thead { display: table-header-group; }');
  });

  it('bornes : trop de cellules, cellule trop longue : refus expliqué (VALIDATION)', () => {
    // Lignes (MC87-B-3) : 20 000 acceptées, 20 001 refusées avant tout appel au port, nombre et borne cités.
    const row = ['x'];
    expect(errorOf(() => printHtml({ title: 'T', tables: [{ columns: ['A'], rows: Array.from({ length: PRINT_HTML_LIMITS.maxRows }, () => row) }], footer: '' }))).toBeUndefined();
    expect(errorOf(() => printHtml({ title: 'T', tables: [{ columns: ['A'], rows: Array.from({ length: PRINT_HTML_LIMITS.maxRows }, () => row) }, { columns: ['A'], rows: [row] }], footer: '' }))).toMatchObject({
      code: 'VALIDATION',
      message: 'Impression impossible : 20 001 lignes, au-delà de 20 000 lignes par impression. Réduisez le contenu (recherche, filtre), puis recommencez.'.replace(/ (?=\d{3}\b)/g, '\u202f'),
    });
    // Cellules : 1 000 lignes de 200 colonnes (sous la borne des lignes) refusées.
    const wide = Array.from({ length: 200 }, () => 'x');
    expect(errorOf(() => printHtml({ title: 'T', tables: [{ columns: wide, rows: Array.from({ length: 1_000 }, () => wide) }], footer: '' }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('cellules') });
    expect(errorOf(() => printHtml({ title: 'T', tables: [{ columns: ['A'], rows: [['x'.repeat(PRINT_HTML_LIMITS.maxCellChars + 1)]] }], footer: '' }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('une cellule dépasse') });
    expect(errorOf(() => printHtml({ title: 'T', tables: [{ columns: ['A'], rows: [['x'.repeat(PRINT_HTML_LIMITS.maxCellChars)]] }], footer: '' }))).toBeUndefined();
    // Taille totale : contrôlée pendant la construction (MC86-L-2) : refus nommé, jamais une `RangeError`.
    const big = 'x'.repeat(PRINT_HTML_LIMITS.maxCellChars);
    // 16 400 lignes de 32 767 caractères (537 Mo) : un contrôle fait seulement à la fin lèverait une `RangeError` ou
    // mettrait des secondes ; contrôlé pendant la construction, le refus est nommé et rapide (MC88-L-2).
    const message = 'Impression impossible : le document dépasse 20 Mio. Réduisez le contenu, puis recommencez.';
    let started = Date.now();
    expect(errorOf(() => printHtml({ title: 'T', tables: [{ columns: ['A'], rows: Array.from({ length: 16_400 }, () => [big]) }], footer: '' }))).toMatchObject({ code: 'VALIDATION', message });
    expect(Date.now() - started).toBeLessThan(2_000);
    // Table large : une seule ligne de 16 400 colonnes (32 800 cellules, sous la borne des cellules) : refus nommé, cellule
    // par cellule (MC88-L-1), jamais une ligne entière assemblée d'un coup.
    const wideRow = Array.from({ length: 16_400 }, () => big);
    started = Date.now();
    expect(errorOf(() => printHtml({ title: 'T', tables: [{ columns: wideRow.map(() => 'C'), rows: [wideRow] }], footer: '' }))).toMatchObject({ code: 'VALIDATION', message });
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('orientation en liste blanche à l’exécution (MC86-L-4) : une valeur hors type n’entre pas dans la feuille', () => {
    const html = printHtml({ title: 'T', tables: [], footer: '', orientation: 'portrait; } body { background: red' as unknown as 'portrait' });
    expect(html).toContain('@page { size: A4 landscape;');
    expect(html).not.toContain('background: red');
    expect(printHtml({ title: 'T', tables: [], footer: '', orientation: 'portrait' })).toContain('@page { size: A4 portrait;');
  });
});

/* registres-4 : le rendu lui-même est mesuré par Chromium (`tests/integration/documents-print-pdf-chromium.test.ts`). */
describe('tableaux à la largeur de la page', () => {
  const html = (columns: string[], rows: string[][], skip?: number[]) => printHtml({ title: 'T', footer: '', tables: [{ columns, rows, ...(skip ? { skip } : {}) }] });

  it('un montant, une date et une référence sont insécables ; seul un très long mot reçoit des points de coupure, sans perdre un caractère', () => {
    const out = html(['Réf.', 'Montant', 'Objet'], [['RQ-1', '12\u00a0000,00 €', `Prestation ${'é'.repeat(60)}${'\u{1F600}'.repeat(20)}`]]);
    expect(out).not.toMatch(/t[hd] \{[^}]*anywhere/);
    expect(out).toContain('<td class="n">RQ-1</td><td class="n">12\u00a0000,00 €</td><td>Prestation é');
    expect(out).toContain('<wbr>');
    expect(out.replaceAll('<wbr>', '')).toContain(`<td>Prestation ${'é'.repeat(60)}${'\u{1F600}'.repeat(20)}</td>`);
    expect(html(['Objet'], [['Responsabilités partagées']])).toContain('<table><thead><tr><th>Objet</th></tr></thead><tbody><tr><td>Responsabilités partagées</td></tr>');
  });

  it('un tableau de seize colonnes est réduit avant que ses mots ne soient coupés ; les tableaux voisins gardent leur taille', () => {
    const columns = Array.from({ length: 16 }, () => 'Montant');
    const out = printHtml({ title: 'T', footer: '', tables: [{ columns, rows: [columns.map(() => '12\u00a0000,00 €')] }, { columns: ['A'], rows: [['1']] }] });
    expect(out).toMatch(/<table class="fit" style="font-size: [6-9](\.5)?pt;">/);
    expect(out).toContain('<table><thead><tr><th>A</th>');
    expect(out).not.toContain('<wbr>');
  });

  it('colonnes à passer : absentes de l’impression', () => {
    expect(html(['A', 'B', 'C'], [['1', '—', '3']], [1])).toContain('<tr><th>A</th><th>C</th></tr></thead><tbody><tr><td>1</td><td>3</td></tr>');
  });
});

describe('exports préparés', () => {
  it('vue : titre de la vue, projet en sous-titre, en-têtes et cellules de la table', () => {
    const html = printHtml(viewPrintDocument('Refonte intranet', 'Actions', ['Titre', 'État'], [['Recenser les besoins', 'À faire']], 'Produit par Project OS'));
    expect(html).toContain('<h1>Actions</h1><p class="sub">Refonte intranet</p>');
    expect(html).toContain('<th>Titre</th><th>État</th>');
    expect(html).toContain('<td>Recenser les besoins</td><td>À faire</td>');
  });

  it('planning XML de projet et MPX du corpus (lecture de R) : tâches, dates, ressources', () => {
    const xml = planningPrintDocument(parseMspdi(readFileSync(join(CORPUS_DIR, 'pieces', 'planning-projet.xml'), 'utf8')), 'pied');
    const mpx = planningPrintDocument(planningFromMpx(parseMpx(readFileSync(join(CORPUS_DIR, 'pieces', 'planning.mpx'), 'latin1'))), 'pied');
    for (const doc of [xml, mpx]) {
      expect(doc.title).toBe('Refonte intranet');
      expect(doc.tables[0]!.rows.map((r) => [r[1], r[2]])).toEqual([
        ['Étude préalable', '2026-10-16'],
        ['Recette', '2026-11-02'],
      ]);
      expect(doc.tables[0]!.rows[0]![6]).toBe('Camille Martin');
      expect(doc.tables[1]!.rows.map((r) => r[0])).toEqual(['Camille Martin']);
      expect(printHtml(doc)).toContain('<h2>Tâches</h2>');
    }
  });
});

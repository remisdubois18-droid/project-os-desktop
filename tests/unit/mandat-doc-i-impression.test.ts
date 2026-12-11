/**
 * D-288, tranche Doc-I (L2.3-k) — impression d'un livrable rédigé avec son en-tête et son pied de page, répétés sur chaque page
 * (boîtes de marge `@page` de la feuille d'impression) ; numéro de page et nombre de pages par les compteurs CSS ; texte échappé en
 * chaîne CSS (aucune sortie de la feuille de style possible) ; document sans en-tête : inchangé à l'octet.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { nativePrintDocument, printHtml, type PrintDocument } from '../../src/core/documents/print-html';

const BLOCKS: NativeBlock[] = [
  { kind: 'title', text: 'Note de suivi', links: [] },
  { kind: 'text', text: 'Un paragraphe.', links: [], spans: [{ kind: 'text', text: 'Un paragraphe.' }] },
];
const HEADER = [[{ kind: 'text' as const, text: 'Portail agents — Réf. POR-12' }]];
const FOOTER = [[{ kind: 'text' as const, text: 'Version 3 — Page ' }, { kind: 'page' as const }, { kind: 'text' as const, text: ' sur ' }, { kind: 'pages' as const }]];

/** Bloc `@page` des boîtes de marge (en-tête et pied répétés). */
const pageRules = (html: string) => html.match(/@page \{ margin-top[^]*?\}\s*\}/)?.[0] ?? '';

describe('PDF natif : en-tête et pied de page sur chaque page', () => {
  it('nativePrintDocument porte l’en-tête et le pied ; sans eux, document inchangé', () => {
    const doc = nativePrintDocument('Note', BLOCKS, 'Produit par Project OS', { header: HEADER, footer: FOOTER });
    expect(doc.running).toEqual({ header: HEADER, footer: FOOTER });
    const plain = nativePrintDocument('Note', BLOCKS, 'Produit par Project OS');
    expect('running' in plain).toBe(false);
    expect(printHtml(plain)).toBe(printHtml({ ...plain, running: {} }));
    expect(printHtml(plain)).not.toContain('@top-center');
  });

  it('boîtes de marge : en-tête en haut, pied en bas, compteurs de page', () => {
    const html = printHtml(nativePrintDocument('Note', BLOCKS, 'Produit par Project OS', { header: HEADER, footer: FOOTER }));
    const rules = pageRules(html);
    expect(rules).toContain('@top-center');
    expect(rules).toContain('@bottom-center');
    expect(rules).toMatch(/@bottom-center \{ content: .*counter\(page\).*counter\(pages\)/);
    // Le texte est écrit en chaîne CSS échappée : lettres et chiffres en clair, le reste en séquences hexadécimales.
    expect(rules).toContain('Portail agents ');
    expect(rules).toContain('"Portail agents — Réf. POR-12"');
    // Le corps reste imprimé, la mention de production aussi.
    expect(html).toContain('<p style="margin: 0 0 2mm; white-space: pre-wrap;">Un paragraphe.</p>');
    expect(html).toContain('<footer>Produit par Project OS</footer>');
  });

  it('plusieurs lignes : saut de ligne CSS ; tabulation en espaces', () => {
    const html = printHtml(nativePrintDocument('Note', BLOCKS, 'f', { header: [[{ kind: 'text', text: 'Ligne 1\tA' }], [{ kind: 'text', text: 'Ligne 2' }]] }));
    const rules = pageRules(html);
    expect(rules).toContain('"Ligne 1    A" "\\A " "Ligne 2"');
    expect(rules).not.toContain('@bottom-center');
  });

  it('aucune sortie de la feuille de style : guillemets, barre oblique inverse, accolades, balise fermante échappés', () => {
    const evil = '"; } body { display: none } </style><script>alert(1)</script> \\';
    const html = printHtml(nativePrintDocument('Note', BLOCKS, 'f', { header: [[{ kind: 'text', text: evil }]] }));
    expect(html).not.toContain('</style><script>');
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    const rules = pageRules(html);
    // Guillemet, barre oblique inverse et chevrons échappés en séquences hexadécimales : la chaîne ne se ferme jamais avant sa fin.
    expect(rules).toContain('\\22 ; } body { display: none } \\3c /style\\3e \\3c script\\3e alert(1)\\3c /script\\3e  \\5c "');
  });

  it('bornes et forme vérifiées à l’impression : pièce inconnue refusée, ligne trop longue refusée', () => {
    const base: PrintDocument = nativePrintDocument('Note', BLOCKS, 'f');
    expect(() => printHtml({ ...base, running: { header: [[{ kind: 'script', text: 'x' } as never]] } })).toThrow(/en-tête ou pied de page/);
    expect(() => printHtml({ ...base, running: { header: 'x' as never } })).toThrow(/en-tête ou pied de page/);
    expect(() => printHtml({ ...base, running: { footer: [[{ kind: 'text', text: 'x'.repeat(2000) }]] } })).toThrow(/en-tête ou pied de page/);
  });
});

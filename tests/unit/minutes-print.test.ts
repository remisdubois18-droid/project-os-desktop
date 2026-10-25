/** SCR-A5 (UC-32) : document imprimable d'une version publiée du compte rendu. */
import { describe, expect, it } from 'vitest';
import { printHtml } from '../../src/core/documents/print-html';
import { minutesPrintDocument } from '../../src/core/meetings/minutes-print';

const version = { version: 2, publishedAt: '2026-10-25T09:30:00.000Z', publishedBy: 'Alex', reason: 'Date corrigée' };
const sections = [
  { key: 'notes', kind: 'notes' as const, title: 'Notes', body: 'Première ligne\n\nSeconde <b>ligne</b> & "fin"' },
  { key: 'vide', kind: 'notes' as const, title: 'Vide', body: '  ' },
];

describe('minutesPrintDocument', () => {
  it('rend titre, version, date, auteur et une table par section', () => {
    const doc = minutesPrintDocument('R-1 — Revue', version, sections);
    expect(doc.title).toBe('Compte rendu — R-1 — Revue');
    expect(doc.subtitle).toBe('version 2, publiée le 25/10/2026 par Alex — correction : Date corrigée');
    expect(doc.tables.map((t) => t.heading)).toEqual(['Notes', 'Vide']);
    expect(doc.tables[0]!.rows).toEqual([['Première ligne'], ['Seconde <b>ligne</b> & "fin"']]);
    expect(doc.tables[1]!.rows).toEqual([['Aucun élément.']]);
  });

  it('échappe tout texte dans le HTML autonome', () => {
    const html = printHtml(minutesPrintDocument('R-1 <x>', { ...version, reason: null }, sections));
    expect(html).not.toContain('<b>ligne</b>');
    expect(html).toContain('Seconde &lt;b&gt;ligne&lt;/b&gt; &amp; &quot;fin&quot;');
    expect(html).toContain('R-1 &lt;x&gt;');
    expect(html).toContain('Content-Security-Policy');
    expect(html).not.toContain('correction');
  });
});

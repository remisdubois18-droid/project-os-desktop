/** SCR-A5 (UC-32) : document imprimable d'une version publiée du compte rendu. */
import { describe, expect, it } from 'vitest';
import { printHtml } from '../../src/core/documents/print-html';
import { minutesPdfDocument, minutesPrintDocument } from '../../src/core/meetings/minutes-print';

const version = { version: 2, publishedAt: '2026-10-25T09:30:00.000Z', publishedBy: 'Alex', reason: 'Date corrigée' };
const head = { title: 'R-1 — Revue', project: 'Refonte', date: '2026-10-17', hours: '14 h 00 – 15 h 30' };
const sections = [
  { key: 'notes', kind: 'free' as const, title: 'Notes', body: 'Première ligne\n\nSeconde <b>ligne</b> & "fin"' },
  { key: 'vide', kind: 'free' as const, title: 'Vide', body: '  ' },
];

describe('minutesPrintDocument', () => {
  it('rend titre, projet, jour et heures de la réunion, version, date, auteur et une table par section', () => {
    const doc = minutesPrintDocument(head, version, sections);
    expect(doc.title).toBe('Compte rendu — R-1 — Revue');
    expect(doc.subtitle).toBe('Projet « Refonte », réunion du 17/10/2026, 14 h 00 – 15 h 30 — version 2, publiée le 25/10/2026 par Alex — correction : Date corrigée');
    expect(doc.tables.map((t) => t.heading)).toEqual(['Notes', 'Vide']);
    expect(doc.tables[0]!.rows).toEqual([['Première ligne'], ['Seconde <b>ligne</b> & "fin"']]);
    expect(doc.tables[1]!.rows).toEqual([['Aucun élément.']]);
  });

  it('réunion sans heures ou sans date : rien n’est inventé', () => {
    const start = (more: object) => minutesPrintDocument({ ...head, ...more }, version, sections).subtitle!.split(' — ')[0];
    expect(start({ hours: null })).toBe('Projet « Refonte », réunion du 17/10/2026');
    expect(start({ date: null })).toBe('Projet « Refonte »');
  });

  it('échappe tout texte dans le HTML autonome', () => {
    const html = printHtml(minutesPrintDocument({ ...head, title: 'R-1 <x>', project: 'P <y>' }, { ...version, reason: null }, sections));
    expect(html).not.toContain('<b>ligne</b>');
    expect(html).toContain('Seconde &lt;b&gt;ligne&lt;/b&gt; &amp; &quot;fin&quot;');
    expect(html).toContain('R-1 &lt;x&gt;');
    expect(html).toContain('P &lt;y&gt;');
    expect(html).toContain('Content-Security-Policy');
    expect(html).not.toContain('correction');
  });
});

describe('minutesPdfDocument (D-1405)', () => {
  it('texte courant et listes, sans tableau, avec le numéro de page au pied', () => {
    const doc = minutesPdfDocument(head, version, [{ key: 'd', kind: 'items' as const, title: 'Décisions', body: '- D-1 Retenir la solution A\n• Suite\nTexte -5 degrés' }, ...sections]);
    expect(doc.title).toBe('Compte rendu — R-1 — Revue');
    expect(doc.tables).toEqual([]);
    expect(doc.body!.map((b) => (b.kind === 'heading' ? `# ${b.text}` : b.kind === 'item' || b.kind === 'paragraph' ? `${b.kind === 'item' ? '* ' : ''}${b.spans[0]!.text}` : b.kind))).toEqual([
      '# Décisions',
      '* D-1 Retenir la solution A',
      '* Suite',
      'Texte -5 degrés',
      '# Notes',
      'Première ligne',
      'Seconde <b>ligne</b> & "fin"',
      '# Vide',
      'Aucun élément.',
    ]);
    const html = printHtml(doc);
    expect(html).toContain('counter(page)');
    expect(html).not.toContain('<table');
    expect(html).not.toContain('<b>ligne</b>');
    // La charte écrit déjà son pied de page : pas un second numéro.
    expect(printHtml(minutesPdfDocument(head, version, sections, false))).not.toContain('counter(page)');
  });
});

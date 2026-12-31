/** SCR-A6 (UC-32) : paquet Word d'une version publiée du compte rendu. */
import { describe, expect, it } from 'vitest';
import { minutesDocumentXml, minutesDocxParts } from '../../src/core/meetings/minutes-docx';
import { parseXml } from '../../src/core/documents/xml';

const version = { version: 2, publishedAt: '2026-10-25T09:30:00.000Z', publishedBy: 'Alex', reason: 'Date corrigée' };
const head = { title: 'R-1 — Revue', project: 'Refonte', date: '2026-10-17', hours: '14 h 00 – 15 h 30' };
const sections = [
  { key: 'notes', kind: 'free' as const, title: 'Notes', body: 'Première ligne\n\nSeconde <b>ligne</b> & "fin"' },
  { key: 'actions', kind: 'items' as const, title: 'Actions', body: '- A-1 Écrire — état : Ouvert\n- A-2 Relire' },
  { key: 'vide', kind: 'items' as const, title: 'Vide', body: ' ' },
];

describe('minutesDocxParts', () => {
  const xml = minutesDocumentXml(head, version, sections);

  it('produit un corps XML bien formé avec titre, version, date et sections dans l’ordre', () => {
    expect(() => parseXml(xml)).not.toThrow();
    const order = ['Compte rendu — R-1 — Revue', 'Projet « Refonte », réunion du 17/10/2026, 14 h 00 – 15 h 30', 'version 2, publiée le 25/10/2026 par Alex', 'Notes', 'Première ligne', 'Actions', 'A-1 Écrire', 'Vide', 'Aucun élément.'].map((t) => xml.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('échappe le texte et met les sections items en tableau, sans tiret de liste', () => {
    expect(xml).not.toContain('<b>ligne</b>');
    expect(xml).toContain('Seconde &lt;b&gt;ligne&lt;/b&gt; &amp; &quot;fin&quot;');
    expect(xml.match(/<w:tbl>/g)).toHaveLength(1);
    expect(xml).toContain('>A-2 Relire<');
  });

  it('fournit types de contenu, relations et corps, sans métadonnée', () => {
    expect(minutesDocxParts(head, version, sections).map((p) => p.name)).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/settings.xml', 'word/styles.xml']);
  });
});

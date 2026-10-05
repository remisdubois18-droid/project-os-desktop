/**
 * Chantier U — Aide › État de vérification (R-50 Q4 ; REP-20261005-1630-U, U-14) : l'onglet affiche l'annexe du guide
 * de S (`docs/guide/etats.md`) telle quelle. L'essai relit le fichier par son propre import du texte brut, analysé
 * sans le lecteur de la page, et échoue si une ligne d'un tableau affiché (état, mention, chapitre…) ou une phrase
 * diffère du fichier.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import etatsFile from '../../docs/guide/etats.md?raw';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';

const source = etatsFile.replace(/\r\n/g, '\n');

/** Texte d'une cellule ou d'une phrase du Markdown, sans marques (gras, code, liens). */
const plain = (md: string) =>
  md
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();

const decode = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();

/** Lignes des tableaux du fichier (en-têtes et séparateurs exclus). */
function fileRows(): string[][] {
  const lines = source.split('\n');
  const rows: string[][] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]!.trim().startsWith('|')) continue;
    i += 2; // en-tête et séparateur
    while (i < lines.length && lines[i]!.trim().startsWith('|')) {
      rows.push(lines[i]!.trim().replace(/^\||\|$/g, '').split('|').map(plain));
      i++;
    }
  }
  return rows;
}

function shownRows(html: string): string[][] {
  const body = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map((m) => m[1]!).join('');
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<td>([\s\S]*?)<\/td>/g)].map((c) => decode(c[1]!)));
}

describe('Aide › État de vérification', () => {
  const html = renderToStaticMarkup(createElement(HelpPage, { initialPanel: 'etats' }));

  it('affiche chaque ligne des tableaux de etats.md, à l’identique', () => {
    const expected = fileRows();
    expect(expected.length).toBeGreaterThan(40);
    expect(shownRows(html)).toEqual(expected);
  });

  it('affiche les phrases de l’annexe, dont la mention Windows valable pour toutes les lignes', () => {
    const text = decode(html.replace(/<\/(p|li|h\d|td|th)>/g, ' ')).replace(/\s+/g, ' ');
    expect(text).toContain('« Windows non vérifié » vaut pour toutes les lignes');
    const sentences = source
      .split(/\n\s*\n/)
      .filter((b: string) => !b.trim().startsWith('|') && !b.trim().startsWith('#'))
      .map((b: string) => plain(b.replace(/^\s*(\d+\.|[-*])\s+/gm, '').replace(/\s+/g, ' ')));
    for (const s of sentences) expect(text).toContain(s);
  });

  it('ne dit plus que l’état est indisponible', () => {
    expect(html).not.toContain('pas encore disponible');
  });
});

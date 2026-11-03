/**
 * T9c — phrases de l'impression en colonnes : chacune exacte, aucun mot interdit, aucune date relative, pluriels par `plural` (jamais « (s) »).
 * Les promesses sont comparées au comportement par `t9-impression-api` et l'e2e `t9-imprimer-colonnes` (leçon 8).
 */
import { describe, expect, it } from 'vitest';
import * as messages from '../../src/renderer/features/projects/views/kanban-print-messages';

const FORBIDDEN = /workflow|objet|trait\b|Studio|dérogation|identifiant|module|\(s\)|aujourd|demain|bientôt/i;
const texts = (): string[] => Object.values(messages).flatMap((v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? [...v] : []));

describe('phrases exactes', () => {
  it('entrée, titre, promesses', () => {
    expect(messages.PRINT_ENTRY).toBe('Imprimer en colonnes…');
    expect(messages.PRINT_TITLE).toBe('Imprimer en colonnes');
    expect(messages.PRINT_PROMISES).toEqual(['Les cartes masquées par le filtre ne sont pas imprimées.', 'Les cartes archivées ne sont pas imprimées.', 'Les colonnes repliées sont imprimées.']);
    expect(messages.PRINT_NO_CARD).toBe('Aucune carte à imprimer.');
    expect(messages.PRINT_INTRO).toBe('Le tableau est imprimé dans un PDF en paysage : une colonne du tableau par colonne de la page, 5 colonnes au plus par tableau imprimé. Chaque carte porte son numéro, son titre et son échéance.');
  });
  it('phrases construites : pluriels et résultat', () => {
    expect(messages.printHeadline(1, 1)).toBe('Seront imprimées : 1 carte dans 1 colonne.');
    expect(messages.printHeadline(12, 4)).toBe('Seront imprimées : 12 cartes dans 4 colonnes.');
    expect(messages.printDone({ cards: 3, columns: 2, tables: 1, replaced: false, path: '/x/y.pdf' })).toBe('Le PDF est écrit : /x/y.pdf — 3 cartes dans 2 colonnes, 1 tableau imprimé.');
    expect(messages.printDone({ cards: 8, columns: 7, tables: 2, replaced: true, path: '/x/y.pdf' })).toContain('2 tableaux imprimés ; fichier existant remplacé.');
  });
  it('aucun mot interdit, aucune forme d’UUID', () => {
    for (const s of [...texts(), messages.printHidden(3), messages.printTooBig(31, 5), messages.printTooBig(3, 3000), messages.printTooBig(3, 600)]) {
      expect(s, s).not.toMatch(FORBIDDEN);
      expect(s, s).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    }
  });
});

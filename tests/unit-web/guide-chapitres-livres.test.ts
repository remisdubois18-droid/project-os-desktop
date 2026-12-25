/**
 * Aide › « Guide complet » : la liste des chapitres est celle des fichiers livrés (`docs/guide/NN-*.md`), puis le lexique. L'Aide
 * les range par thème : l'essai refuse un chapitre oublié ou montré deux fois, pas l'ordre des thèmes.
 */
import { describe, expect, it } from 'vitest';
import { GUIDE_CHAPTERS } from '../../src/renderer/features/help/guide-help';

const FILES = import.meta.glob('../../docs/guide/[0-9][0-9]-*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('chapitres du guide dans l’Aide', () => {
  it('chaque fichier livré y est une seule fois, puis le lexique', () => {
    const titles = Object.keys(FILES).sort().map((path) => /^#\s+(.+)$/m.exec(FILES[path]!)![1]!.trim());
    expect(titles.length).toBeGreaterThanOrEqual(18);
    const shown = GUIDE_CHAPTERS.map((c) => c.title);
    for (const title of titles) expect(shown.filter((t) => t === title), title).toHaveLength(1);
    expect(shown.filter((t) => t.startsWith('Lexique'))).toHaveLength(1);
  });

  it('chaque chapitre a un titre et un texte', () => {
    for (const c of GUIDE_CHAPTERS) {
      expect(c.title).not.toBe('Chapitre');
      expect(c.text.trim().length, c.title).toBeGreaterThan(100);
    }
  });
});

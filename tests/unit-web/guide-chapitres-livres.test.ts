/**
 * Aide › « Guide complet » : la liste des chapitres est celle des fichiers livrés (`docs/guide/NN-*.md`), puis le lexique. Un chapitre
 * ajouté au dossier paraît sans toucher à l'écran (remarque du guide, « Sujets transverses »).
 */
import { describe, expect, it } from 'vitest';
import { GUIDE_CHAPTERS } from '../../src/renderer/features/help/guide-help';

const FILES = import.meta.glob('../../docs/guide/[0-9][0-9]-*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('chapitres du guide dans l’Aide', () => {
  it('un par fichier livré, dans l’ordre de leur numéro, puis le lexique', () => {
    const titles = Object.keys(FILES).sort().map((path) => /^#\s+(.+)$/m.exec(FILES[path]!)![1]!.trim());
    expect(titles.length).toBeGreaterThanOrEqual(18);
    expect(GUIDE_CHAPTERS.map((c) => c.title)).toEqual([...titles, expect.stringMatching(/^Lexique/)]);
  });

  it('chaque chapitre a un titre et un texte', () => {
    for (const c of GUIDE_CHAPTERS) {
      expect(c.title).not.toBe('Chapitre');
      expect(c.text.trim().length, c.title).toBeGreaterThan(100);
    }
  });
});

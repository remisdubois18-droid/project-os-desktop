/**
 * AUD-8 — mots du domaine « coque et interface commune » : aucun « (s) » collé à un mot dans les textes visibles
 * (accord par `plural`, guide `docs/ergonomie/TON.md`). Preuve : lecture du source, commentaires exclus.
 */
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob(
  [
    '../../src/renderer/shell/**/*.{ts,tsx}',
    '../../src/renderer/components/**/*.{ts,tsx}',
    '../../src/renderer/api/**/*.{ts,tsx}',
    '../../src/renderer/features/studio/ElementPack*.tsx',
    '../../src/renderer/App.tsx',
    '../../src/core/ui/**/*.ts',
    '../../src/core/journal/**/*.ts',
    '../../src/backend/modules/ui/**/*.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

/** Source sans commentaires de ligne ni de bloc (approximation suffisante pour un relevé de mots). */
function sansCommentaires(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('AUD-8 — accords des textes visibles', () => {
  it('aucun « (s) » collé à un mot dans le domaine', () => {
    const trouves: string[] = [];
    for (const [chemin, source] of Object.entries(SOURCES)) {
      sansCommentaires(source)
        .split('\n')
        .forEach((ligne, i) => {
          if (/(\}|>|['"`])[^<>'"`{}]*\s\p{Ll}{4,}\((s|e|es)\)[\s.,;:)<'’"`]/u.test(ligne)) trouves.push(`${chemin.replace('../../', '')}:${i + 1}`);
        });
    }
    expect(trouves).toEqual([]);
  });
});

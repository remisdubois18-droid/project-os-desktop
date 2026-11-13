/**
 * V2-6 — « (s) » : le Journal (écran et libellés) et « Mon travail » n’écrivent aucun pluriel entre parenthèses
 * (dossiers que l’essai d’AUD-8 ne parcourait pas). Preuve : lecture du source, commentaires exclus.
 */
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob(
  ['../../src/renderer/features/history/**/*.{ts,tsx}', '../../src/renderer/features/my-work/**/*.{ts,tsx}', '../../src/core/journal/**/*.ts'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

function sansCommentaires(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('V2-6 — accords du Journal et de Mon travail', () => {
  it('aucun « (s) » collé à un mot', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(3);
    const trouves: string[] = [];
    for (const [chemin, source] of Object.entries(SOURCES)) {
      sansCommentaires(source).split('\n').forEach((ligne, i) => {
        if (/(\}|>|['"`])[^<>'"`{}]*\s\p{Ll}{4,}\((s|e|es)\)[\s.,;:)<'’"`]/u.test(ligne)) trouves.push(`${chemin.replace('../../', '')}:${i + 1}`);
      });
    }
    expect(trouves).toEqual([]);
  });
});

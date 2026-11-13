/**
 * AUD-1 : mots à l’écran du Studio. La garde de SM-27 ne lit pas un « (s) » collé à une expression JSX
 * (`{n} problème(s)`) et tolère « alerte(s) » : ce balayage lit le source brut des écrans du Studio.
 */
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../../src/renderer/features/studio/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('AUD-1 : mots des écrans du Studio', () => {
  it('aucun « (s) » dans un texte affiché des écrans du Studio', () => {
    const trouves: string[] = [];
    for (const [f, src] of Object.entries(SOURCES))
      src.split('\n').forEach((line, i) => {
        const l = line.trim();
        if (l.startsWith('//') || l.startsWith('*') || l.startsWith('/*')) return;
        if (/[a-zéèêàù]\(s\)/.test(l) && /['"`>}]\s*[^'"`<]*[a-zéèêàù]\(s\)/.test(l) && !/=>\s*[a-z]|\(s\)\s*=>/.test(l)) trouves.push(`${f}:${i + 1} : ${l.slice(0, 100)}`);
      });
    expect(trouves).toEqual([]);
  });
});

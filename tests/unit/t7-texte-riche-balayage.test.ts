/** T7c, étape 12 — balayage : aucun HTML injecté dans les fichiers neufs de T7c ni dans la fiche d'une carte. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const FILES = [
  'src/core/domain/rich-text.ts',
  'src/renderer/features/projects/RichText.tsx',
  'src/renderer/features/projects/DescriptionField.tsx',
  'src/renderer/features/projects/rich-text-text.ts',
  'src/renderer/features/projects/ItemEditor.tsx',
];

describe('T7c : aucun HTML écrit à partir du texte', () => {
  for (const f of FILES) {
    it(f, () => {
      expect(existsSync(f)).toBe(true);
      expect(readFileSync(f, 'utf8')).not.toMatch(/dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|outerHTML|document\.write|<a\s|<img\s|createElement\(\s*['"](a|img|script)['"]/);
    });
  }
  it('le noyau n’importe rien hors du noyau', () => {
    const src = readFileSync('src/core/domain/rich-text.ts', 'utf8');
    expect(src).not.toMatch(/from ['"](\.\.\/\.\.\/(renderer|backend)|node:|electron|react)/);
  });
});

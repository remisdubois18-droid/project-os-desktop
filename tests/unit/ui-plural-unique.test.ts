/**
 * Chantier U, R10 (revue du moment A, NOUVEAU-UA-5) : une seule `plural()` pour l'interface
 * (`src/renderer/components/text.ts`) ; aucun fichier de U n'en garde une copie locale.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const U_DIRS = [
  'src/renderer/components',
  'src/renderer/shell',
  'src/renderer/features/meetings',
  'src/renderer/features/portfolio',
  'src/renderer/features/risks',
  'src/renderer/features/finance',
  'src/renderer/features/history',
  'src/renderer/features/backup',
  'src/renderer/features/projects/views',
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('plural unique (R10)', () => {
  it('aucune copie locale de plural() dans les fichiers de U', () => {
    const copies = U_DIRS.flatMap(files).filter((f) => !f.endsWith('components/text.ts') && /(const|function)\s+plural\b/.test(readFileSync(f, 'utf8')));
    expect(copies).toEqual([]);
  });
});

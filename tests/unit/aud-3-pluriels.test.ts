/**
 * AUD-3 (D-216) : aucun pluriel « (s) » dans les textes rendus par le noyau, le serveur et l'interface du domaine « pilotage »
 * (portefeuille, finance, risques, rappels, communications, recherche, commentaires, historique, mon travail).
 * Les accords passent par `plural()` (noyau : `src/core/domain/text.ts`, interface : `src/renderer/components/text.ts`).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIRS = [
  'src/core/portfolio',
  'src/core/finance',
  'src/core/risks',
  'src/core/reminders',
  'src/core/communications',
  'src/backend/modules/portfolio',
  'src/backend/modules/finance',
  'src/backend/modules/risks',
  'src/backend/modules/comments',
  'src/backend/modules/communications',
  'src/backend/modules/search',
  ...['portfolio', 'finance', 'risks', 'reminders', 'my-work', 'search', 'communications', 'history'].map((d) => `src/renderer/features/${d}`),
];
const PLURAL_IN_TEXT = /(?<![\p{L}.])(?!(?:Set|has|add|delete|get|push|includes|map|filter|find|some)\(s\))\p{L}\p{Ll}*\(s\)/u;

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

describe('AUD-3 : pluriels du domaine pilotage', () => {
  it('aucun « (s) » dans les textes (hors commentaires de code)', () => {
    const found = DIRS.flatMap(files).flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((l, i) => [f, i + 1, l] as const)
        .filter(([, , l]) => !/^\s*(\/\/|\*|\/\*)/.test(l) && PLURAL_IN_TEXT.test(l))
        .map(([f2, n]) => `${f2}:${n}`),
    );
    expect(found).toEqual([]);
  });
});

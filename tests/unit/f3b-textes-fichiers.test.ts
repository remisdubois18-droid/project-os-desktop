/**
 * F3B — balayage STATIQUE (déclaré : on lit les sources, on n'exécute rien) des fichiers d'écran neufs : aucun mot interdit dans les
 * chaînes affichées, `plural` jamais recopié. Écrit dans la même passe que les textes.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const FORBIDDEN = /verrou|bloqu|\bgel\b|relais|paquet|empreinte|accord|synchronis/i;
const NEW_FILES = [
  'src/renderer/features/sharing/LentConfirmGate.tsx',
  'src/renderer/features/sharing/lent-confirm-messages.ts',
  // Partie B : bandeau de fin de prêt.
  'src/renderer/features/sharing/RelayEndNotices.tsx',
  'src/renderer/features/sharing/end-notice-messages.ts',
  'src/renderer/features/sharing/use-end-notices.ts',
];

describe('F3B — fichiers d’écran neufs (balayage statique)', () => {
  it('les fichiers neufs n’écrivent aucun mot interdit dans leurs chaînes affichées et ne recopient pas `plural`', () => {
    for (const f of NEW_FILES) {
      const src = readFileSync(f, 'utf8');
      const strings = [...src.matchAll(/(['`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]!).filter((s) => /[a-zé]{4,}\s[a-zé]{3,}/i.test(s) && !/^[./@\w-]+$/.test(s) && !s.startsWith('src'));
      for (const s of strings.filter((x) => x.includes(' ') && !x.includes('{'))) expect(s, `${f}: ${s}`).not.toMatch(FORBIDDEN);
      expect(src).not.toMatch(/function plural\b|const plural\b/);
    }
  });
});

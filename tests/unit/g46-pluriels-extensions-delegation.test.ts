/**
 * g46 (revue de V2-5) — plus aucun pluriel entre parenthèses dans les textes du panneau d'extension à code
 * (`CodePanel.tsx` : « N appels acceptés, M refusés ») ni dans le refus de délégation (`delegation.ts` : « et 2 autres »).
 * Détecteur sur le texte des sources, commentaires retirés (même méthode que `aud-7-mots-ecran.test.ts`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const FILES = ['src/renderer/features/extensions/CodePanel.tsx', 'src/core/access/delegation.ts'];
const withoutComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

describe('g46 : pluriels accordés (extensions à code, délégation)', () => {
  for (const f of FILES) {
    it(`${f} : aucun « (s) » après une lettre`, () => {
      const hits = withoutComments(readFileSync(f, 'utf8')).split('\n').filter((l) => /\p{L}\(s\)/u.test(l));
      expect(hits).toEqual([]);
    });
  }
});

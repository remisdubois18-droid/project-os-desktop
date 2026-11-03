/**
 * T12a (leçon 8) — chaque promesse de la fenêtre « Règles automatiques » a un essai qui la prouve (le texte et l'essai se suivent). Sur les sources : les essais
 * du projet web n'ont pas les types de Node.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as m from '../../src/renderer/features/projects/views/kanban-rules-messages';

describe('T12a : promesses et essais', () => {
  it('chaque promesse correspond à un essai qui la prouve (le texte et l’essai se suivent)', () => {
    const proofs: [string, string, RegExp][] = [
      ['ne réveille pas une autre règle', 'tests/integration/t12-boucle.test.ts', /une règle ne réveille jamais une autre règle/],
      ['agit avec vos droits', 'tests/integration/t12-moteur.test.ts', /droits : une règle ne fait jamais faire/],
      ['ne change jamais l’échéance', 'tests/integration/t12-sans-effet.test.ts', /jamais l’échéance ni le responsable/],
      ['Rien ne tourne quand l’application est fermée', 'tests/integration/t12-sans-methode-cachee.test.ts', /minuterie de fond/],
      ['ne réveille aucune règle', 'tests/integration/t12-chemins-evenements.test.ts', /ne réveillent AUCUNE règle/],
    ];
    const text = JSON.stringify(m);
    for (const [phrase, file, re] of proofs) {
      expect(text, phrase).toContain(phrase);
      expect(readFileSync(file, 'utf8'), `${file} doit prouver : ${phrase}`).toMatch(re);
    }
  });
});

/**
 * U-8 (LIV-20261005-1430-R) : fonction de pluriel du noyau (`src/core/domain/text.ts`), même règle que `plural()` de
 * l'interface (`src/renderer/components/text.ts`), sans pluriel entre parenthèses.
 */
import { describe, expect, it } from 'vitest';
import { plural } from '../../src/core/domain/text';
import { plural as uiPlural } from '../../src/renderer/components/text';

describe('plural du noyau (U-8)', () => {
  it('accorde comme l’interface : 0, 1, 2, forme pour zéro', () => {
    for (const n of [0, 1, 2, 17]) {
      expect(plural(n, 'projet', 'projets')).toBe(uiPlural(n, 'projet', 'projets'));
      expect(plural(n, 'projet', 'projets', 'Aucun projet')).toBe(uiPlural(n, 'projet', 'projets', 'Aucun projet'));
    }
    expect(plural(1, 'projet est exclu', 'projets sont exclus')).toBe('1 projet est exclu');
    expect(plural(3, 'projet est exclu', 'projets sont exclus')).toBe('3 projets sont exclus');
    expect(plural(0, 'projet', 'projets', 'Aucun projet')).toBe('Aucun projet');
  });
});

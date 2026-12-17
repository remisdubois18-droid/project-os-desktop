/** Audit du 16/12/2026, SEC-N17 (D-377) : avis de l'écran avant d'ouvrir un document à contenu actif (fonction pure). */
import { describe, expect, it } from 'vitest';
import { activeContentWarning } from '../../src/renderer/features/documents/open-warning';

describe('SEC-N17 : avis avant l’ouverture', () => {
  it('avis avant l’ouverture : éléments cités, conseil selon la marque, bouton sûr « Ne pas ouvrir »', () => {
    const items = Array.from({ length: 7 }, (_, i) => `Élément ${i + 1}`);
    const w = activeContentWarning(items, true);
    expect(w).toMatchObject({ confirmLabel: 'Ouvrir quand même', cancelLabel: 'Ne pas ouvrir' });
    expect(w.message).toContain('• Élément 5');
    expect(w.message).not.toContain('Élément 6');
    expect(w.message).toContain('et 2 autres éléments');
    expect(w.message).toContain('mode protégé');
    expect(activeContentWarning(['Macros (x)'], false).message).not.toContain('mode protégé');
  });
});

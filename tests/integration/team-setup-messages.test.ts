/** Chantier P — messages de la copie du jeton (P-8, MC19-P-2) : `UNSUPPORTED` (hors Electron) et autres échecs. */
import { describe, expect, it } from 'vitest';
import { clearResultMessage, copyFailureMessage } from '../../src/renderer/features/team-setup/copy-messages';

describe('messages de la copie du jeton', () => {
  it('UNSUPPORTED : copie au clavier proposée, sans détail technique', () => {
    expect(copyFailureMessage({ code: 'UNSUPPORTED', message: 'Presse-papiers indisponible hors de l’application de bureau.' })).toBe(
      'Copie impossible dans cet environnement : sélectionnez le jeton et copiez-le au clavier.',
    );
  });
  it('autre échec : message de l’erreur repris tel quel', () => {
    expect(copyFailureMessage({ code: 'INTERNAL', message: 'écriture refusée' })).toBe('Copie impossible : écriture refusée');
  });
  it('fermeture : effacé, ou presse-papiers déjà remplacé', () => {
    expect(clearResultMessage(true)).toBe('Le jeton copié a été effacé du presse-papiers.');
    expect(clearResultMessage(false)).toBe('Le presse-papiers ne contenait plus le jeton copié : rien n’a été effacé.');
  });
});

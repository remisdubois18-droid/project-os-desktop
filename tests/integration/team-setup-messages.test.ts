/** Chantier P — messages de la copie du jeton (P-8, MC19-P-2) : `UNSUPPORTED` (hors Electron) et autres échecs. */
import { describe, expect, it } from 'vitest';
import { INITIAL_COPY_TRACKING, clearResultMessage, clearsOnClose, copyFailureMessage, trackCopy, type CopyEvent } from '../../src/renderer/features/team-setup/copy-messages';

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

describe('suivi des copies du jeton (MC20-P-1)', () => {
  const run = (...events: CopyEvent[]) => events.reduce(trackCopy, INITIAL_COPY_TRACKING);
  it('aucune copie, ou seulement des copies en échec : la fermeture n’efface rien', () => {
    expect(clearsOnClose(run())).toBe(false);
    expect(clearsOnClose(run('copy-failed', 'copy-failed'))).toBe(false);
  });
  it('copie réussie puis seconde copie en échec : la fermeture efface encore le premier jeton', () => {
    expect(clearsOnClose(run('copied'))).toBe(true);
    expect(clearsOnClose(run('copied', 'copy-failed'))).toBe(true);
    expect(clearsOnClose(run('copy-failed', 'copied'))).toBe(true);
  });
  it('la fermeture remet le suivi à zéro : le jeton suivant, fermé sans copie, n’efface rien', () => {
    expect(clearsOnClose(run('copied', 'closed'))).toBe(false);
    expect(clearsOnClose(run('copied', 'closed', 'copy-failed'))).toBe(false);
  });
});

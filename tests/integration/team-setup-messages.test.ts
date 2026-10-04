/** Chantier P — messages de la copie du jeton (P-8, MC19-P-2) : `UNSUPPORTED` (hors Electron) et autres échecs. */
import { describe, expect, it } from 'vitest';
import { INITIAL_COPY_TRACKING, clearResultMessage, clearsOnClose, copyFailureMessage, trackCopy, TokenCopyFlow, type CopyEvent } from '../../src/renderer/features/team-setup/copy-messages';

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

describe('déroulé de la copie du jeton, shell simulé (MC21-P-1)', () => {
  function fakeShell(failures: boolean[] = []) {
    const calls: string[] = [];
    let n = 0;
    return {
      calls,
      shell: {
        copy: async (secret: string) => {
          calls.push(`copy:${secret}`);
          if (failures[n++]) throw Object.assign(new Error('écriture refusée'), { code: 'INTERNAL' });
          return { clearAfterSeconds: 60 };
        },
        clear: async () => {
          calls.push('clear');
          return { cleared: true };
        },
      },
    };
  }

  it('copie réussie puis seconde copie en échec : la fermeture appelle l’effacement', async () => {
    const f = fakeShell([false, true]);
    const flow = new TokenCopyFlow(f.shell);
    expect(await flow.copy('jeton')).toEqual({ ok: true, clearAfterSeconds: 60 });
    expect(await flow.copy('jeton')).toEqual({ ok: false, message: 'Copie impossible : écriture refusée' });
    expect(await flow.close()).toBe('Le jeton copié a été effacé du presse-papiers.');
    expect(f.calls).toEqual(['copy:jeton', 'copy:jeton', 'clear']);
  });

  it('aucune copie réussie : la fermeture n’appelle pas l’effacement', async () => {
    const f = fakeShell([true]);
    const flow = new TokenCopyFlow(f.shell);
    expect((await flow.copy('jeton')).ok).toBe(false);
    expect(await flow.close()).toBeNull();
    expect(await new TokenCopyFlow(f.shell).close()).toBeNull();
    expect(f.calls).toEqual(['copy:jeton']);
  });

  it('remise à zéro à la fermeture : le jeton suivant, fermé sans copie, n’appelle pas l’effacement', async () => {
    const f = fakeShell();
    const flow = new TokenCopyFlow(f.shell);
    await flow.copy('premier');
    await flow.close();
    expect(await flow.close()).toBeNull();
    expect(f.calls).toEqual(['copy:premier', 'clear']);
  });

  it('UNSUPPORTED (hors Electron) et échec de l’effacement : messages lisibles', async () => {
    const flow = new TokenCopyFlow({
      copy: async () => {
        throw Object.assign(new Error('indisponible'), { code: 'UNSUPPORTED' });
      },
      clear: async () => ({ cleared: false }),
    });
    expect(await flow.copy('jeton')).toEqual({ ok: false, message: 'Copie impossible dans cet environnement : sélectionnez le jeton et copiez-le au clavier.' });
    const failing = new TokenCopyFlow({
      copy: async () => ({ clearAfterSeconds: 60 }),
      clear: async () => {
        throw new Error('presse-papiers occupé');
      },
    });
    await failing.copy('jeton');
    expect(await failing.close()).toBe('Le presse-papiers n’a pas pu être vidé (presse-papiers occupé) : remplacez son contenu.');
  });
});

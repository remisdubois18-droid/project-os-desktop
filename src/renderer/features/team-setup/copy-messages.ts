/** Messages de la copie du jeton (P-8) : fonctions pures, testées sans Electron (MC19-P-2). */

/** Message affiché quand `shell.copySecret` échoue ; `UNSUPPORTED` : hors Electron, aucun presse-papiers accessible. */
export function copyFailureMessage(err: { code: string; message: string }): string {
  return err.code === 'UNSUPPORTED'
    ? 'Copie impossible dans cet environnement : sélectionnez le jeton et copiez-le au clavier.'
    : `Copie impossible : ${err.message}`;
}

/** Message affiché après `shell.clearCopiedSecret` à la fermeture de la fenêtre du jeton. */
export function clearResultMessage(cleared: boolean): string {
  return cleared ? 'Le jeton copié a été effacé du presse-papiers.' : 'Le presse-papiers ne contenait plus le jeton copié : rien n’a été effacé.';
}

/**
 * Suivi des copies du jeton affiché (MC20-P-1) : une copie réussie oblige la fermeture à demander l'effacement, même si
 * une copie suivante échoue (le shell garde alors le premier jeton, `1f4e9d4`) ; la fermeture remet le suivi à zéro.
 */
export type CopyEvent = 'copied' | 'copy-failed' | 'closed';

export interface CopyTracking {
  /** Vrai dès qu'une copie a réussi pour le jeton affiché. */
  copiedOnce: boolean;
}

export const INITIAL_COPY_TRACKING: CopyTracking = { copiedOnce: false };

export function trackCopy(state: CopyTracking, event: CopyEvent): CopyTracking {
  if (event === 'copied') return { copiedOnce: true };
  if (event === 'closed') return INITIAL_COPY_TRACKING;
  return state;
}

/** La fermeture de la fenêtre du jeton appelle `shell.clearCopiedSecret` seulement si une copie a réussi. */
export function clearsOnClose(state: CopyTracking): boolean {
  return state.copiedOnce;
}

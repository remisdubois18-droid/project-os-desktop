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

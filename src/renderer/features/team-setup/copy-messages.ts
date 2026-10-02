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

/** Appels du shell utilisés par la copie du jeton (injectés : `call('shell.copySecret')`, `call('shell.clearCopiedSecret')`). */
export interface SecretShell {
  copy(secret: string): Promise<{ clearAfterSeconds: number }>;
  clear(): Promise<{ cleared: boolean }>;
}

export type CopyOutcome = { ok: true; clearAfterSeconds: number } | { ok: false; message: string };

function asError(e: unknown): { code: string; message: string } {
  const err = e as { code?: unknown; message?: unknown } | null;
  return { code: typeof err?.code === 'string' ? err.code : 'INTERNAL', message: typeof err?.message === 'string' ? err.message : String(e) };
}

/**
 * Déroulé de la copie du jeton affiché, sans React (MC21-P-1) : l'écran n'appelle que `copy` et `close`. La fermeture
 * appelle `shell.clearCopiedSecret` seulement si une copie a réussi depuis l'ouverture (règle `clearsOnClose`), puis
 * remet le suivi à zéro.
 */
export class TokenCopyFlow {
  private tracking: CopyTracking = INITIAL_COPY_TRACKING;

  constructor(private readonly shell: SecretShell) {}

  async copy(secret: string): Promise<CopyOutcome> {
    try {
      const r = await this.shell.copy(secret);
      this.tracking = trackCopy(this.tracking, 'copied');
      return { ok: true, clearAfterSeconds: r.clearAfterSeconds };
    } catch (e) {
      this.tracking = trackCopy(this.tracking, 'copy-failed');
      return { ok: false, message: copyFailureMessage(asError(e)) };
    }
  }

  /** Rend la note à afficher après la fermeture, ou `null` si rien n'avait été copié. */
  async close(): Promise<string | null> {
    const clear = clearsOnClose(this.tracking);
    this.tracking = trackCopy(this.tracking, 'closed');
    if (!clear) return null;
    try {
      return clearResultMessage((await this.shell.clear()).cleared);
    } catch (e) {
      return `Le presse-papiers n’a pas pu être vidé (${asError(e).message}) : remplacez son contenu.`;
    }
  }
}

/**
 * Proposition de la clé de secours juste après la création d'un espace (D-485) : tenue en mémoire de la fenêtre, une seule fois. Elle
 * n'est jamais imposée ni répétée ; la clé se crée ensuite depuis « Protection et mots de passe ».
 */
import { useSyncExternalStore } from 'react';
import type { RecoverySheet } from '../../../core/domain/recovery-key';

let offeredFor: string | null = null;
const listeners = new Set<() => void>();

/** `workspaceId` : espace qui vient d'être créé ici ; `null` : la personne a répondu. */
export function offerRecovery(workspaceId: string | null): void {
  offeredFor = workspaceId;
  for (const l of listeners) l();
}

/**
 * Espace ouvert sans mot de passe (« Se souvenir sur ce poste ») dont le mot de passe est oublié : il se ferme, et l'accueil ouvre tout de
 * suite la saisie de la feuille. Tenu en mémoire de la fenêtre, lu une seule fois.
 */
let reopening: { directory: string; sheet: RecoverySheet } | null = null;
export function reopenWithRecovery(target: { directory: string; sheet: RecoverySheet } | null): void {
  reopening = target;
}
export function takeReopening(): { directory: string; sheet: RecoverySheet } | null {
  const target = reopening;
  reopening = null;
  return target;
}

export function useRecoveryOffer(workspaceId: string): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => offeredFor === workspaceId,
    () => false,
  );
}

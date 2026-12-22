/**
 * Proposition de la clé de secours juste après la création d'un espace (D-485) : tenue en mémoire de la fenêtre, une seule fois. Elle
 * n'est jamais imposée ni répétée ; la clé se crée ensuite depuis le Coffre à mots de passe.
 */
import { useSyncExternalStore } from 'react';

let offeredFor: string | null = null;
const listeners = new Set<() => void>();

/** `workspaceId` : espace qui vient d'être créé ici ; `null` : la personne a répondu. */
export function offerRecovery(workspaceId: string | null): void {
  offeredFor = workspaceId;
  for (const l of listeners) l();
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

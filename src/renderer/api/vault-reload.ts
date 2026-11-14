/**
 * Relecture d'une page quand l'état du coffre du poste change (W4-2, equipe-2 ; revue g47). Les opérations `vault.*`
 * n'annoncent aucun `data.changed` (CH-87) : une page « Point de synchronisation » ou « Mise en place de l'équipe » déjà
 * ouverte au moment du déverrouillage gardait l'alerte du coffre verrouillé ou « coffre du poste illisible ». La page relit
 * son état quand l'état du coffre change.
 *
 * Placé dans `api/` (intégration g48, D-224) : les écrans « sync » et « team-setup » s'en servent, et un module d'interface
 * n'importe pas un autre module d'interface (`check-boundaries.mjs`). Le cache de l'état du coffre (`features/vault/vault-state.ts`)
 * annonce chaque état lu ou rendu par `announceVaultStatus` ; la veille s'abonne dans un effet, jamais pendant un rendu
 * (les essais d'écran rendus en entier restent statiques : rien n'est lu au rendu).
 */
import { useEffect, useRef } from 'react';
import type { VaultStatusInfo } from '../../core/contracts/api/vault';

type VaultState = VaultStatusInfo['status'];

let current: VaultState | null = null;
const listeners = new Set<(next: VaultState) => void>();

/** Annonce l'état du coffre lu ou rendu par le backend (appelé par le cache de l'état du coffre). */
export function announceVaultStatus(next: VaultState | null): void {
  if (next === null) return;
  current = next;
  for (const l of [...listeners]) l(next);
}

/** Vrai quand l'état du coffre a changé depuis la dernière lecture connue (jamais à la première lecture). */
export function vaultChanged(previous: VaultState | null, next: VaultState | null): boolean {
  return previous !== null && next !== null && previous !== next;
}

/**
 * Veille à insérer dans la page : `reload` est appelé quand l'état du coffre change (déverrouillage, verrouillage, création),
 * jamais à l'ouverture de la page. Ne rend rien.
 */
export function useVaultChangeWatcher(reload: () => void): null {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    let known = current;
    const listener = (next: VaultState): void => {
      if (vaultChanged(known, next)) latest.current();
      known = next;
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return null;
}

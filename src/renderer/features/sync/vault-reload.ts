/**
 * Relecture d'une page de l'équipe quand l'état du coffre du poste change (W4-2, equipe-2 ; revue g47). Les opérations
 * `vault.*` n'annoncent aucun `data.changed` (CH-87) : une page « Point de synchronisation » ou « Mise en place de l'équipe »
 * déjà ouverte au moment du déverrouillage gardait donc l'alerte du coffre verrouillé ou « coffre du poste illisible »
 * (la personne demandait un nouveau jeton, l'ancien était révoqué). La page relit `sync.status` quand l'état du coffre change.
 */
import { useEffect, useRef } from 'react';
import type { VaultStatusInfo } from '../../../core/contracts/api/vault';
import { useVaultStatus } from '../vault/vault-state';

/** Vrai quand l'état du coffre a changé depuis la dernière lecture connue (jamais à la première lecture). */
export function vaultChanged(previous: VaultStatusInfo['status'] | null, next: VaultStatusInfo['status'] | null): boolean {
  return previous !== null && next !== null && previous !== next;
}

/** Appelle `reload` quand l'état du coffre change (déverrouillage, verrouillage, création) ; pas à l'ouverture de la page. */
export function useReloadOnVaultChange(reload: () => void): void {
  const { status } = useVaultStatus();
  const current = status?.status ?? null;
  const known = useRef<VaultStatusInfo['status'] | null>(current);
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    if (vaultChanged(known.current, current)) latest.current();
    if (current !== null) known.current = current;
  }, [current]);
}

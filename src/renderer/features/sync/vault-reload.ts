/**
 * Relecture d'une page de l'équipe quand l'état du coffre du poste change (W4-2, equipe-2 ; revue g47). Les opérations
 * `vault.*` n'annoncent aucun `data.changed` (CH-87) : une page « Point de synchronisation » ou « Mise en place de l'équipe »
 * déjà ouverte au moment du déverrouillage gardait donc l'alerte du coffre verrouillé ou « coffre du poste illisible »
 * (la personne demandait un nouveau jeton, l'ancien était révoqué). La page relit `sync.status` quand l'état du coffre change.
 *
 * La veille est un petit composant **monté après le premier rendu** : l'état du coffre vient d'un magasin partagé sans
 * instantané de rendu statique (`useSyncExternalStore`, `vault-state.ts`), qui ne peut donc pas être lu pendant un rendu
 * statique (essais d'écran rendus en entier). Hors navigateur, la veille n'est simplement pas rendue : la page est la même.
 */
import { createElement, useEffect, useRef, useState, type ReactNode } from 'react';
import type { VaultStatusInfo } from '../../../core/contracts/api/vault';
import { useVaultStatus } from '../vault/vault-state';

/** Vrai quand l'état du coffre a changé depuis la dernière lecture connue (jamais à la première lecture). */
export function vaultChanged(previous: VaultStatusInfo['status'] | null, next: VaultStatusInfo['status'] | null): boolean {
  return previous !== null && next !== null && previous !== next;
}

/** Veille rendue par `useVaultChangeWatcher` : rien à l'écran ; elle appelle `onChange` quand l'état du coffre change. */
function VaultChangeWatcher({ onChange }: { onChange: () => void }): null {
  const { status } = useVaultStatus();
  const current = status?.status ?? null;
  const known = useRef<VaultStatusInfo['status'] | null>(current);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    if (vaultChanged(known.current, current)) latest.current();
    if (current !== null) known.current = current;
  }, [current]);
  return null;
}

/**
 * Veille à insérer dans la page : `reload` est appelé quand l'état du coffre change (déverrouillage, verrouillage, création),
 * jamais à l'ouverture de la page.
 */
export function useVaultChangeWatcher(reload: () => void): ReactNode {
  const [monte, setMonte] = useState(false);
  useEffect(() => setMonte(true), []);
  return monte ? createElement(VaultChangeWatcher, { onChange: reload }) : null;
}

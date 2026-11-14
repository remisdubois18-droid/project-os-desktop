/**
 * État du coffre du poste côté interface (CH-87) : une seule source — le backend — relue par
 * `vault.status`, tenue à jour après chaque opération `vault.*` (méthodes du poste, jamais captées :
 * aucun événement `data.changed` ne les annonce). Bannière, panneau et déverrouillage paresseux
 * partagent ce cache. Aucune valeur de secret ne transite jamais ici (`vault.*` ne rend que l'état).
 */
import { useSyncExternalStore } from 'react';
import type { VaultStatusInfo } from '../../../core/contracts/api/vault';
import { call, toApiError, type ApiError } from '../../api/client';
import { announceVaultStatus } from '../../api/vault-reload';

interface VaultState {
  status: VaultStatusInfo | null;
  error: ApiError | null;
  loaded: boolean;
}

let state: VaultState = { status: null, error: null, loaded: false };
const listeners = new Set<() => void>();

function setState(next: Partial<VaultState>): void {
  state = { ...state, ...next };
  for (const l of listeners) l();
  announceVaultStatus(state.status?.status ?? null); // pages qui se relisent au changement d'état du coffre (api/vault-reload.ts)
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

const snapshot = () => state;

/** Relit l'état du coffre auprès du backend et met à jour le cache partagé. */
export async function refreshVaultStatus(): Promise<VaultStatusInfo | null> {
  try {
    const status = await call('vault.status');
    setState({ status, error: null, loaded: true });
    return status;
  } catch (e) {
    setState({ error: toApiError(e), loaded: true });
    return null;
  }
}

/** Opération `vault.*` : applique le nouvel état rendu au cache partagé (une seule vérité). */
export async function vaultMutate(fn: () => Promise<VaultStatusInfo>): Promise<VaultStatusInfo> {
  const status = await fn();
  setState({ status, error: null, loaded: true });
  return status;
}

/** État du coffre pour l'interface ; charge une fois au premier usage, `refresh` pour relire. */
export function useVaultStatus(): { status: VaultStatusInfo | null; error: ApiError | null; loading: boolean; refresh: () => void } {
  const s = useSyncExternalStore(subscribe, snapshot);
  return { status: s.status, error: s.error, loading: !s.loaded, refresh: () => void refreshVaultStatus() };
}

/**
 * Demande de déverrouillage en attente. Une seconde demande reçue pendant que la fenêtre est ouverte rejoint la première :
 * les deux appels sont rejoués ou refusés ensemble (aucune promesse n'est abandonnée).
 */
export interface PendingUnlock {
  resolve: (ok: boolean) => void;
}

export function chainUnlock(previous: PendingUnlock | null, resolve: (ok: boolean) => void): PendingUnlock {
  if (previous === null) return { resolve };
  return {
    resolve: (ok) => {
      previous.resolve(ok);
      resolve(ok);
    },
  };
}

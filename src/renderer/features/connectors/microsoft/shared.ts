/** Aides communes aux panneaux Microsoft 365 (chantier CONN-M365) : exécution d'une action avec état et erreur, libellés d'état. */
import { useState } from 'react';
import type { M365State } from '../../../../core/contracts/api/connectors';
import { toApiError, type ApiError } from '../../../api/client';

export function useRun(): [boolean, ApiError | null, (fn: () => Promise<void>) => Promise<void>] {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return [busy, error, run];
}

export const M365_STATE_LABELS: Record<M365State, string> = {
  disconnected: 'Non connecté',
  pending: 'Connexion en cours',
  connected: 'Connecté',
  reconnect: 'Reconnexion nécessaire',
  locked: 'Coffre verrouillé',
};

export const M365_STATE_TONES: Record<M365State, string> = {
  disconnected: 'neutral',
  pending: 'info',
  connected: 'success',
  reconnect: 'warning',
  locked: 'warning',
};

/** Adresses saisies, séparées par des virgules, des points-virgules ou des retours à la ligne. */
export const splitAddresses = (text: string): string[] =>
  text
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

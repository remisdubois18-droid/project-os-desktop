/** Aides communes aux panneaux Microsoft 365 (chantier CONN-M365) : libellés d'état. */
import type { M365State } from '../../../../core/contracts/api/connectors';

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


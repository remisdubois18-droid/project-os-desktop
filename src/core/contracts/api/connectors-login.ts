/**
 * Connexion par la page d'un service, dans le navigateur : état commun à la messagerie (D-588) et à un outil lu par son API
 * (D-585, GLPI). Aucun jeton n'arrive à l'écran.
 */
import { z } from 'zod';
import { idSchema } from './common';
import type { ConnectorSummary } from './connectors';

export type LoginState = 'disconnected' | 'pending' | 'connected' | 'locked';

/** Connexion ouverte dans le navigateur ; `opened` faux : l'adresse est à ouvrir par la personne. */
export interface PendingLogin {
  authorizationUrl: string;
  expiresAt: string;
  opened: boolean;
}

/** Connexion d'un outil par sa page (`remote.auth` = `oauth2`). */
export interface ToolLoginSummary {
  state: LoginState;
  pending: PendingLogin | null;
  lastError: string | null;
  /** Adresse de retour à déclarer dans l'outil par son administrateur. */
  redirectUri: string;
}

export const connectorsLoginParams = {
  /** Ouvre la page de connexion de l'outil dans le navigateur ; rend la connexion avec son état. */
  'connectors.toolConnect': z.strictObject({ id: idSchema }),
  /** Efface les jetons de ce poste, ou abandonne une connexion en cours. */
  'connectors.toolDisconnect': z.strictObject({ id: idSchema }),
};

export interface ConnectorsLoginResults {
  'connectors.toolConnect': ConnectorSummary;
  'connectors.toolDisconnect': ConnectorSummary;
}

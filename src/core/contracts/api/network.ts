/**
 * CONTRAT DE MODULE « network » (D-749, D-750) : identification auprès du proxy réglé dans Windows. Réglage du poste, gardé dans le coffre à mots
 * de passe : ni dans l'espace, ni dans une sauvegarde, ni dans un journal. Aucun mot de passe n'est jamais rendu.
 */
import { z } from 'zod';
import { noParams, type ModuleApi } from './common';

/** Repère d'un proxy (« http://proxy.exemple:8080 »), tel que rendu par `network.proxies`. */
const proxyId = z.string().min(1).max(300);
/** Un caractère de commande n'a pas de place dans un identifiant. */
const typed = z.string().min(1).max(256).refine((s) => !/\p{Cc}/u.test(s), 'Caractère non permis.');

export const networkParams = {
  /** Proxys qui ont demandé une identification depuis le lancement, ou pour lesquels la personne a fait un choix. */
  'network.proxies': noParams,
  /** Donner à ce proxy l'identification du compte Windows ouvert. Vérifié auprès du proxy, puis gardé. */
  'network.proxyWindows': z.strictObject({ id: proxyId }),
  /**
   * Identifiant et mot de passe pour ce proxy. Essayés une seule fois, gardés s'ils sont acceptés. `inClear` : accord pour un proxy qui ne sait
   * les recevoir que lisibles sur le réseau.
   */
  'network.proxyPassword': z.strictObject({ id: proxyId, username: typed.refine((s) => !s.includes(':'), 'Un identifiant ne contient pas « : ».'), password: typed, inClear: z.literal(true).optional() }),
  /** Essayer de nouveau le choix gardé. */
  'network.proxyRetry': z.strictObject({ id: proxyId }),
  /** Oublier le choix gardé pour ce proxy. */
  'network.proxyForget': z.strictObject({ id: proxyId }),
};

export interface ProxyEntry {
  id: string;
  /** « proxy.exemple:8080 ». */
  name: string;
  /** `waiting` : une réponse de la personne manque ; `refused` : le choix gardé a été refusé ; `ready` : rien à faire. */
  state: 'waiting' | 'refused' | 'ready';
  choice: 'windows' | 'typed' | null;
  /** Identifiant saisi ; jamais le mot de passe. */
  username: string | null;
  /** Le compte Windows ouvert peut répondre à ce proxy. */
  windows: boolean;
  /** Un identifiant saisi peut répondre à ce proxy. */
  typed: boolean;
  /** Il ne partirait que lisible sur le réseau : un accord explicite est demandé. */
  inClear: boolean;
}

export interface NetworkResults {
  'network.proxies': { proxies: ProxyEntry[]; locked: boolean };
  'network.proxyWindows': null;
  'network.proxyPassword': null;
  'network.proxyRetry': null;
  'network.proxyForget': null;
}

export type NetworkApi = ModuleApi<typeof networkParams, NetworkResults>;

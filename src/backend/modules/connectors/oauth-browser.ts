/**
 * Ouverture de l'adresse d'autorisation dans le navigateur du système (chantier CONN-M365) : **interface injectée**.
 * Le backend n'ouvre rien lui-même. D-358 (US-039) : le connecteur Microsoft 365 passe l'interface de son application,
 * qui demande `shell.openExternal` au processus principal (confirmation « Ouvrir <hôte> ? » posée par lui, adresse
 * rejugée). Sans interface, ou si la personne refuse, rien n'est ouvert : l'adresse est montrée, à ouvrir ou à copier.
 *
 * Borne propre à ce module, en plus de celle que posera le processus principal : seule une adresse `https` (ou `http`
 * sur la boucle locale, essais) dont l'hôte est exactement l'un des hôtes permis, sans identifiant, est remise.
 */
import { isLoopbackHost } from '../../../core/providers/endpoint';

export interface OAuthBrowser {
  /** Ouvre l'adresse dans le navigateur par défaut du système ; `false` : non ouverte (refus de la personne). */
  open(url: string): Promise<boolean | void>;
}

let browser: OAuthBrowser | null = null;

/** Installe (ou retire, `null`) l'interface d'ouverture du navigateur. */
export function setOAuthBrowser(b: OAuthBrowser | null): void {
  browser = b;
}

/** `true` seulement si l'adresse a été remise au navigateur ; `false` : à ouvrir ou à copier par la personne. */
export async function openAuthorization(url: string, allowedHosts: readonly string[], given: OAuthBrowser | null = null): Promise<boolean> {
  // Interface installée par un essai d'abord, sinon celle de l'application.
  const b = browser ?? given;
  if (!b) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && isLoopbackHost(u.hostname))) return false;
  if (!allowedHosts.map((h) => h.toLowerCase()).includes(u.host.toLowerCase())) return false;
  try {
    return (await b.open(u.toString())) !== false;
  } catch {
    return false;
  }
}

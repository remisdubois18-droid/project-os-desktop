/**
 * Ouverture de l'adresse d'autorisation dans le navigateur du système (chantier CONN-M365) : **interface injectée**.
 * Le backend n'ouvre rien lui-même ; le processus principal installera cette interface quand la demande M365-D1 de la
 * fiche du chantier sera accordée (`shell` n'a aujourd'hui que `openPath`). Sans interface, rien n'est ouvert :
 * l'adresse est montrée à la personne, qui l'ouvre ou la copie.
 *
 * Borne propre à ce module, en plus de celle que posera le processus principal : seule une adresse `https` (ou `http`
 * sur la boucle locale, essais) dont l'hôte est exactement l'un des hôtes permis, sans identifiant, est remise.
 */
import { isLoopbackHost } from '../../../core/providers/endpoint';

export interface OAuthBrowser {
  /** Ouvre l'adresse dans le navigateur par défaut du système. */
  open(url: string): Promise<void>;
}

let browser: OAuthBrowser | null = null;

/** Installe (ou retire, `null`) l'interface d'ouverture du navigateur. */
export function setOAuthBrowser(b: OAuthBrowser | null): void {
  browser = b;
}

/** `true` seulement si l'adresse a été remise au navigateur ; `false` : à ouvrir ou à copier par la personne. */
export async function openAuthorization(url: string, allowedHosts: readonly string[]): Promise<boolean> {
  if (!browser) return false;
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
    await browser.open(u.toString());
    return true;
  } catch {
    return false;
  }
}

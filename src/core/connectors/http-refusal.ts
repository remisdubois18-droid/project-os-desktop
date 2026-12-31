/** Refus d'accès d'un serveur ou d'un outil relié (D-1271). Pur. */

export interface RefusalAdvice {
  /** 401 : quoi vérifier. */
  login: string;
  /** 403 : quoi vérifier. */
  rights: string;
}

/**
 * Trois refus que la personne ne corrige pas de la même façon : le mot de passe (401), les droits ou le réseau (403), trop d'essais (429).
 * `null` : autre chose.
 */
export function httpRefusal(status: number, who: 'le serveur' | 'l’outil', advice: RefusalAdvice): string | null {
  if (status === 401) return `accès refusé par ${who} (401). ${advice.login}`;
  if (status === 403) return `accès refusé par ${who} (403). ${advice.rights} Votre réseau peut aussi bloquer cette adresse.`;
  if (status === 429) return 'trop d’essais ou de demandes en peu de temps (429). Attendez une demi-heure, puis réessayez.';
  return null;
}

/** Le message d'une lecture dit-il que le mot de passe ou le jeton est refusé ? Le redonner sans fin ne sert à rien, et peut bloquer un compte. */
export const loginRefused = (message: string): boolean => /accès refusé par (le serveur|l’outil) \(401\)|Identification : refusé par le serveur IMAP|session sur « [^»]* » refusée \(401\)|refuse la connexion, même après un nouveau jeton/.test(message);

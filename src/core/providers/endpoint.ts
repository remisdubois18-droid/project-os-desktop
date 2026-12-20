/**
 * Points d'accès des fournisseurs : contrôle d'une adresse saisie, destination lisible (poste ou hors du poste).
 * Fonctions pures (aucun réseau).
 */

export interface EndpointCheck {
  ok: boolean;
  /** Adresse normalisée (sans barre finale), `null` si invalide. */
  url: string | null;
  host: string | null;
  /**
   * Vrai si l'adresse désigne le poste lui-même (boucle locale). Ne suffit pas à dire que rien ne sort : voir
   * `computesOnStation` (modèle en ligne servi par un programme du poste, RES-02).
   */
  loopback: boolean;
  /** Vrai si la liaison n'est pas chiffrée (http). */
  insecure: boolean;
  problems: string[];
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * « Ce poste » seulement pour les littéraux `localhost`, `127.x.x.x` et `[::1]` (règle commune, M2R1-K-2). Un nom
 * `*.localhost` est traité comme hors du poste : le résolveur du réseau peut le faire pointer ailleurs.
 */
export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase();
  return LOOPBACK_HOSTS.has(h) || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

/**
 * Contrôle d'une adresse de base : http ou https seulement, sans identifiant dans l'adresse (il irait en clair dans
 * l'historique), sans paramètre ni fragment. Une liaison http hors du poste exige l'accord explicite `allowInsecure`
 * (réseau local d'une équipe, par exemple), car une clé y circulerait en clair.
 */
export function checkEndpoint(raw: string, allowInsecure = false): EndpointCheck {
  const problems: string[] = [];
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, url: null, host: null, loopback: false, insecure: false, problems: ['Adresse invalide : saisissez une adresse complète, par exemple https://serveur.exemple/v1.'] };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') problems.push('Seules les adresses http et https sont acceptées.');
  if (u.username || u.password) problems.push('L’adresse ne doit pas contenir d’identifiant ni de mot de passe : saisissez la clé dans le champ prévu (coffre du poste).');
  if (u.search || u.hash) problems.push('L’adresse de base ne contient ni paramètre (?…) ni fragment (#…).');
  const loopback = isLoopbackHost(u.hostname);
  const insecure = u.protocol === 'http:';
  if (insecure && !loopback && !allowInsecure) {
    problems.push('Liaison non chiffrée (http) vers un autre poste : les données et la clé y circuleraient en clair. Utilisez https, ou cochez explicitement « liaison non chiffrée acceptée ».');
  }
  const url = `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`;
  return { ok: problems.length === 0, url, host: u.host, loopback, insecure, problems };
}

/**
 * Modèle « en ligne » servi par un programme de ce poste (audit du 18/12/2026, RES-02) : connecté à un compte, Ollama
 * liste dans son serveur local des modèles qu'il fait calculer par un service en ligne et y relaie la demande. Leur nom
 * porte « cloud » (`gpt-oss:120b-cloud`, `gemma4:cloud`). Règle prudente : tout nom qui contient « cloud », quelle que
 * soit la casse ou la place, est tenu pour en ligne ; une fausse alerte ne fait que masquer davantage.
 */
export function isOnlineModel(model: string | null | undefined): boolean {
  return !!model && /cloud/i.test(model);
}

/**
 * Le calcul se fait-il sur ce poste ? Seulement pour une adresse de ce poste et un modèle qui n'est pas en ligne. Le
 * nom du modèle ne prouve rien d'autre : un programme du poste qui renvoie lui-même vers Internet reste invisible ici
 * (l'écran le dit pour toute connexion de ce poste).
 */
export function computesOnStation(check: Pick<EndpointCheck, 'loopback'>, model: string | null | undefined): boolean {
  return check.loopback && !isOnlineModel(model);
}

/**
 * Mention montrée avec l'accord pour toute connexion de ce poste (audit du 18/12/2026, extension de RES-02) : l'adresse
 * locale ne garde les données sur le poste que si le programme qui y répond fait lui-même le calcul.
 */
export const LOCAL_RELAY_NOTE =
  'Adresse de ce poste : les données y restent si le programme qui répond fait lui-même le calcul. S’il les renvoie vers un service en ligne, elles sortent sans masquage : dans ce cas, n’utilisez pas cette connexion.';

/** Libellé d'un modèle dans une liste à choisir : un modèle en ligne le dit (RES-02). */
export function modelOptionLabel(label: string, id: string): string {
  return isOnlineModel(id) ? `${label} — en ligne, les données quittent le poste` : label;
}

/** Destination lisible d'un envoi ; avec le modèle, un modèle en ligne derrière une adresse de ce poste est dit hors du poste. */
export function destinationLabel(check: EndpointCheck, model?: string | null): string {
  if (!check.host) return 'adresse invalide';
  if (check.loopback && isOnlineModel(model)) return `hors du poste : modèle en ligne, transmis par le programme de ce poste (${check.host})`;
  return check.loopback ? `ce poste (${check.host})` : `hors du poste : ${check.host}${check.insecure ? ' (liaison non chiffrée)' : ''}`;
}

/** Origine d'une adresse (protocole, hôte, port), `null` si absente ou illisible. Aide unique de M (R1-M-11). */
export function originOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url.trim()).origin;
  } catch {
    return null;
  }
}

/** Hôte d'une adresse (avec le port), ou l'adresse telle quelle si elle est illisible. */
export function hostOf(url: string): string {
  try {
    return new URL(url.trim()).host;
  } catch {
    return url;
  }
}
